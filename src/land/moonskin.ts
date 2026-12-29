/**
 * The ground of the moon, worked out once and without a picture: how light it is and how it slopes, point by point on a
 * map of the whole ball. Dark plains, craters of all sizes, and two young ones with rays.
 */
type V3 = [number, number, number];
export const W = 384, H = 192;
export interface Skin { tone: Float32Array; east: Float32Array; north: Float32Array }

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const soft = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const h3 = (x: number, y: number, z: number): number => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 873357470); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h3(X, Y, Z), h3(X + 1, Y, Z), u), l(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v), l(l(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), l(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w);
}
/** 0..1, middle about a half. */
const fbm = (x: number, y: number, z: number, n: number): number => { let s = 0, a = 0.5, q = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y, z); q += a; a *= 0.5; x = x * 2.03 + 11.7; y = y * 2.03 + 5.1; z = z * 2.03 + 7.9; } return s / q; };

export function makeSkin(): Skin {
  const tone = new Float32Array(W * H), h = new Float32Array(W * H), east = new Float32Array(W * H), north = new Float32Array(W * H), pits: Array<[V3, number, number]> = [];
  for (let i = 0; i < 150; i++) {
    const z = 2 * h3(i, 1, 9) - 1, t = TAU * h3(i, 2, 9), q = Math.sqrt(1 - z * z), r = i < 3 ? [0.17, 0.13, 0.1][i] : 0.024 + 0.1 * h3(i, 3, 9) ** 3.4;
    pits.push([i < 3 ? ([[-0.3, 0.72, 0.62], [0.52, 0.2, 0.83], [-0.62, -0.32, 0.72]] as V3[])[i] : [q * Math.cos(t), z, q * Math.sin(t)], r, i < 3 ? 1 : 0.5 + 0.5 * h3(i, 4, 9)]);
  }
  for (let j = 0; j < H; j++) {
    const lat = Math.PI * ((j + 0.5) / H - 0.5), y = Math.sin(lat), q = Math.cos(lat);
    for (let i = 0; i < W; i++) {
      const lon = TAU * (i / W), x = q * Math.sin(lon), z = q * Math.cos(lon), k = j * W + i;
      const wide = fbm(x * 1.7 + 3.1, y * 1.7 + 8, z * 1.7 + 1.2, 4), sea = soft(0.5, 0.6, wide + 0.12 * (fbm(x * 6, y * 6, z * 6, 3) - 0.5)), fine = fbm(x * 9 + 4, y * 9, z * 9, 4);
      let up = (fine - 0.5) * 0.05 * (1 - 0.8 * sea), ray = 0;
      for (const [c, r, d] of pits) {
        const dot = c[0] * x + c[1] * y + c[2] * z;
        if (dot < 1 - r * r * 1.7) continue;
        const t = Math.sqrt(Math.max(0, 2 * (1 - dot))) / r; // 1 on the rim
        up += d * r * 0.34 * (t < 1 ? -1 + 1.55 * t ** 3.2 : 0.55 * Math.max(0, 1 - (t - 1) / 0.75) ** 2);
      }
      for (const [c, r] of pits.slice(0, 2)) { const t = Math.acos(clamp(c[0] * x + c[1] * y + c[2] * z, -1, 1)) / r; if (t < 6) ray = Math.max(ray, (1 - t / 6) ** 1.6 * soft(0.42, 0.75, noise(Math.atan2(y - c[1], x - c[0]) * 4.2, r * 50, 3) * 0.75 + 0.25 * fine + (t < 1.6 ? 0.25 : 0))); }
      tone[k] = clamp(0.84 - 0.4 * sea + 0.3 * (fine - 0.5) + 0.22 * ray); h[k] = up;
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const across = Math.cos(Math.PI * ((j + 0.5) / H - 0.5)), calm = soft(0.1, 0.5, across), k = j * W; // the poles stay smooth
    east[k + i] = ((h[k + ((i + 1) % W)] - h[k + ((i + W - 1) % W)]) / ((2 * TAU * Math.max(0.12, across)) / W)) * calm;
    north[k + i] = (calm * (h[Math.min(H - 1, j + 1) * W + i] - h[Math.max(0, j - 1) * W + i])) / (TAU / H);
  }
  return { tone, east, north };
}
