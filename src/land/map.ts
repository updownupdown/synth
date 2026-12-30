/**
 * The ground of the map: a chart at night. Every world is a hill in its own light on a dark ground with a faint survey grid.
 * All of it comes from one height: the light grows with it, and gains a little more at every contour line, so the colours
 * and the lines always agree. Every fourth line is a little stronger, as on a real chart, and the slopes that face the top
 * left are a touch brighter. It is painted once and lies still.
 */
import { WORLDS } from '../audio/worlds';
import { blank } from './canvas';
import { biomeAt, SONG_SPOTS, WORLD_SPOTS, type Rgb } from './places';

const X0 = -330, Y0 = -330, X1 = 1130, Y1 = 1100, NX = 147, NY = 144;
/** The heights of the lines. The first is the shore of the land. */
const LEVELS = Array.from({ length: 12 }, (_, i) => 0.13 + i * 0.074);
/** The light of each world: its own colour as the landscape has it, clearer, since it stands on a dark ground. */
const LIGHTS: Record<string, string> = {
  'cathedral-strings': '#dfae7c', 'orbital-steelpan': '#4fb3cb', 'midnight-felt': '#7a90dc', 'tape-clarinet': '#7cc6a4',
  'sunlit-memory': '#ec8468', 'shadowed-vault': '#8478da', 'minimalist-organ': '#bb8cde', 'dusty-salon': '#d28f58',
};
const LIGHT = WORLDS.map((w) => [1, 3, 5].map((k) => parseInt(LIGHTS[w.id].slice(k, k + 2), 16)) as Rgb);
/** The light at a spot. Close to a world it is that world's own. */
export function lightAt(x: number, y: number): Rgb {
  const w = biomeAt(x, y).map((v) => v ** 1.5), s = w.reduce((a, b) => a + b, 0);
  return [0, 1, 2].map((c) => w.reduce((a, v, i) => a + (v / s) * LIGHT[i][c], 0)) as Rgb;
}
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
    if (r.length > (level < 0.7 ? 22 : 7)) rings.push(r); // a tiny hollow between hills is only clutter
  }
  return rings;
}

interface Made { rings: Ring[][]; hue: Uint8ClampedArray; glow: Uint8ClampedArray }
let made: Made | null = null;
function make(): Made {
  const z = new Float32Array(NX * NY), hue = new Uint8ClampedArray(NX * NY * 4), glow = new Uint8ClampedArray(NX * NY * 4), DX = (X1 - X0) / (NX - 1), DY = (Y1 - Y0) / (NY - 1);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) z[j * NX + i] = groundAt(X0 + i * DX, Y0 + j * DY);
  const at = (i: number, j: number) => z[Math.max(0, Math.min(NY - 1, j)) * NX + Math.max(0, Math.min(NX - 1, i))];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k = (j * NX + i) * 4, h = at(i, j), c = lightAt(X0 + i * DX, Y0 + j * DY), up = Math.max(0, h) ** 1.3;
    // how much the slope faces the light at the top left
    const face = Math.max(-1, Math.min(1, (at(i + 1, j) - at(i - 1, j) + at(i, j + 1) - at(i, j - 1)) * 1.9));
    for (let q = 0; q < 3; q++) { hue[k + q] = c[q] + (255 - c[q]) * 0.12; glow[k + q] = c[q] * (1 - 0.3 * Math.max(0, -face)); }
    hue[k + 3] = 255; glow[k + 3] = 255 * (0.04 * Math.min(1, h * 9) + 0.36 * up) * (1 + 0.42 * face);
  }
  return { rings: LEVELS.map((l) => outlines(z, l)), hue, glow };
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

/** Distance of the lines of the grid, in units of the map. */
const GRID = 148;
export function paintGround(c: CanvasRenderingContext2D, b: MapBox, dpr: number): void {
  made ??= make();
  const X = (x: number) => mapX(b, x), Y = (y: number) => mapY(b, y), { rings, hue, glow } = made, thin = Math.max(1, Math.round(dpr)) / dpr;
  const night = c.createRadialGradient(b.w / 2, b.h * 0.42, 0, b.w / 2, b.h * 0.46, Math.hypot(b.w, b.h) * 0.62);
  night.addColorStop(0, '#151c2b'); night.addColorStop(1, '#0b0f18');
  c.fillStyle = night; c.fillRect(0, 0, b.w, b.h);

  // the survey grid lies under the land, with a small cross where its lines meet
  const on = (v: number) => (Math.round(v * dpr) + 0.5 * (Math.round(thin * dpr) % 2)) / dpr, step = GRID * Math.max(1, Math.round(52 / (GRID * b.k))) * b.k, lines = (mid: number, end: number) => { const l: number[] = []; for (let v = mid - Math.floor(mid / step) * step; v < end; v += step) l.push(on(v)); return l; };
  const xs = lines(X(b.cx), b.w), ys = lines(Y(b.cy), b.h);
  c.lineWidth = thin; c.strokeStyle = 'rgba(186,202,230,0.05)'; c.beginPath();
  for (const x of xs) { c.moveTo(x, 0); c.lineTo(x, b.h); }
  for (const y of ys) { c.moveTo(0, y); c.lineTo(b.w, y); }
  c.stroke();
  c.strokeStyle = 'rgba(206,219,240,0.17)'; c.beginPath();
  for (const x of xs) for (const y of ys) { c.moveTo(x - 3.5, y); c.lineTo(x + 3.5, y); c.moveTo(x, y - 3.5); c.lineTo(x, y + 3.5); }
  c.stroke();

  const picture = (data: Uint8ClampedArray) => { const el = blank(NX, NY), q = el.getContext('2d')!, img = q.createImageData(NX, NY); img.data.set(data); q.putImageData(img, 0, 0); return el; };
  const spread = (q: CanvasRenderingContext2D, el: HTMLCanvasElement) => { q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; const w = (X1 - X0) / (NX - 1), h = (Y1 - Y0) / (NY - 1); q.drawImage(el, X(X0 - w / 2), Y(Y0 - h / 2), NX * w * b.k, NY * h * b.k); };
  spread(c, picture(glow));

  // terraces and lines are drawn in white, and then take the light of the place they are in
  const sheet = blank(Math.round(b.w * dpr), Math.round(b.h * dpr)), q = sheet.getContext('2d')!;
  q.setTransform(dpr, 0, 0, dpr, 0, 0); q.lineJoin = 'round';
  rings.forEach((r, l) => {
    trace(q, r, X, Y);
    q.fillStyle = `rgba(255,255,255,${l ? 0.017 : 0.03})`; q.fill();
    const main = l % 4 === 0; // the shore is one of them, but quieter
    q.lineWidth = main ? 1.15 : 0.8; q.strokeStyle = `rgba(255,255,255,${(l ? (main ? 0.3 : 0.15) : 0.26) + 0.014 * l})`; q.stroke();
  });
  q.globalCompositeOperation = 'source-in'; spread(q, picture(hue));
  c.drawImage(sheet, 0, 0, b.w, b.h);
}
