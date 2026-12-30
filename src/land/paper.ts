/**
 * The paper everything is printed on. It belongs to the screen and not to the land: the land slides by underneath and the
 * paper lies still. It is one square of paper, worked out once in the screen's own points and laid edge to edge. It is lit
 * a little from the top left, like paper with a tooth, so it reads as a surface and not as noise, and light and dark
 * nearly balance, so no colour changes. It also breaks up the steps that a slow run of colour shows on a dark screen.
 */
import { blank } from './canvas';

type Ctx = CanvasRenderingContext2D;
/** The side of the square, in points of the screen. A power of two. */
const SIDE = 512;
/** How strong it is: the share of white, or of black, in a grain of the usual strength. */
const LIGHT = 0.014, DARK = 0.016;

function random(seed: number): () => number {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Softens a square that goes on over its own edges: a point and its neighbours at a distance of 1 along both directions, as often as `r` asks. */
function soften(from: Float32Array, n: number, r: number): Float32Array {
  const m = n - 1, all = n * n - 1;
  let z = from;
  // every pass widens a point by a set amount, so the number of passes and their weight make up any width
  const passes = Math.max(1, Math.ceil((r * r) / 0.6)), side = Math.min(0.32, (r * r) / passes / 2), mid = 1 - 2 * side;
  for (let p = 0; p < passes; p++) {
    const a = new Float32Array(n * n), b = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { const o = j * n; for (let i = 0; i < n; i++) a[o + i] = mid * z[o + i] + side * (z[o + ((i - 1) & m)] + z[o + ((i + 1) & m)]); }
    for (let i = 0; i <= all; i++) b[i] = mid * a[i] + side * (a[(i - n) & all] + a[(i + n) & all]);
    z = b;
  }
  return z;
}
/** Brings the mean to 0 and the usual size of a value to 1. */
function even(z: Float32Array): Float32Array {
  let m = 0, q = 0;
  for (let i = 0; i < z.length; i++) m += z[i];
  m /= z.length;
  for (let i = 0; i < z.length; i++) q += (z[i] - m) ** 2;
  const s = Math.sqrt(q / z.length) || 1;
  for (let i = 0; i < z.length; i++) z[i] = (z[i] - m) / s;
  return z;
}

/** Light and shade of a square of paper: 0 on average, 1 in the usual size. `fine` is how many points of the screen make one of ours. */
export function paperOf(fine: number, n = SIDE): Float32Array {
  const next = random(7), all = n * n - 1, m = n - 1, noise = () => { const z = new Float32Array(n * n); for (let i = 0; i <= all; i++) z[i] = next() - 0.5; return z; };
  const high = even(soften(noise(), n, 0.3 * fine)), felt = even(soften(noise(), n, 0.72 * fine));
  for (let i = 0; i <= all; i++) high[i] += 0.5 * felt[i];
  // a few fibres, pressed into the sheet every which way
  for (let k = Math.round((n / fine) ** 2 / 420); k > 0; k--) {
    let x = next() * n, y = next() * n, a = next() * 6.283;
    const turn = ((next() - 0.5) * 0.09) / fine, deep = 0.5 + 0.7 * next();
    for (let l = (5 + 13 * next()) * fine; l > 0; l--) { high[(y & m) * n + (x & m)] += deep; x += Math.cos(a); y += Math.sin(a); a += turn; }
  }
  // what rises toward the light is a little brighter, and what falls away from it a little darker
  const d = Math.max(1, Math.round(fine * 0.6)) * (n + 1), lit = new Float32Array(n * n);
  for (let i = 0; i <= all; i++) lit[i] = high[i] + 0.3 * (high[i] - high[(i - d) & all]);
  return even(lit);
}

let made: { fine: number; el: HTMLCanvasElement } | null = null;
function sheet(fine: number): HTMLCanvasElement {
  if (made?.fine === fine) return made.el;
  const z = paperOf(fine), el = blank(SIDE, SIDE), c = el.getContext('2d')!, img = c.createImageData(SIDE, SIDE), p = img.data;
  for (let i = 0; i < z.length; i++) {
    const v = z[i], up = v > 0, k = i * 4;
    p[k] = up ? 255 : 8; p[k + 1] = up ? 250 : 6; p[k + 2] = up ? 240 : 14;
    p[k + 3] = Math.round(Math.min(3, Math.abs(v)) * (up ? LIGHT : DARK) * 255);
  }
  c.putImageData(img, 0, 0);
  made = { fine, el };
  return el;
}
const patterns = new WeakMap<object, { of: HTMLCanvasElement; pattern: CanvasPattern }>();
/** Lays the paper over a finished picture. `dpr` is how many points of the screen make one of ours, and `much` how strong it is. */
export function grain(c: Ctx, dpr: number, much = 1): void {
  const of = sheet(Math.max(1, Math.round(dpr * 4) / 4));
  let q = patterns.get(c);
  if (q?.of !== of) {
    const pattern = c.createPattern(of, 'repeat');
    if (!pattern) return;
    patterns.set(c, q = { of, pattern });
  }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = much; c.globalCompositeOperation = 'source-over'; c.fillStyle = q.pattern;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}
