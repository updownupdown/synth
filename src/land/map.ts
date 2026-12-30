/**
 * The ground of the map. Every world is a hill. The colour of a world begins at a contour line and
 * lightens at each line above it, so the colours and the lines always agree. Low ground is neutral.
 */
import { biomeAt, css, mixRgb, paletteOf, SONG_SPOTS, WORLD_SPOTS, type Rgb } from './places';

const X0 = -330, Y0 = -330, X1 = 1130, Y1 = 1100, NX = 147, NY = 144;
const LEVELS = [0.13, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.94];
type Ring = Array<[number, number]>;

const bend = (x: number, y: number): [number, number] => [
  x + 22 * Math.sin(y / 61 + 0.4) + 11 * Math.sin(x / 37 + y / 83), y + 20 * Math.sin(x / 67 + 1.9) + 10 * Math.sin(y / 33 - x / 97),
];
const HILLS = WORLD_SPOTS.map((w) => bend(w.x, w.y)), KNOLLS = SONG_SPOTS.map((s) => bend(s.x, s.y));
/** Height of the ground, about 0..1. */
export function groundAt(px: number, py: number): number {
  const [x, y] = bend(px, py);
  let far = 0;
  for (const w of HILLS) { const d2 = (w[0] - x) ** 2 + (w[1] - y) ** 2; far += Math.exp(-7 * Math.sqrt(d2) / 118); }
  const d = (-Math.log(far + 1e-12) / 7) * 118;
  let z = Math.exp(-((Math.max(0, d) / 88) ** 1.5));
  for (const s of KNOLLS) z += 0.05 * Math.exp(-((s[0] - x) ** 2 + (s[1] - y) ** 2) / 900);
  return z + 0.02 * Math.sin(x / 23) * Math.sin(y / 29);
}

/** Closed outlines of everything above a level. */
function outlines(z: Float32Array, level: number): Ring[] {
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= NY ? -1 : z[j * NX + i]);
  const next = new Map<string, { to: string; p: [number, number] }>();
  const pos = (i: number, j: number): [number, number] => [X0 + (i * (X1 - X0)) / (NX - 1), Y0 + (j * (Y1 - Y0)) / (NY - 1)];
  const cut = (a: [number, number], b: [number, number]): [string, [number, number]] => {
    const [p, q] = a[0] + a[1] * 1e4 < b[0] + b[1] * 1e4 ? [a, b] : [b, a];
    const u = at(...p), v = at(...q), f = Math.max(0.02, Math.min(0.98, (level - u) / (v - u))), P = pos(...p), Q = pos(...q);
    return [`${p}|${q}`, [P[0] + (Q[0] - P[0]) * f, P[1] + (Q[1] - P[1]) * f]];
  };
  for (let j = -1; j < NY; j++) for (let i = -1; i < NX; i++) {
    const c: Array<[number, number]> = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], up = c.map((q) => at(...q) >= level);
    // walk the cell's edges clockwise: a line enters where the ground rises and leaves where it falls
    const enter: Array<[string, [number, number]]> = [], leave: typeof enter = [];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (up[e] === up[f]) continue; (up[e] ? leave : enter).push(cut(c[e], c[f])); }
    leave.forEach((l, k) => { const o = enter.length === 2 ? enter[(k + (up[0] ? 1 : 0)) % 2] : enter[0]; next.set(l[0], { to: o[0], p: l[1] }); });
  }
  const rings: Ring[] = [];
  while (next.size) {
    const [start] = next.keys();
    const r: Ring = [];
    for (let k: string | undefined = start; k !== undefined;) { const n: { to: string; p: [number, number] } | undefined = next.get(k); if (!n) break; next.delete(k); r.push(n.p); k = n.to; }
    if (r.length > 7) rings.push(r);
  }
  return rings;
}

let made: { rings: Ring[][]; hue: Array<Rgb[]> } | null = null;
const HX = 74, HY = 72;
function make(): NonNullable<typeof made> {
  const z = new Float32Array(NX * NY);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) z[j * NX + i] = groundAt(X0 + (i * (X1 - X0)) / (NX - 1), Y0 + (j * (Y1 - Y0)) / (NY - 1));
  const cells: number[][] = [];
  for (let j = 0; j < HY; j++) for (let i = 0; i < HX; i++) {
    const w = biomeAt(X0 + ((i + 0.5) * (X1 - X0)) / HX, Y0 + ((j + 0.5) * (Y1 - Y0)) / HY).map((v) => v ** 2.6), s = w.reduce((a, b) => a + b, 0);
    cells.push(w.map((v) => v / s));
  }
  const low: Rgb = [31, 31, 43];
  const hue = [0, ...LEVELS].map((_, l) => cells.map((w) => {
    const p = paletteOf(w), t = l / LEVELS.length;
    const tint = mixRgb(mixRgb(p[4], p[3], 0.35 + t), mixRgb(p[3], p[2], 0.75), t * 0.85);
    return mixRgb(low, tint, [0.12, 0.34, 0.58][l] ?? 1); // the valleys between two worlds stay quiet
  }));
  return { rings: LEVELS.map((l) => outlines(z, l)), hue };
}

const trace = (c: CanvasRenderingContext2D, rings: Ring[], X: (x: number) => number, Y: (y: number) => number): void => {
  c.beginPath();
  for (const r of rings) {
    const n = r.length, m = (i: number): [number, number] => { const a = r[i % n], b = r[(i + 1) % n]; return [X((a[0] + b[0]) / 2), Y((a[1] + b[1]) / 2)]; };
    c.moveTo(...m(0));
    for (let i = 1; i <= n; i++) c.quadraticCurveTo(X(r[i % n][0]), Y(r[i % n][1]), ...m(i));
    c.closePath();
  }
};

export interface MapBox { w: number; h: number; k: number; cx: number; cy: number }
export const mapX = (b: MapBox, x: number): number => b.w / 2 + (x - b.cx) * b.k;
export const mapY = (b: MapBox, y: number): number => b.h / 2 + (y - b.cy) * b.k;
export const mapInv = (b: MapBox, px: number, py: number): [number, number] => [(px - b.w / 2) / b.k + b.cx, (py - b.h / 2) / b.k + b.cy];
/** How far the land reaches: its outermost line, as x0, y0, x1, y1. */
export function landBox(): [number, number, number, number] {
  made ??= make();
  const all = made.rings[0].flat(), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
/** Fits the whole land into a box, with some air round it, leaving `top` and `low` pixels for what lies over it. */
export function fitMap(w: number, h: number, top = 0, low = 0, air = 0): MapBox {
  const [x0, y0, x1, y1] = landBox(), k = Math.max(0.05, Math.min((w - 2 * air) / (x1 - x0), (h - top - low - 2 * air) / (y1 - y0)));
  return { w, h, k, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - (top - low) / 2 / k };
}

/** `small` is a scratch canvas of any size; it holds the colours of one level at a time. */
export function paintGround(c: CanvasRenderingContext2D, b: MapBox, small: HTMLCanvasElement): void {
  made ??= make();
  const X = (x: number) => mapX(b, x), Y = (y: number) => mapY(b, y);
  small.width = HX; small.height = HY;
  const s = small.getContext('2d')!;
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  made.hue.forEach((cells, l) => {
    const img = s.createImageData(HX, HY);
    cells.forEach((q, i) => { img.data[i * 4] = q[0]; img.data[i * 4 + 1] = q[1]; img.data[i * 4 + 2] = q[2]; img.data[i * 4 + 3] = 255; });
    s.putImageData(img, 0, 0);
    c.save();
    if (l) { trace(c, made!.rings[l - 1], X, Y); c.clip(); }
    c.drawImage(small, X(X0), Y(Y0), (X1 - X0) * b.k, (Y1 - Y0) * b.k);
    c.restore();
    if (l) { trace(c, made!.rings[l - 1], X, Y); c.strokeStyle = css([255, 248, 232], l === 1 ? 0.2 : 0.11); c.lineWidth = 1; c.stroke(); }
  });
}
