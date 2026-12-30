/**
 * The four hills with all that stands on them. The land lies still, so while nothing changes it is painted once, a little
 * wider than the screen, and then only slides by. The lines of the hills are a second picture, because they are
 * brightest at the bar and fade to both sides. While the land changes shape everything is painted afresh.
 */
import { blank } from './canvas';
import { lightNow, lightOnto, Moonlight } from './moonlight';
import { css, mixRgb, paletteOf, type Palette, type Rgb } from './places';
import { clamp, CLARINET, edgeOf, heightOf, type SceneView } from './scene';
import { lie, LYING, stand, type Spot } from './shapes';
import { REACH, SCALE, type Kind } from './sow';

type Ctx = CanvasRenderingContext2D;
/** How bright a hill's line is across the screen, for a line that is 1 at the bar. */
const FADE: Array<[number, number]> = [[0, 0.18], [1, 0.34], [2, 0.2]];
/** How thick the mist is. James chose it on a slider. */
const MIST = 0.15;
/**
 * What lies over the colour of a hill, in one go: its crest catches a little light, and level mist in the valley behind
 * the next hill makes that one stand clear of it. A longer room has more mist.
 */
function air(c: Ctx, v: SceneView, k: number, p: Palette): CanvasGradient {
  const top = heightOf(v, [43, 53, 61, 69][k]), end = top + v.px * 15, crest = mixRgb(p[6], p[1], 0.6), fog = mixRgb(p[1], p[6], 0.12), much = k ? (0.6 + 0.3 * (v.room?.long ?? 0.5)) * MIST : 0;
  const high = heightOf(v, [43, 49.5, 58, 66.5][k]), low = heightOf(v, [28, 37.5, 47.5, 56.5][k]), a = Math.min(top, high), b = Math.max(end, low), g = c.createLinearGradient(0, a, 0, b);
  for (let i = 0; i <= 16; i++) {
    const y = a + ((b - a) * i) / 16, u = clamp((y - high) / (low - high)), m = much * u * u * (3 - 2 * u), l = 0.13 * (1 - clamp((y - top) / (end - top))) * (1 - m), all = m + l;
    g.addColorStop(i / 16, css(all ? mixRgb(fog, crest, l / all) : crest, all));
  }
  return g;
}
/** Paints a stretch of land into a view. `rim` is where the lines go and `moon` where the moon's light goes, or null to have both right away, as they are on the screen. */
function hills(c: Ctx, rim: Ctx | null, v: SceneView, moon: Ctx | null): void {
  const tAt = (x: number) => v.t + (x - v.now) / v.speed, reach = (REACH + 12) * v.size, from = tAt(-reach), to = tAt(v.w + reach), all = v.seen(from, to), near = new Map<number, Palette>();
  const palette = (t: number) => { const k = Math.round(t / 2); let q = near.get(k); if (!q) near.set(k, q = paletteOf(v.biome(k * 2))); return q; };
  const n = Math.max(3, Math.ceil(v.w / 240)), across = (f: (q: Palette) => string): CanvasGradient => { const g = c.createLinearGradient(0, 0, v.w, 0); for (let i = 0; i <= n; i++) g.addColorStop(i / n, f(palette(tAt((i / n) * v.w)))); return g; };
  const step = v.w > 900 && !rim ? 9 : 6, over = [...(rim ? [rim] : []), ...(moon ? [moon] : [])];
  for (let k = 3; k >= 0; k--) {
    const fill = across((q) => css(q[5 - k])), lying: Array<[Kind, Spot, Rgb, number]> = [];
    // whatever this hill hides is taken from the lines and the light behind it as well
    for (const o of over) { o.globalCompositeOperation = 'destination-out'; o.globalAlpha = 1; o.fillStyle = '#000'; }
    if (k < 3) for (const { thing: q, alpha } of all) {
      if (q.hill !== k) continue;
      const unit = v.size * SCALE[k], t = q.t + (q.dx * unit) / v.speed, x = v.now + (t - v.t) * v.speed, z = unit * q.size;
      if (x < -40 * z || x > v.w + 40 * z) continue;
      const light = palette(t)[6], spot: Spot = { x, z, seed: q.seed, foot: (a) => edgeOf(v, k, t + (a * z) / v.speed) + 1, light: k < 2 ? light : null };
      if (LYING.has(q.kind)) { lying.push([q.kind, spot, light, alpha]); continue; }
      c.globalAlpha = alpha; c.fillStyle = fill;
      stand(c, q.kind, spot);
      for (const o of over) stand(o, q.kind, { ...spot, light: null });
    }
    c.globalAlpha = 1; c.fillStyle = fill;
    const line = new Path2D(), body = new Path2D();
    body.moveTo(-step, v.h + 2);
    for (let x = -step; x <= v.w + step; x += step) { const y = edgeOf(v, k, tAt(x)); body.lineTo(x, y); line[x < 0 ? 'moveTo' : 'lineTo'](x, y); }
    body.lineTo(v.w + step, v.h + 2); body.closePath();
    c.fill(body); for (const o of over) { o.fill(body); o.globalCompositeOperation = 'source-over'; }
    const mid = palette(tAt(v.w / 2));
    c.fillStyle = air(c, v, k, mid); c.fill(body);
    if (k > 0) for (let x = 0; x < v.w; x += 48) {
      const b = v.biome(tAt(x + 24)), haze = clamp(b[CLARINET] * 0.75 + Math.max(0, v.depth - 0.55) * 0.9);
      if (haze < 0.04) continue;
      const p = palette(tAt(x + 24)), foot = heightOf(v, [0, 40, 50, 57][k]), g = c.createLinearGradient(0, foot - v.px * 9, 0, foot + v.px * 5);
      g.addColorStop(0, css(p[1], 0)); g.addColorStop(0.6, css(mixRgb(p[1], p[6], 0.2), 0.3 * haze)); g.addColorStop(1, css(p[1], 0));
      c.fillStyle = g; c.fillRect(x, foot - v.px * 9, 48, v.px * 14);
    }
    if (moon) lightOnto(moon, v, k, tAt, mid); else if (v.h >= 200) lightNow(c, v, k, tAt, mid);
    for (const [kind, spot, light, alpha] of lying) lie(c, kind, spot, light, alpha);
    // the edge itself is the voice: clearest at the bar, fading both ways
    const r = rim ?? c, tone: Rgb = k === 3 ? [227, 217, 243] : [244, 238, 226], peak = k === 3 ? 0.85 : 0.7;
    r.globalCompositeOperation = 'source-over'; r.lineWidth = v.h < 200 ? 0.8 : 1.5; r.lineJoin = 'round';
    if (rim) r.strokeStyle = css(tone, peak); else { const g = c.createLinearGradient(0, 0, v.w, 0); for (const [at, a] of fades(v)) g.addColorStop(at, css(tone, peak * a)); r.strokeStyle = g; }
    r.stroke(line);
  }
}
/** Where on the screen a line has which strength. */
const fades = (v: SceneView): Array<[number, number]> => { const mid = clamp(v.now / v.w, 0.01, 0.99), far = Math.min(1, mid + 0.35); return [[0, FADE[0][1]], [mid, 1], [far === 1 ? 0.999 : far, FADE[1][1]], [1, FADE[2][1]]]; };
const strength = (l: Array<[number, number]>, x: number): number => { for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const [a, u] = l[i - 1], [b, w] = l[i]; return u + ((w - u) * (x - a)) / (b - a); } return l[l.length - 1][1]; };

/** How far beyond the screen the picture goes. */
const MORE = 256;
class Ground {
  private land: HTMLCanvasElement | null = null;
  private rim: HTMLCanvasElement | null = null;
  private moon = new Moonlight();
  private of: object | null = null;
  private key = '';
  /** The time at the left edge of the picture. */
  private from = 0;
  show(c: Ctx, v: SceneView): void {
    if (!v.land) { this.of = null; hills(c, null, v, null); return; }
    const W = v.w + MORE, top = Math.floor(heightOf(v, 77) - 34 * v.size), H = Math.ceil(v.h - top), s = Math.min(v.dpr ?? 1, 2, 4000 / W), left = v.t - v.now / v.speed, key = [W, H, s, v.now, v.px, v.size, v.floor].join();
    let off = (left - this.from) * v.speed;
    if (this.of !== v.land || this.key !== key || off < 0 || off > MORE || !this.land || !this.rim) {
      const w = Math.ceil(W * s), h = Math.ceil(H * s);
      if (!this.land || !this.rim || this.land.width !== w || this.land.height !== h) { this.land = blank(w, h); this.rim = blank(w, h); }
      this.of = v.land; this.key = key; this.from = left; off = 0;
      const [a, b] = [this.land, this.rim].map((el) => { const q = el.getContext('2d')!; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, h); q.setTransform(s, 0, 0, s, 0, -top * s); return q; });
      hills(a, b, { ...v, w: W, t: left, now: 0 }, this.moon.fresh(W, H, top, s));
    }
    c.drawImage(this.land, off * s, 0, v.w * s, H * s, 0, top, v.w, H);
    this.moon.show(c, v, off, top, H);
    // the lines in upright slices, each as bright as its place on the screen
    const d = v.dpr ?? 1, wide = Math.max(8, Math.round((v.w * d) / 40)) / d, l = fades(v), was = c.globalAlpha;
    for (let x = 0; x < v.w; x += wide) { const n = Math.min(wide, v.w - x); c.globalAlpha = strength(l, clamp((x + n / 2) / v.w)); c.drawImage(this.rim, (off + x) * s, 0, n * s, H * s, x, top, n, H); }
    c.globalAlpha = was;
  }
}
const grounds = new WeakMap<object, Ground>();
/** Every canvas keeps its own land. */
export const groundOf = (c: Ctx): Ground => { let g = grounds.get(c.canvas); if (!g) grounds.set(c.canvas, g = new Ground()); return g; };
