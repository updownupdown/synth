/** The sky down to the horizon, and the horizon itself. It changes slowly, so it is a picture that is renewed ten times a second. */
import { blank, Clouds, ready } from './clouds';
import { css, mixRgb, type Palette } from './places';
import { paintBands, paintNotes } from './ring';
import { CATHEDRAL, clamp, FELT, heightOf, moonAt, ORBITAL, ORGAN, SALON, VAULT, type SceneView } from './scene';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
/** Where the earth ends. The loudest far hill stays just below it. */
export const horizonAt = (v: SceneView): number => heightOf(v, 77);
/** The world is round, a little: how much lower the horizon lies at both sides than in the middle. */
const sag = (w: number): number => Math.min(16, (w * w) / 90000);

/** Stars, more of them and clearer over dark country. The largest few flicker slowly. */
function stars(c: Ctx, v: SceneView, line: number, w: number[]): void {
  const dark = clamp(w[ORBITAL] + w[FELT] * 0.8 + w[ORGAN] * 0.7 + w[VAULT] * 0.7 + w[CATHEDRAL] * 0.45 + w[SALON] * 0.4), much = 0.22 + 0.55 * dark, n = Math.round((v.w * line) / 3400), small = Math.min(1, v.h / 260);
  c.fillStyle = '#fff';
  for (let i = 0; i < n; i++) {
    const y = hash(i, 2) ** 1.35 * line * 0.94, big = i % 11 === 0, r = (big ? 1.25 : 0.45 + 0.5 * hash(i, 4)) * small, a = much * (big ? 0.8 : 0.2 + 0.5 * hash(i, 3)) * (1 - y / line) ** 0.8 * (big ? 0.78 + 0.22 * Math.sin(v.live * (0.4 + hash(i, 5)) + i) : 1);
    if (a < 0.02) continue;
    c.globalAlpha = a; c.beginPath(); c.arc(hash(i, 1) * v.w, y, r, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
}
function air(c: Ctx, v: SceneView, p: Palette, w: number[], line: number, h: number): void {
  const g = c.createLinearGradient(0, 0, 0, line);
  g.addColorStop(0, css(p[0])); g.addColorStop(0.52, css(mixRgb(p[0], p[1], 0.5))); g.addColorStop(0.86, css(p[1])); g.addColorStop(1, css(mixRgb(p[1], p[6], 0.24))); // the last light lies on the horizon
  c.fillStyle = g; c.fillRect(0, 0, v.w, h);
  stars(c, v, line, w);
}

/** A picture that is painted again after a while, or at once when it has to be another one. */
class Layer {
  el: HTMLCanvasElement | null = null;
  private at = -1e9;
  private key = '';
  constructor(private readonly every: number) {}
  /** Null while the picture is still good, and otherwise what to paint it on. */
  due(w: number, h: number, fine: number, key: string, now: number, empty: boolean): Ctx | null {
    const W = Math.ceil(w * fine), H = Math.ceil(h * fine);
    if (this.el && this.el.width === W && this.el.height === H && this.key === key && now - this.at < this.every && now >= this.at) return null;
    if (!this.el || this.el.width !== W || this.el.height !== H) this.el = blank(W, H);
    this.at = now; this.key = key;
    const q = this.el.getContext('2d')!;
    q.setTransform(fine, 0, 0, fine, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1;
    if (empty) q.clearRect(0, 0, w, h);
    return q;
  }
  put(c: Ctx, fine: number): void { const { width, height } = this.el!; c.drawImage(this.el!, 0, 0, width, height, 0, 0, width / fine, height / fine); }
}

class Sky {
  /** Air, stars and the empty bands of the ring; the clouds; and all of it together with the notes on the ring. */
  private readonly base = new Layer(0.5);
  private readonly drift = new Layer(0.25);
  private readonly all = new Layer(0.1);
  private readonly clouds = new Clouds();
  private since = 0;
  show(c: Ctx, v: SceneView, p: Palette, w: number[]): void {
    const line = horizonAt(v), h = Math.ceil(line + sag(v.w) + 3);
    if (!v.room) { air(c, v, p, w, line, v.h); return; } // the small still pictures
    const fine = Math.min(v.w > 900 ? 1.5 : 2, v.dpr ?? 1), key = v.px.toFixed(2), all = this.all.due(v.w, h, fine, key, v.live, false);
    if (all) {
      const moon = moonAt(v), ring = { w: v.w, line, px: v.px, clear: v.clear ?? 0, moon, p }, on = v.ring ?? 1;
      const base = this.base.due(v.w, h, fine, `${key},${p.flat().map((n) => Math.round(n)).join()}`, v.live, false);
      if (base) { air(base, v, p, w, line, h); if (v.arcs) paintBands(base, ring); }
      this.base.put(all, fine);
      if (v.arcs && on > 0.01) paintNotes(all, { ...ring, t: v.t, arcs: v.arcs, on });
      if (ready()) {
        this.since ||= v.live || 0.001; // they come in over four seconds
        const q = this.drift.due(v.w, h, fine, key, v.live, true);
        if (q) this.clouds.paint(q, { w: v.w, line, live: v.live, drift: v.drift * v.speed * 0.04, p, moon, room: v.room });
        all.globalAlpha = clamp((v.live - this.since) / 4); this.drift.put(all, fine); all.globalAlpha = 1;
      }
    }
    this.all.put(c, fine);
  }
}
const skies = new WeakMap<object, Sky>();
/** Every canvas keeps its own sky. */
export const skyOf = (c: Ctx): Sky => { let s = skies.get(c.canvas); if (!s) skies.set(c.canvas, s = new Sky()); return s; };

/** Where the earth ends: wide level country, darker than the last light above it, with a thin bright edge. */
export function horizon(c: Ctx, v: SceneView, p: Palette): void {
  const y = horizonAt(v), low = sag(v.w), foot = heightOf(v, 60), g = c.createLinearGradient(0, y, 0, foot);
  const edge = () => { c.beginPath(); c.moveTo(-2, y + low); c.quadraticCurveTo(v.w / 2, y - low, v.w + 2, y + low); };
  g.addColorStop(0, css(mixRgb(p[1], p[2], 0.62))); g.addColorStop(1, css(mixRgb(p[1], p[2], 0.34)));
  edge(); c.lineTo(v.w + 2, v.h + 2); c.lineTo(-2, v.h + 2); c.closePath(); c.fillStyle = g; c.fill();
  const lit = c.createLinearGradient(0, 0, v.w, 0), at = clamp(v.now / v.w, 0.05, 0.95), col = mixRgb(p[6], p[1], 0.25);
  lit.addColorStop(0, css(col, 0.35)); lit.addColorStop(at, css(col, 0.7)); lit.addColorStop(1, css(col, 0.3));
  edge(); c.strokeStyle = lit; c.lineWidth = v.h < 200 ? 0.6 : 1; c.stroke();
}
