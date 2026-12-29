/**
 * The four hills with all that stands on them. The land lies still, so while nothing changes it is painted once, a little
 * wider than the screen, and then only slides by. The lines of the hills and the posts are a second picture, because they are
 * brightest at the bar and fade to both sides. While the land changes shape everything is painted afresh.
 */
import { blank } from './clouds';
import { css, mixRgb, paletteOf, type Palette, type Rgb } from './places';
import { clamp, CLARINET, disc, edgeOf, halo, heightOf, type SceneView } from './scene';
import { hash, type Kind } from './sow';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2, GOLD: Rgb = [255, 216, 143];
/** How bright a hill's line and a post are across the screen, for a line that is 1 at the bar. */
const FADE: Array<[number, number]> = [[0, 0.18], [1, 0.34], [2, 0.2]];
/** A window or lamp that brightens when a note is struck. */
interface Lamp { t: number; y: number; r: number; col: Rgb; hill: number }

/** One small thing on a hill, in the hill's own colour so it belongs to the ground. `foot` gives the ground under any part of it. */
function stand(c: CanvasRenderingContext2D, kind: Kind, x: number, z: number, s: number, foot: (a: number) => number, light: Rgb, glow: number, near: boolean, lamps?: Array<[number, number, number]>): void {
  const y = foot(0), ink = c.fillStyle, r = (k: number) => hash(s * 91, k);
  /** A body from the ground up: its feet follow the slope and run on below it. */
  const wall = (a: number, b: number, top: Array<[number, number]>) => { c.beginPath(); c.moveTo(x + a * z, foot(a) + 5 * z); for (const [q, h] of top) c.lineTo(x + q * z, y - h * z); c.lineTo(x + b * z, foot(b) + 5 * z); c.closePath(); c.fill(); };
  const blade = (a: number, h: number, lean: number, w: number) => { const f = foot(a); c.lineWidth = w * z; c.beginPath(); c.moveTo(x + a * z, f + 2 * z); c.quadraticCurveTo(x + (a + lean * 0.2) * z, f - h * 0.6 * z, x + (a + lean) * z, f - h * z); c.stroke(); };
  const blob = (a: number, h: number, w: number, t: number) => { c.beginPath(); c.ellipse(x + a * z, y - h * z, w * z, t * z, 0, 0, TAU); c.fill(); };
  const lit = (a: number, b: number, w: number, h: number) => { if (!near) return; lamps?.push([a * z, y - b * z, 17 * z]); halo(c, x + a * z, y - b * z, 17 * z, light, 0.34 * glow); c.fillStyle = css(light, 0.45 + 0.5 * glow); c.fillRect(x + (a - w / 2) * z, y - (b + h / 2) * z, w * z, h * z); c.fillStyle = ink; };
  c.strokeStyle = ink; c.lineCap = 'round';
  switch (kind) {
    case 'grass': for (let i = 0, n = 4 + Math.floor(r(1) * 5); i < n; i++) blade((i - n / 2) * 2.1 + r(i), 4 + r(i + 9) * 5, (r(i + 20) - 0.4) * 5, 0.9); break;
    case 'wheat': for (let i = 0, n = 6 + Math.floor(r(1) * 5); i < n; i++) { const a = (i - n / 2) * 2.4, h = 8 + r(i + 9) * 6, l = 2 + r(i + 20) * 3; blade(a, h, l, 0.8); c.lineWidth = 1.9 * z; c.beginPath(); c.moveTo(x + (a + l) * z, foot(a) - h * z); c.lineTo(x + (a + l + 0.7) * z, foot(a) - (h + 2.6) * z); c.stroke(); } break;
    case 'reeds': for (let i = 0; i < 4; i++) { const a = -8 + i * 5 + r(i) * 3, h = 14 + r(i + 9) * 14, l = (r(i + 20) - 0.35) * 7; blade(a, h, l, 1); if (i % 2) { c.lineWidth = 2.5 * z; c.beginPath(); c.moveTo(x + (a + l) * z, foot(a) - h * z); c.lineTo(x + (a + l * 0.86) * z, foot(a) - (h - 5) * z); c.stroke(); } } break;
    case 'fern': for (const l of [-9, -5, 0, 5, 9]) blade(0, 9 - Math.abs(l) * 0.55, l, 1.1); break;
    case 'flowers': for (let i = 0; i < 4; i++) { const a = -6 + i * 4 + r(i) * 2, h = 5 + r(i + 9) * 4, l = (r(i + 20) - 0.5) * 3; blade(a, h, l, 0.8); c.fillStyle = css(light, 0.5); disc(c, x + (a + l) * z, foot(a) - h * z, 1.1 * z); c.fillStyle = ink; } break;
    case 'shrub': wall(-7, 7, [[-6, 2], [6, 2]]); blob(-3, 3, 5, 4); blob(3, 4, 5.5, 4.6); break;
    case 'stone': wall(-5, 6, [[-4.4, 2.5], [-1.5, 5 + r(1) * 2], [2.6, 4.4], [5, 1.4]]); break;
    case 'round': { const h = 15 + r(1) * 9, w = 7.5 + r(2) * 3; wall(-1.3, 1.3, [[-0.8, h], [0.8, h]]); blob(0, h, w * 1.1, w); blob(w * 0.6, h - 2.5, w * 0.7, w * 0.62); blob(-w * 0.62, h - 1.5, w * 0.62, w * 0.56); break; }
    case 'pine': { const h = 20 + r(1) * 12; wall(-1, 1, [[-0.8, 5], [0.8, 5]]); c.beginPath(); c.moveTo(x, y - h * z); for (const [q, u] of [[0.13, 0.52], [0.08, 0.5], [0.2, 0.14], [-0.2, 0.14], [-0.08, 0.5], [-0.13, 0.52]]) c.lineTo(x + q * h * z, y - u * h * z); c.closePath(); c.fill(); break; }
    case 'cypress': case 'poplar': { const h = (kind === 'poplar' ? 27 : 21) + r(1) * 10, w = kind === 'poplar' ? 0.085 : 0.11; wall(-1, 1, [[-0.8, 4], [0.8, 4]]); c.beginPath(); c.moveTo(x, y - 1.5 * z); c.bezierCurveTo(x - w * 2.1 * h * z, y - h * 0.3 * z, x - w * h * z, y - h * 0.75 * z, x + 0.5 * z, y - h * z); c.bezierCurveTo(x + w * 1.1 * h * z, y - h * 0.7 * z, x + w * 2 * h * z, y - h * 0.28 * z, x, y - 1.5 * z); c.fill(); break; }
    case 'bare': { const h = 17 + r(1) * 9, l = (r(2) - 0.5) * 5; blade(0, h, l, 1.5); c.lineWidth = 0.9 * z; for (const [u, d] of [[0.42, 7], [0.56, -7], [0.7, 5], [0.8, -4]]) { const bx = x + l * u * u * z, by = y - h * u * z; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + d * 0.6 * z, by - 2 * z, bx + d * z, by - (5 + 3 * r(u * 50)) * z); c.stroke(); } break; }
    case 'house': wall(-10, 10, [[-10, 9], [-11.5, 8.6], [-5, 17], [5, 17], [11.5, 8.6], [10, 9]]); wall(4, 7, [[4, 21], [7, 21]]); lit(-3, 5, 3.4, 4); break;
    case 'chapel': wall(-12, 5, [[-12, 11], [-4, 17], [5, 12]]); wall(5, 11, [[5, 20], [8, 32], [11, 20]]); lit(-4, 6, 2.4, 5); break;
    case 'fence': c.lineWidth = 1 * z; for (let i = -2; i <= 2; i++) blade(i * 8, 7, 0.4, 1.2); for (const h of [3, 5.6]) { c.lineWidth = 0.8 * z; c.beginPath(); for (let i = -2; i <= 2; i++) c[i > -2 ? 'lineTo' : 'moveTo'](x + i * 8 * z, foot(i * 8) - h * z); c.stroke(); } break;
    case 'lamp': wall(-0.8, 0.8, [[-0.5, 24], [0.5, 24]]); blob(0, 25, 2, 2.4); if (near) { lamps?.push([0, y - 25 * z, 22 * z]); halo(c, x, y - 25 * z, 22 * z, light, 0.4 * glow); c.fillStyle = css(light, 0.5 + 0.45 * glow); disc(c, x, y - 25 * z, 1.5 * z); c.fillStyle = ink; } break;
    case 'stones': for (const [a, h, w] of [[-9, 10, 2.4], [0, 15 + 4 * r(1), 2.6], [8, 8, 2.8]]) wall(a - w, a + w, [[a - w * 0.8, h], [a + w * 0.5, h + 1.4]]); break;
    case 'mushrooms': for (const [a, h] of [[-4, 5], [0.5, 8], [5, 4]]) { blade(a, h, 0.4, 1.1); c.beginPath(); c.arc(x + (a + 0.4) * z, foot(a) - (h - 0.6) * z, 2.6 * z, Math.PI, TAU); c.fill(); if (near) halo(c, x + a * z, foot(a) - h * z, 8 * z, light, 0.2 * glow); } break;
    case 'pool': break; // lies on the ground, drawn after it
  }
}


const SCALE = [1, 0.66, 0.46];

/** Paints a stretch of land into a view. `rim` is where the lines and posts go, or null to have them right away, as they fade on the screen. */
function hills(c: Ctx, rim: Ctx | null, v: SceneView, glow: number, lamps: Lamp[] | null): void {
  const tAt = (x: number) => v.t + (x - v.now) / v.speed, from = tAt(-60), to = tAt(v.w + 60), all = v.seen(from, to), near = new Map<number, Palette>();
  const palette = (t: number) => { const k = Math.round(t / 2); let q = near.get(k); if (!q) near.set(k, q = paletteOf(v.biome(k * 2))); return q; };
  const n = Math.max(3, Math.ceil(v.w / 240)), across = (f: (q: Palette) => string): CanvasGradient => { const g = c.createLinearGradient(0, 0, v.w, 0); for (let i = 0; i <= n; i++) g.addColorStop(i / n, f(palette(tAt((i / n) * v.w)))); return g; };
  const step = v.w > 900 && !rim ? 9 : 6;
  for (let k = 3; k >= 0; k--) {
    const fill = across((q) => css(q[5 - k])), pools: Array<[number, number, number, Palette]> = [];
    // whatever this hill hides is taken from the lines behind it as well
    if (rim) { rim.globalCompositeOperation = 'destination-out'; rim.globalAlpha = 1; rim.fillStyle = '#000'; }
    if (k < 3) for (const { thing: q, alpha } of all) {
      if (q.hill !== k) continue;
      const x = v.now + (q.t - v.t) * v.speed, z = v.size * SCALE[k] * q.size, foot = (a: number) => edgeOf(v, k, q.t + (a * z) / v.speed) + 1, p = palette(q.t);
      if (q.kind === 'pool') { pools.push([x, z, alpha, p]); continue; }
      const found: Array<[number, number, number]> = [];
      c.globalAlpha = alpha; c.fillStyle = fill;
      stand(c, q.kind, x, z, q.seed, foot, p[6], glow, k < 2, found);
      if (rim) stand(rim, q.kind, x, z, q.seed, foot, p[6], 0, false);
      if (lamps) for (const [dx, y, r] of found) lamps.push({ t: q.t + dx / v.speed, y, r, col: p[6], hill: k });
    }
    c.globalAlpha = 1; c.fillStyle = fill;
    const line = new Path2D(), body = new Path2D();
    body.moveTo(-step, v.h + 2);
    for (let x = -step; x <= v.w + step; x += step) { const y = edgeOf(v, k, tAt(x)); body.lineTo(x, y); line[x < 0 ? 'moveTo' : 'lineTo'](x, y); }
    body.lineTo(v.w + step, v.h + 2); body.closePath();
    c.fill(body); rim?.fill(body);
    // the crest catches a little light, and the foot sinks into haze
    const top = heightOf(v, [43, 53, 61, 69][k]), mid = palette(tAt(v.w / 2)), crest = mixRgb(mid[6], mid[1], 0.6), shine = c.createLinearGradient(0, top, 0, top + v.px * 15);
    shine.addColorStop(0, css(crest, 0.13)); shine.addColorStop(1, css(crest, 0)); c.fillStyle = shine; c.fill(body);
    if (k > 0) for (let x = 0; x < v.w; x += 48) {
      const b = v.biome(tAt(x + 24)), mist = clamp(b[CLARINET] * 0.75 + Math.max(0, v.depth - 0.55) * 0.9);
      if (mist < 0.04) continue;
      const p = palette(tAt(x + 24)), foot = heightOf(v, [0, 40, 50, 57][k]), g = c.createLinearGradient(0, foot - v.px * 9, 0, foot + v.px * 5);
      g.addColorStop(0, css(p[1], 0)); g.addColorStop(0.6, css(mixRgb(p[1], p[6], 0.2), 0.3 * mist)); g.addColorStop(1, css(p[1], 0));
      c.fillStyle = g; c.fillRect(x, foot - v.px * 9, 48, v.px * 14);
    }
    for (const [x, z, alpha, p] of pools) { // still water just under the crest, catching the light
      const y = edgeOf(v, k, tAt(x)) + 9 * z;
      c.fillStyle = css(p[6], 0.25 * alpha); c.beginPath(); c.ellipse(x, y, 19 * z, 2.7 * z, 0, 0, TAU); c.fill();
      c.fillStyle = css(p[6], 0.2 * alpha); c.beginPath(); c.ellipse(x + 3 * z, y - 0.4 * z, 9 * z, z, 0, 0, TAU); c.fill();
    }
    // the edge itself is the voice: clearest at the bar, fading both ways
    const r = rim ?? c, tone: Rgb = k === 3 ? [227, 217, 243] : [244, 238, 226], peak = k === 3 ? 0.85 : 0.7;
    r.globalCompositeOperation = 'source-over'; r.lineWidth = v.h < 200 ? 0.8 : 1.5; r.lineJoin = 'round';
    if (rim) r.strokeStyle = css(tone, peak); else { const g = c.createLinearGradient(0, 0, v.w, 0); for (const [at, a] of fades(v)) g.addColorStop(at, css(tone, peak * a)); r.strokeStyle = g; }
    r.stroke(line);
    if (k === 3 && v.turns) posts(r, v, from, to, palette, !rim);
  }
}
/** Where on the screen a line has which strength. */
const fades = (v: SceneView): Array<[number, number]> => { const mid = clamp(v.now / v.w, 0.01, 0.99), far = Math.min(1, mid + 0.35); return [[0, FADE[0][1]], [mid, 1], [far === 1 ? 0.999 : far, FADE[1][1]], [1, FADE[2][1]]]; };
const strength = (l: Array<[number, number]>, x: number): number => { for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const [a, u] = l[i - 1], [b, w] = l[i]; return u + ((w - u) * (x - a)) / (b - a); } return l[l.length - 1][1]; };

/** Where the chord changes, a post with a small lamp stands on the far hill: taller for a bigger change, golden where it comes home. */
function posts(c: Ctx, v: SceneView, from: number, to: number, palette: (t: number) => Palette, faded: boolean): void {
  const z = Math.min(1.25, v.size), l = fades(v);
  for (const { t, much, home } of v.turns!(from, to)) {
    const x = v.now + (t - v.t) * v.speed, y = edgeOf(v, 3, t), h = (8 + 13 * much) * z, a = faded ? strength(l, clamp(x / v.w)) : 1, col = home ? GOLD : mixRgb(palette(t)[6], [255, 255, 255], 0.3);
    c.strokeStyle = css(col, a * 0.75); c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x, y - h); c.stroke();
    c.fillStyle = css(col, a); disc(c, x, y - h, 1.9 * z);
  }
}

/** How far beyond the screen the picture goes. */
const MORE = 256;
class Ground {
  private land: HTMLCanvasElement | null = null;
  private rim: HTMLCanvasElement | null = null;
  private of: object | null = null;
  private key = '';
  /** The time at the left edge of the picture. */
  private from = 0;
  private lamps: Lamp[] = [];
  show(c: Ctx, v: SceneView): void {
    if (!v.land) { this.of = null; hills(c, null, v, v.glow, null); return; }
    const W = v.w + MORE, top = Math.floor(heightOf(v, 77) - 34 * v.size), H = Math.ceil(v.h - top), s = Math.min(v.dpr ?? 1, 4000 / W), left = v.t - v.now / v.speed, key = [W, H, s, v.now, v.px, v.size, v.floor, !!v.turns].join();
    let off = (left - this.from) * v.speed;
    if (this.of !== v.land || this.key !== key || off < 0 || off > MORE || !this.land || !this.rim) {
      const w = Math.ceil(W * s), h = Math.ceil(H * s);
      if (!this.land || !this.rim || this.land.width !== w || this.land.height !== h) { this.land = blank(w, h); this.rim = blank(w, h); }
      this.of = v.land; this.key = key; this.from = left; this.lamps = []; off = 0;
      const [a, b] = [this.land, this.rim].map((el) => { const q = el.getContext('2d')!; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, h); q.setTransform(s, 0, 0, s, 0, -top * s); return q; });
      hills(a, b, { ...v, w: W, t: left, now: 0 }, 0.5, this.lamps);
    }
    c.drawImage(this.land, off * s, 0, v.w * s, H * s, 0, top, v.w, H);
    // the lines in upright slices, each as bright as its place on the screen
    const d = v.dpr ?? 1, wide = Math.max(8, Math.round((v.w * d) / 40)) / d, l = fades(v), was = c.globalAlpha;
    for (let x = 0; x < v.w; x += wide) { const n = Math.min(wide, v.w - x); c.globalAlpha = strength(l, clamp((x + n / 2) / v.w)); c.drawImage(this.rim, (off + x) * s, 0, n * s, H * s, x, top, n, H); }
    c.globalAlpha = was;
    // windows brighten with the notes
    const more = v.glow - 0.5;
    if (more > 0.03) for (const q of this.lamps) { const x = v.now + (q.t - v.t) * v.speed; if (x > -30 && x < v.w + 30 && (q.hill === 0 || q.y < edgeOf(v, 0, q.t))) { halo(c, x, q.y, q.r, q.col, 0.7 * more); halo(c, x, q.y, q.r * 0.24, q.col, more); } }
  }
}
const grounds = new WeakMap<object, Ground>();
/** Every canvas keeps its own land. */
export const groundOf = (c: Ctx): Ground => { let g = grounds.get(c.canvas); if (!g) grounds.set(c.canvas, g = new Ground()); return g; };
