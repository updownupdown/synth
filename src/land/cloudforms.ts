/**
 * The shapes of the clouds, worked out once as light and shade without colour. Pure sums with no canvas,
 * so a worker does them (clouds.worker.ts) and the picture never waits.
 */
import { hash } from './sow';

const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- noise

/** Smooth noise that repeats after `px` by `py` cells, about -1..1. */
function field(seed: number): (x: number, y: number, px: number, py: number) => number {
  const g = new Float32Array(512), p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) { const a = hash(i, seed) * Math.PI * 2; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); p[i] = i; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(hash(i, seed + 0.5) * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const dot = (ix: number, iy: number, fx: number, fy: number) => { const k = p[(p[ix & 255] + iy) & 255] * 2; return g[k] * fx + g[k + 1] * fy; };
  return (x, y, px, py) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const ax = ((x0 % px) + px) % px, bx = (ax + 1) % px, ay = ((y0 % py) + py) % py, by = (ay + 1) % py;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = dot(ax, ay, fx, fy), b = dot(bx, ay, fx - 1, fy), c = dot(ax, by, fx, fy - 1), d = dot(bx, by, fx - 1, fy - 1);
    return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
  };
}
type Noise = ReturnType<typeof field>;
const fbm = (n: Noise, x: number, y: number, px: number, py: number, oct: number): number => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * n(x + i * 7.3, y + i * 3.1, px, py); x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5; } return s; };

/** A cloud without colour: how thick it is, and how much light comes through or lands on it. Both are pixels of see-through white. */
export interface Raw { w: number; h: number; mass: Uint8ClampedArray<ArrayBuffer>; lit: Uint8ClampedArray<ArrayBuffer> }
function shape(w: number, h: number, mass: Float32Array, lit: Float32Array): Raw {
  const put = (a: Float32Array): Uint8ClampedArray<ArrayBuffer> => {
    const d = new Uint8ClampedArray(w * h * 4);
    // a little grain in the last step, or wide soft edges show as rings
    for (let i = 0; i < a.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = clamp(a[i]) * 254 + hash(i, 5) * (a[i] > 0.002 ? 1 : 0); }
    return d;
  };
  return { w, h, mass: put(mass), lit: put(lit) };
}

/**
 * A long low cloud from the side: many soft balls heaped on a flat base, small ones on the shoulders of big ones,
 * then worn away at the edges and lit from above.
 */
function bank(seed: number, w = 640, h = 176): Raw {
  const n = field(seed), size = new Float32Array(w * h), dens = new Float32Array(w * h), lit = new Float32Array(w * h), foot = h * 0.76, one = 1 / h, r = (i: number, k: number) => hash(seed * 31 + i, k);
  const lean = 0.5 * (hash(seed, 2) - 0.5), peaks = 1.3 + hash(seed, 3) * 1.3, tallAt = (u: number) => clamp(1 - Math.abs(u + lean * (1 - u * u)) ** 2) ** 1.2 * (0.1 + 0.9 * clamp(0.42 + 0.95 * n(u * peaks + 9, seed * 0.37, 256, 256)));
  const ball = (cx: number, cy: number, R: number, flat: number): void => {
    for (let y = Math.max(0, Math.ceil(cy - R * flat)), y1 = Math.min(h - 1, cy + R * flat); y <= y1; y++) for (let x = Math.max(0, Math.ceil(cx - R)), x1 = Math.min(w - 1, cx + R); x <= x1; x++) {
      const d = ((x - cx) / R) ** 2 + ((y - cy) / (R * flat)) ** 2;
      if (d < 1) { const i = y * w + x, v = (1 - d) * (1 - d), o = size[i]; size[i] = o + v - o * v; } // laid over each other, never added up past one
    }
  };
  for (let i = 0; i < 26; i++) { const u = (i + r(i, 1)) / 13 - 1, t = tallAt(u); ball((u * 0.5 + 0.5) * w, foot - h * 0.02, w * (0.05 + 0.05 * r(i, 2)) * (0.45 + t), 0.2 + 0.16 * r(i, 3)); }
  for (let i = 0; i < 90; i++) {
    const u = (r(i, 4) * 2 - 1) * 0.94, t = tallAt(u), up = r(i, 5) ** 0.8, R = h * (0.05 + 0.21 * t * (1 - 0.62 * up)) * (0.7 + 0.6 * r(i, 6));
    ball((u * 0.5 + 0.5) * w, foot - Math.max(0, t * up * h * 0.6 - R * 0.2), R * 1.12, 0.86);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, up = (foot - y) * one;
    if (size[i] < 0.01 && up > 0.36) continue;
    const X = x * one, Y = y * one, wear = fbm(n, X * 5.2, Y * 6.2, 256, 256, 4), soft = fbm(n, X * 1.5 + 30, Y * 6, 256, 256, 3);
    const u = (x / w) * 2 - 1, core = 0.75 * step(0.44, 0.2, up / Math.max(0.03, tallAt(u))) * step(-0.05, 0.02, up); // no holes low down
    const thick = Math.max(size[i], core), ends = step(1, 0.7, Math.abs(u) + soft * 0.2);
    dens[i] = step(0.06, 0.9, thick + wear * 0.62) * step(-0.12, 0.16, up + soft * 0.16) * ends;
  }
  // light falls in from above and a little from the left: what lies over a spot takes it away
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const i = y * w + x; if (dens[i] < 0.004) continue;
    let over = 0;
    for (let k = 1; k <= 9; k++) { const yy = y - k * 2 - k * k * 0.4, xx = x - k * 1.7; if (yy < 0 || xx < 0) break; const j = (yy | 0) * w + (xx | 0); over += dens[j]; }
    lit[i] = dens[i] * (0.05 + 0.7 * Math.exp(-0.3 * over) + 0.25 * Math.exp(-0.06 * over));
  }
  return shape(w, h, dens, lit);
}

/** High thin strands, combed by the wind. */
function wisp(seed: number, w = 720, h = 200): Raw {
  const n = field(seed + 50), mass = new Float32Array(w * h), lit = new Float32Array(w * h), curl = 0.5 + hash(seed, 6) * 0.6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, X = u * 3.6;
    const bend = curl * (u - 0.45) * (u - 0.45) * 1.1 + 0.16 * fbm(n, X * 0.8, v * 1.6, 256, 256, 2);
    const t = v - 0.42 + bend - 0.12;                                          // across the strands
    const comb = fbm(n, X * 1.15 + t * 2.4, t * 15 + 0.5 * n(X * 0.7, t * 3, 256, 256), 256, 256, 5);
    const patch = fbm(n, X * 0.9 + 70, t * 3.4 + 20, 256, 256, 3);
    const env = step(0, 0.3, u) * step(1, 0.45, u) * Math.exp(-((t / 0.2) ** 2));
    const d = env * step(-0.12, 0.62, comb * 0.9 + patch * 0.85);
    mass[y * w + x] = d * 0.8; lit[y * w + x] = d * d;
  }
  return shape(w, h, mass, lit);
}

/** Five banks and four wisps are enough that nobody sees them come round again. */
export const NAMES = ['b0', 'b1', 'b2', 'b3', 'b4', 'w0', 'w1', 'w2', 'w3'];
export const form = (name: string): Raw => (name[0] === 'b' ? bank : wisp)(Number(name[1]) + 1);
