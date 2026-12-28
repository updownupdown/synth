import { useEffect, useRef } from 'react';
import { Cut, Morph, still, type Land } from '../land/land';
import { Orbit } from '../land/orbit';
import type { ScoredChord } from '../land/score';
import { edgeOf, heightOf, moonAt, paintScene, type SceneView } from '../land/scene';
import { useQuietSession } from './useSession';

const VOICES = ['#d3e4dc', '#f6f0e4', '#f6f0e4', '#ffd88f'];
const DARK = 'rgba(18,16,26,.86)';
/** A line across the hills at one moment, with the letters of its notes pushed apart where two are close. */
function paintBar(c: CanvasRenderingContext2D, v: SceneView, land: Land, x: number, bright: (voice: number) => number, strong: number, letters = true): void {
  const t = v.t + (x - v.now) / v.speed, r = v.h < 420 ? 10 : 12.5, gap = r * 2 + 1, at = [0, 1, 2, 3].map((k) => edgeOf(v, k, t));
  c.globalAlpha = strong; c.strokeStyle = 'rgba(255,250,240,.8)'; c.lineWidth = strong < 1 ? 1.2 : 1.8;
  c.beginPath(); c.moveTo(x, heightOf(v, 72) - v.px * 3); c.lineTo(x, v.floor + v.px); c.stroke();
  c.globalAlpha = 1;
  if (!letters) return;
  for (let n = 0; n < 6; n++) for (let k = 0; k < 3; k++) { const over = gap - (at[k] - at[k + 1]); if (over > 0) { at[k] += over / 2; at[k + 1] -= over / 2; } }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${r * 1.18}px "Outfit Variable", system-ui, sans-serif`;
  at.forEach((y, k) => {
    const a = strong * bright(k);
    c.globalAlpha = strong; c.fillStyle = DARK; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = a; c.strokeStyle = VOICES[k]; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = VOICES[k]; c.fillText(land.score.letter(k, t), x, y + r * 0.08);
  });
  c.globalAlpha = 1;
}

/** Where the bar stands, and how the pitches are laid out in a view of some height. */
const barAt = (w: number): number => (w < 640 ? Math.round(w * 0.3) : Math.round(Math.min(w * 0.28, 330)));
const speedAt = (w: number): number => (w < 640 ? 13.5 : 17);
const ease = (p: number): number => p * p * (3 - 2 * p);

/**
 * Skipping scrolls through the land. On a long way the middle is left out: we speed along where we are
 * and slow down where we arrive, in one move over one land. `moved` is how much later the start lies
 * in the time of the arrival.
 */
interface Trip { from: number; at: number; sec: number; to: number; cut: Cut | null; moved: number; mid: number; ahead: boolean }
const NEAR = 80;

/** What the small label says: a harmony somewhere on the land, or how far a skip goes. */
export interface Look { chord?: ScoredChord; ahead: number }

export interface LandProps {
  /** How much of the view is free, so a half-open sheet never covers the notes. */
  height: () => number;
  notes: boolean;
  /** Whether a press on the land goes there. */
  open: () => boolean;
  /** Follows the moon, and the line under the pointer. */
  moon: React.RefObject<HTMLElement | null>;
  look: React.RefObject<HTMLElement | null>;
  onChord: (c: ScoredChord | null) => void;
  onLook: (c: Look | null) => void;
}

/** The landscape. It lies still; we pass through it. */
export function LandView(props: LandProps) {
  const s = useQuietSession(), ref = useRef<HTMLCanvasElement>(null), live = useRef(props);
  live.current = props;
  const { height } = props;
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d', { alpha: false })!;
    let w = 0, h = 0, dpr = 1, raf = 0, last = 0, active = performance.now(), free = 0, rest = -1, seen = -1;
    let land = s.land, view = s.clock(), trip: Trip | null = null, morph: { from: Land; moved: number; at: number } | null = null;
    let away = land.score.at(view)?.away ?? 0, evening = s.time / s.total, slip = 0, shown = '', looked = '';
    const orbit = new Orbit();
    orbit.step(land.score.at(view), 9);
    let aim: number | null = null, held = false;
    const shine = [1, 1, 1, 1], calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const size = () => {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      w = b.width; h = b.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      free = Math.min(h, height()); rest = 0;
    };
    const watch = new ResizeObserver(size);
    watch.observe(el); size();
    const wake = () => { active = performance.now(); rest = 0; };
    window.addEventListener('pointerdown', wake, { passive: true });

    // ---- pressing and dragging: a second line shows what plays there, and letting go goes there
    const spotOf = (e: PointerEvent) => { const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; return { x, on: y > free * 0.47 && y < free }; };
    const down = (e: PointerEvent) => {
      const p = spotOf(e);
      if (e.button || !live.current.open() || !(p.on || Math.abs(p.x - barAt(w)) < 16)) return;
      held = true; aim = p.x; el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = spotOf(e);
      if (held) aim = Math.max(6, Math.min(w - 6, p.x)); else if (e.pointerType === 'mouse') aim = p.on && live.current.open() ? p.x : null;
      el.style.cursor = aim === null ? '' : Math.abs(aim - barAt(w)) < 10 ? 'ew-resize' : 'pointer';
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!held) return;
      held = false;
      const x = aim;
      if (e.pointerType !== 'mouse' || e.type === 'pointercancel') aim = null;
      if (e.type === 'pointerup' && x !== null && Math.abs(x - barAt(w)) > 9 && live.current.open()) s.visit(Math.max(0, view + (x - barAt(w)) / speedAt(w)));
    };
    const out = () => { if (!held) aim = null; wake(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', out);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!w || document.hidden) return;
      const goal = Math.min(h, height()), sliding = Math.abs(goal - free) > 0.5, target = s.clock();
      if (s.land !== land) { // the evening was changed: the land around us turns into the new one
        morph = { from: land, moved: s.moved, at: now };
        land = s.land; view += s.moved; slip += s.moved; trip = null; rest = 0;
      }
      if (trip ? Math.abs(target - trip.to) > 1.2 : Math.abs(target - view) > 1.2) {
        if (trip?.cut && (view > trip.mid) !== trip.ahead) { view -= trip.moved; slip -= trip.moved; } // turned round before the middle
        const d = target - view, far = Math.abs(d) > NEAR, span = Math.sign(d) * Math.min(105, (w * 1.7) / speedAt(w)), moved = far ? target - span - view : 0;
        view += moved; slip += moved;
        const mid = target - span / 2;
        trip = { from: view, to: target, at: now, sec: calm.matches ? 0.01 : far ? 2.6 : 0.7 + 1.1 * Math.min(1, Math.abs(d) / 50), cut: far ? new Cut(land, moved, mid, d > 0) : null, moved, mid, ahead: d > 0 };
        live.current.onLook(far && !calm.matches ? { ahead: d } : null);
        looked = far ? 'trip' : '';
      }
      const busy = sliding || !!trip || !!morph || aim !== null;
      // the land crawls, so it needs few pictures: fewer still once nobody has touched the screen for a while
      const every = trip || sliding ? 0 : morph || aim !== null ? 15 : calm.matches ? 250 : now - active < 30_000 ? 32 : 48;
      if (now - last < every) return;
      if (!s.playing && !busy) { if (seen !== s.version) { seen = s.version; rest = 0; } if (rest > 40) return; rest++; }
      const dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      free += (goal - free) * (sliding ? 1 - Math.exp(-dt * 14) : 1);

      const cut = trip?.cut ?? null;
      if (trip) {
        trip.to = target;
        const p = Math.min(1, (now - trip.at) / 1000 / trip.sec);
        view = trip.from + (target - trip.from) * ease(cut ? ease(p) * 0.5 + p * 0.5 : p);
        if (p >= 1) { trip = null; view = target; }
      } else {
        // the engine's clock is right on the whole and restless in the small, so it is followed gently
        view += s.playing ? dt : 0;
        view += (target - view) * Math.min(1, dt * 2.5);
      }
      const wide = w >= 640, speed = speedAt(w), px = free * 0.0089, floor = free * 0.915, bar = barAt(w), here = trip ? target : view, chord = land.score.at(here);
      if (chord && chord.uid !== shown) { shown = chord.uid; live.current.onChord(chord); }
      orbit.step(chord, dt);
      evening += (s.time / s.total - evening) * (1 - Math.exp(-dt * 2.2));
      away += ((chord?.away ?? 0) - away) * (1 - Math.exp(-dt * 3.2));
      const k = morph ? Math.min(1, (now - morph.at) / 1300) : 1, look = morph && k < 1 ? new Morph(morph.from, land, morph.moved, ease(k)) : cut ?? still(land);
      if (k >= 1) morph = null;
      const v: SceneView = {
        w, h: free, now: bar, t: view, drift: view - slip, live: now / 1000, speed, px, floor, size: Math.max(0.6, (wide ? 1.5 : 1.25) * Math.min(1, free / 700)), pitch: look.pitch, biome: look.biome, seen: (x, y) => look.seen(x, y),
        away, evening, clear: wide ? 96 : 84, shimmer: s.params.shimmer, depth: s.params.reverbMix, lights: s.lights, glow: 0.35 + 0.65 * Math.exp(-Math.max(0, here - s.struck) * 0.8), stars: live.current.notes ? orbit.stars : [],
      };
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintScene(c, v);
      if (free < h) c.drawImage(el, 0, Math.round((free - 2) * dpr), el.width, 1, 0, free - 1, w, h - free + 1); // the ground runs on under the controls, which fade away
      if (live.current.notes) {
        // a letter is bright while its note rings and steps back while it rests
        const ring = new Set(s.engine.getSounding().map((n) => n.midi % 12));
        shine.forEach((q, i) => { shine[i] = q + ((!s.playing || ring.has(land.score.class(i, v.t)) ? 1 : 0.5) - q) * 0.12; });
        paintBar(c, v, land, bar, (i) => shine[i], 1, !cut);
      }
      const tip = live.current.look.current, moon = live.current.moon.current;
      if (aim !== null && !trip && Math.abs(aim - bar) > 9) {
        const t = v.t + (aim - bar) / speed, q = land.score.at(t);
        paintBar(c, v, land, aim, () => 1, 0.72);
        if (q && q.uid !== looked) { looked = q.uid; live.current.onLook({ chord: q, ahead: q.at - v.t }); }
        if (tip) tip.style.transform = `translate(${Math.max(70, Math.min(w - 70, aim))}px, ${heightOf(v, 72) - px * 3 - 8}px) translate(-50%, -100%)`;
      } else if (cut && looked === 'trip') { if (tip) tip.style.transform = `translate(${Math.max(80, bar)}px, ${heightOf(v, 72) - px * 3 - 8}px) translate(-50%, -100%)`; } else if (looked) { looked = ''; live.current.onLook(null); }
      if (moon) { const m = moonAt(v), x = m.x + m.r * 4 + 8; moon.style.transform = `translate(${Math.round(x)}px, ${Math.round(m.y)}px) translateY(-50%)`; moon.style.maxWidth = `${Math.round(w - x - 10)}px`; }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); window.removeEventListener('pointerdown', wake); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('pointerleave', out); };
  }, [s, height]);
  return <canvas ref={ref} className="land" aria-hidden="true" />;
}
