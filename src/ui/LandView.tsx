import { useEffect, useRef } from 'react';
import type { Session } from '../journey/session';
import { biomeAt } from '../land/places';
import { edgeOf, heightOf, paintScene, type SceneView } from '../land/scene';
import type { Score } from '../land/score';
import { useQuietSession } from './useSession';

const STEP = 0.25, SIZE = 1024;
/** The height of each hill over time. When the harmony ahead changes, the land bends to it instead of jumping. */
class Heights {
  private readonly now = [0, 1, 2, 3].map(() => new Float32Array(SIZE));
  private readonly goal = [0, 1, 2, 3].map(() => new Float32Array(SIZE));
  private readonly mark = [0, 1, 2, 3].map(() => new Int32Array(SIZE).fill(-1e9));
  private seen = -1;
  constructor(private readonly score: Score) {}

  /** Follows the score between two times. `ease` is how far to move toward it, 0..1. */
  follow(from: number, to: number, ease: number): void {
    const fresh = this.seen !== this.score.version, a = Math.floor(from / STEP) - 1, b = Math.ceil(to / STEP) + 1;
    this.seen = this.score.version;
    for (let v = 0; v < 4; v++) {
      const now = this.now[v], goal = this.goal[v], mark = this.mark[v];
      for (let i = a; i <= b; i++) {
        const k = ((i % SIZE) + SIZE) % SIZE, first = mark[k] !== i;
        if (first || fresh) {
          const t = i * STEP, p = (d: number) => this.score.pitch(v, t + d);
          goal[k] = (p(-1.5) + 2 * p(-0.75) + 3 * p(0) + 2 * p(0.75) + p(1.5)) / 9;
          if (first) { mark[k] = i; now[k] = goal[k]; }
        }
        now[k] += (goal[k] - now[k]) * ease;
      }
    }
  }
  at = (v: number, t: number): number => {
    const q = t / STEP, i = Math.floor(q), a = ((i % SIZE) + SIZE) % SIZE, b = (a + 1) % SIZE;
    return this.now[v][a] + (this.now[v][b] - this.now[v][a]) * (q - i);
  };
}

const VOICES = ['#d3e4dc', '#f6f0e4', '#f6f0e4', '#ffd88f'];
const shine = [1, 1, 1, 1];
/** Letters sit on the bar at the height of their hills, pushed apart when two are close. */
function paintBar(c: CanvasRenderingContext2D, v: SceneView, s: Session, top: number, dark: string): void {
  const ys = [0, 1, 2, 3].map((k) => edgeOf(v, k, v.t)), r = v.h < 420 ? 10 : 12.5, gap = r * 2 + 1;
  c.strokeStyle = 'rgba(255,250,240,.8)'; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(v.now, top); c.lineTo(v.now, v.floor + v.px); c.stroke();
  const at = [...ys];
  for (let n = 0; n < 6; n++) for (let k = 0; k < 3; k++) { const over = gap - (at[k] - at[k + 1]); if (over > 0) { at[k] += over / 2; at[k + 1] -= over / 2; } }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${r * 1.18}px "Outfit Variable", system-ui, sans-serif`;
  // a letter is bright while its note rings and steps back while it rests
  const ring = new Set(s.engine.getSounding().map((n) => n.midi % 12));
  at.forEach((y, k) => {
    const on = !s.playing || ring.has(s.score.class(k, v.t));
    shine[k] += ((on ? 1 : 0.5) - shine[k]) * 0.12;
    c.globalAlpha = 1; c.fillStyle = dark; c.beginPath(); c.arc(v.now, y, r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = shine[k]; c.strokeStyle = VOICES[k]; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = VOICES[k]; c.fillText(s.score.letter(k, v.t), v.now, y + r * 0.08);
  });
  c.globalAlpha = 1;
}

/** Where the bar stands and how high the chord name hangs, so the name can be real text above the canvas. */
export const barAt = (w: number): number => (w < 640 ? Math.round(w * 0.3) : Math.round(Math.min(w * 0.28, 330)));
export const geometry = (h: number): { px: number; floor: number; name: number } => {
  const px = h * 0.0089, floor = h * 0.915;
  return { px, floor, name: floor - 45.5 * px };
};

/** The landscape. `height` gives how much of the view is free, so a half-open sheet never covers the notes. */
export function LandView({ height, notes }: { height: () => number; notes: boolean }) {
  const s = useQuietSession(), ref = useRef<HTMLCanvasElement>(null), show = useRef(notes);
  show.current = notes;
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d', { alpha: false })!, land = new Heights(s.score);
    let w = 0, h = 0, dpr = 1, raf = 0, last = 0, active = performance.now(), free = 0, still = -1, seen = -1;
    const size = () => {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      w = b.width; h = b.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      free = Math.min(h, height()); still = 0;
    };
    const watch = new ResizeObserver(size);
    watch.observe(el); size();
    const wake = () => { active = performance.now(); still = 0; };
    window.addEventListener('pointerdown', wake, { passive: true });
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!w || document.hidden) return;
      const goal = Math.min(h, height()), sliding = Math.abs(goal - free) > 0.5;
      // the land crawls, so it needs few pictures: fewer still once nobody has touched the screen for a while
      const every = sliding ? 0 : calm.matches ? 250 : now - active < 30_000 ? 32 : 48;
      if (now - last < every) return;
      if (!s.playing && !sliding) { if (seen !== s.version) { seen = s.version; still = 0; } if (still > 40) return; still++; }
      const dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      free += (goal - free) * (sliding ? 1 - Math.exp(-dt * 14) : 1);
      const t = s.clock(), wide = w >= 640, speed = wide ? 25 : 19, { px, floor } = geometry(free), bar = barAt(w), spot = s.spot();
      land.follow(t - bar / speed / 0.45 - 2, t + (w - bar) / speed / 0.45 + 2, 1 - Math.exp(-dt * 1.6));
      const cache = new Map<number, number[]>();
      const v: SceneView = {
        w, h: free, now: bar, t, speed, px, floor, size: Math.max(0.6, (wide ? 1.5 : 1.25) * Math.min(1, free / 700)), pitch: land.at,
        biome: (q) => { const k = Math.round((q - t) / 4); let b = cache.get(k); if (!b) { const p = k > 0 ? s.spot(Math.max(0, q - t)) : spot; b = biomeAt(p.x, p.y); cache.set(k, b); } return b; },
        away: s.score.at(t)?.away ?? 0, evening: s.time / s.total, clear: wide ? 90 : 118, shimmer: s.params.shimmer, depth: s.params.reverbMix, lights: s.lights, glow: 0.35 + 0.65 * Math.exp(-Math.max(0, t - s.struck) * 0.8),
      };
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintScene(c, v);
      if (free < h) c.drawImage(el, 0, Math.round((free - 2) * dpr), el.width, 1, 0, free - 1, w, h - free + 1); // the ground runs on under the controls, which fade away
      if (show.current) paintBar(c, v, s, heightOf(v, 72) - px * 5.4, 'rgba(18,16,26,.86)');
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); window.removeEventListener('pointerdown', wake); };
  }, [s, height]);
  return <canvas ref={ref} className="land" aria-hidden="true" />;
}
