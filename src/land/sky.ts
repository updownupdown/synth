/** The sky down to behind the hills. It changes slowly, so it is a picture that is renewed ten times a second. */
import { blank, Clouds, ready } from './clouds';
import { css, mixRgb, type Palette, type Rgb } from './places';
import { CATHEDRAL, clamp, FELT, heightOf, moonAt, ORBITAL, ORGAN, SALON, VAULT, type SceneView } from './scene';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
/** The loudest far hill stays just below this, and so every cloud stays above it. */
export const crownAt = (v: SceneView): number => heightOf(v, 77);
/** The air from top to bottom: the last light lies behind the hills. */
const SHADES: Array<[number, number, number]> = [[0, 0, 0], [0.5, 0.5, 0], [0.84, 1, 0], [1, 1, 0.06]];
const shade = (p: Palette, [, k, light]: [number, number, number]): Rgb => mixRgb(mixRgb(p[0], p[1], k), p[6], light);
const footAt = (v: SceneView): number => heightOf(v, 66);
/** The colour of the air at a height. */
export function airAt(v: SceneView, p: Palette, y: number): Rgb {
  const at = clamp(y / footAt(v)), i = Math.max(1, SHADES.findIndex((q) => q[0] >= at)), a = SHADES[i - 1], b = SHADES[i];
  return mixRgb(shade(p, a), shade(p, b), (at - a[0]) / (b[0] - a[0]));
}

/** Stars, more of them and clearer over dark country. Each sits exactly on the points of the screen, so it is sharp. The largest few flicker slowly. */
function stars(c: Ctx, v: SceneView, line: number, w: number[], fine: number): void {
  const dark = clamp(w[ORBITAL] + w[FELT] * 0.8 + w[ORGAN] * 0.7 + w[VAULT] * 0.7 + w[CATHEDRAL] * 0.45 + w[SALON] * 0.4), much = 0.42 + 0.42 * dark, n = Math.round((v.w * line) / 2600), small = Math.min(1, v.h / 260);
  const on = (q: number) => Math.round(q * fine) / fine, one = Math.max(1, Math.round(0.95 * small * fine)) / fine, two = Math.max(1, Math.round(1.25 * small * fine)) / fine;
  c.fillStyle = '#fff';
  for (let i = 0; i < n; i++) {
    const x = on(hash(i, 1) * v.w), y = on(hash(i, 2) ** 1.35 * line * 0.94), big = i % 11 === 0, size = hash(i, 4) > 0.8 ? two : one, a = much * (big ? 1 : 0.24 + 0.62 * hash(i, 3) ** 1.5) * (1 - y / line) ** 0.8 * (big ? 0.8 + 0.2 * Math.sin(v.live * (0.4 + hash(i, 5)) + i) : 1);
    if (a < 0.02) continue;
    c.globalAlpha = a;
    if (big && small === 1) { c.beginPath(); c.arc(x + one / 2, y + one / 2, 1.25, 0, 7); c.fill(); } else c.fillRect(x, y, size, size);
  }
  c.globalAlpha = 1;
}
function air(c: Ctx, v: SceneView, p: Palette, w: number[], line: number, h: number, fine: number): void {
  const g = c.createLinearGradient(0, 0, 0, footAt(v));
  for (const q of SHADES) g.addColorStop(q[0], css(shade(p, q)));
  c.fillStyle = g; c.fillRect(0, 0, v.w, h);
  stars(c, v, line, w, fine);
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
  /** Air and stars; the clouds; and all of it together. */
  private readonly base = new Layer(0.5);
  private readonly drift = new Layer(0.25);
  private readonly all = new Layer(0.1);
  private readonly clouds = new Clouds();
  private since = 0;
  /** The stars need every point of the screen to be sharp. The clouds are soft, so fewer do for them. */
  show(c: Ctx, v: SceneView, p: Palette, w: number[]): void {
    const line = crownAt(v), h = Math.ceil(heightOf(v, 56));
    if (!v.room) { air(c, v, p, w, line, v.h, v.dpr ?? 1); return; } // the small still pictures
    const fine = v.dpr ?? 1, soft = Math.min(1.5, fine), key = v.px.toFixed(2), all = this.all.due(v.w, h, fine, key, v.live, false);
    if (all) {
      const moon = moonAt(v);
      const base = this.base.due(v.w, h, fine, `${key},${p.flat().map((n) => Math.round(n)).join()}`, v.live, false);
      if (base) air(base, v, p, w, line, h, fine);
      this.base.put(all, fine);
      if (ready()) {
        this.since ||= v.live || 0.001; // they come in over four seconds
        const q = this.drift.due(v.w, h, soft, key, v.live, true);
        if (q) this.clouds.paint(q, { w: v.w, line, live: v.live, drift: v.drift * v.speed * 0.04, p, moon, room: v.room });
        all.globalAlpha = clamp((v.live - this.since) / 4); this.drift.put(all, soft); all.globalAlpha = 1;
      }
    }
    this.all.put(c, fine);
  }
}
const skies = new WeakMap<object, Sky>();
/** Every canvas keeps its own sky. */
export const skyOf = (c: Ctx): Sky => { let s = skies.get(c.canvas); if (!s) skies.set(c.canvas, s = new Sky()); return s; };
