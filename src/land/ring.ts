/**
 * The ring of the world we stand on, seen in perspective: its near side passes high over the moon, and its far side sinks
 * thin behind the horizon. It turns with the music. Every part of the harmony has a band of its own. What sounds now is
 * above the moon, what comes arrives from the right, and what was leaves to the left. A note that stays while the chords
 * change draws one long arc, golden when it belongs to the home chord.
 */
import { css, mixRgb, type Palette, type Rgb } from './places';
import type { Arc } from './score';

type Ctx = CanvasRenderingContext2D;
/** `on` is how much of it is there, 0..1. */
export interface RingView { w: number; line: number; px: number; clear: number; moon: { x: number; y: number; r: number }; p: Palette; t: number; arcs: Arc[]; on: number }

const FULL = Math.PI * 2, GOLD: Rgb = [255, 216, 143];
/** How many bands there are, and the seconds of one turn. */
export const BANDS = 6, TURN = 170;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Where a point of the ring stands in the picture. Angle 0 is right above the moon, angles grow to the right, and the outer edge is at 1. */
interface View { at: (a: number, r: number) => [number, number]; inner: number; near: number; far: number }
let seen: { key: string; view: View }[] = [];
type Place = Omit<RingView, 't' | 'arcs' | 'on'>;
function viewOf(g: Place): View {
  const key = [g.w, g.line, g.moon.x, g.moon.y, g.moon.r].map((n) => n.toFixed(1)).join(), had = seen.find((q) => q.key === key);
  if (had) return had.view;
  const view = makeView(g);
  seen = [{ key, view }, ...seen.slice(0, 3)];
  return view;
}
function makeView({ w, line, px, moon }: Place): View {
  const slim = w < 640, inner = slim ? 0.905 : 0.885, z0 = 1.75, clear = moon.r * 3.05;
  const half = slim ? w * 0.74 : Math.min(w * 0.42, line * 1.2), mid = slim ? w * 0.72 : Math.max(half + w * 0.015, moon.x + half * 0.3), roll = slim ? 0.03 : -0.09, S = half * z0, under = line + px * 0.5, cr = Math.cos(roll), sr = Math.sin(roll);
  const build = (over: number): View => {
    // the tilt at which its inner edge passes at `over` in front and its outer edge meets the horizon behind
    const front = (i: number) => (S * inner * Math.sin(i)) / (z0 - inner * Math.cos(i)), back = (i: number) => (S * Math.sin(i)) / (z0 + Math.cos(i));
    let lo = 0.05, hi = 1.45;
    for (let n = 0; n < 22; n++) { const i = (lo + hi) / 2; if (front(i) + back(i) < under - over) lo = i; else hi = i; }
    const tilt = (lo + hi) / 2, si = Math.sin(tilt), ci = Math.cos(tilt), y0 = over + front(tilt);
    const raw = (a: number, r: number): [number, number] => { const k = S / (z0 - r * Math.cos(a) * ci), X = r * Math.sin(a) * k, Y = -r * Math.cos(a) * si * k; return [mid + X * cr - Y * sr, y0 + X * sr + Y * cr]; };
    let turn = 0, best = 1e9;
    for (let a = -1.8; a < 1.8; a += 0.01) { const d = Math.abs(raw(a, 0.94)[0] - moon.x); if (d < best) { best = d; turn = a; } }
    return { at: (a, r) => raw(a + turn, r), inner, near: y0 - (S * si) / (z0 - ci), far: under };
  };
  // lifted until no note around the moon touches it
  let v = build(moon.y - clear);
  for (let n = 1; n < 24; n++) { let gap = 1e9; for (let a = -0.9; a < 0.9; a += 0.05) { const [x, y] = v.at(a, inner); gap = Math.min(gap, Math.hypot(x - moon.x, y - moon.y)); } if (gap >= clear) break; v = build(moon.y - clear - n * 5); }
  return v;
}
/** A strip of the ring between two angles and two distances. With `thin` its ends taper off over that angle. */
function strip(k: Ctx, v: View, a0: number, a1: number, r0: number, r1: number, thin = 0): void {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 0.07)), m = (r0 + r1) / 2, h = (r1 - r0) / 2, e = Math.min(thin, (a1 - a0) / 2), tall = (i: number) => (e ? h * Math.sqrt(clamp((Math.min(i, n - i) * ((a1 - a0) / n)) / e)) : h);
  k.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = v.at(a0 + ((a1 - a0) * i) / n, m + tall(i)); k[i ? 'lineTo' : 'moveTo'](x, y); }
  for (let i = n; i >= 0; i--) { const [x, y] = v.at(a0 + ((a1 - a0) * i) / n, m - tall(i)); k.lineTo(x, y); }
  k.closePath(); k.fill();
}

/** Clearer in front, faint far away. */
function depth(c: Ctx, v: View, col: Rgb, near: number, far: number, clear: number): CanvasGradient {
  const f = c.createLinearGradient(0, 0, 0, v.far), y = (at: number) => clamp(at / v.far), top = Math.min(clear, v.far * 0.5), of = (at: number) => { const k = clamp((at - v.near) / (v.far - v.near)); return k < 0.45 ? mix(near, mix(far, near, 0.42), k / 0.45) : mix(mix(far, near, 0.42), far, (k - 0.45) / 0.55); };
  // it dims where it passes the name of the place
  f.addColorStop(0, css(col, near * 0.25)); f.addColorStop(y(top * 0.72), css(col, of(top * 0.72) * 0.35)); f.addColorStop(y(top * 1.15), css(col, of(top * 1.15)));
  for (const k of [0.6, 0.8, 1]) f.addColorStop(k, css(col, of(v.far * k)));
  return f;
}
const light = (p: Palette): Rgb => mixRgb(p[6], p[1], 0.15);

/** The bands without any notes. They never move. */
export function paintBands(c: Ctx, g: Place): void {
  const v = viewOf(g), one = (1 - v.inner) / BANDS;
  c.fillStyle = depth(c, v, light(g.p), 0.05, 0.035, g.clear);
  for (let b = 0; b < BANDS; b++) strip(c, v, 0, FULL, v.inner + one * (b + 0.1), v.inner + one * (b + 0.9));
}
/** The notes on them, at a moment. */
export function paintNotes(c: Ctx, g: RingView): void {
  const { t, on } = g, v = viewOf(g), one = (1 - v.inner) / BANDS, pale = depth(c, v, light(g.p), 0.17 * on, 0.07 * on, g.clear), warm = depth(c, v, GOLD, 0.2 * on, 0.08 * on, g.clear), from = t - TURN / 2, to = t + TURN / 2;
  for (const q of g.arcs) {
    if (q.to <= from || q.from >= to || q.band >= BANDS) continue;
    const a0 = ((Math.max(from, q.from) - t) / TURN) * FULL + 0.008, a1 = ((Math.min(to, q.to) - t) / TURN) * FULL - 0.012, r = v.inner + one * (BANDS - 1 - q.band);
    if (a1 - a0 < 0.025) continue;
    c.fillStyle = q.home ? warm : pale;
    strip(c, v, a0, a1, r + one * 0.2, r + one * 0.78, 0.05); strip(c, v, a0, a1, r + one * 0.4, r + one * 0.62, 0.05);
  }
}
