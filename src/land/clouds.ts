/**
 * Clouds, drawn the way the hills are: one smooth outline, one flat colour that is gone in the air at the foot, and a fine
 * line where the light falls. They tell the size of the room: a small one has a few low and small clouds, a cathedral has
 * large ones that stand high. Their outlines are worked out once, in units of their own width; a picture only moves,
 * sizes and fills them.
 */
import { css, mixRgb, type Palette, type Rgb } from './places';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
/** How many there are, 0..1, and how much of them is there. They are laid over the sky as one sheet, so two that overlap don't add up. */
const FULL = 0.75;
export const SHEET = 0.7;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** `body` closes the outline, `top` is only the side the light falls on. */
interface Form { body: Path2D; top: Path2D; tall: number }
const N = 72;
type Line = Array<[number, number]>;
function trace(p: Path2D, l: Line): void {
  p.moveTo(l[0][0], l[0][1]);
  for (let i = 1; i < l.length - 1; i++) p.quadraticCurveTo(l[i][0], l[i][1], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2);
  p.lineTo(l[l.length - 1][0], l[l.length - 1][1]);
}
/** Where a cloud is tallest, and how it thins out to both ends. */
const lean = (seed: number): number => 0.3 + 0.4 * hash(seed, 13);
const taper = (x: number, at: number): number => (x < at ? step(0, at, x) : step(1, at, x));

/** Round heads that lean on one another, higher on one side, small where the cloud runs out. */
export function heads(seed: number, tall: number): Line {
  const at = lean(seed), l: Array<{ x: number; r: number; y: number; h: number }> = [], out: Line = [];
  for (let x = 0.07, i = 0; x < 0.93; i++) { const e = taper(x, at), r = 0.05 + 0.075 * e * (0.7 + 0.6 * hash(seed + i, 3)); l.push({ x: x + r * 0.8, r, y: tall * 0.5 * e ** 0.8 * (0.8 + 0.4 * hash(seed + i, 4)), h: r * (0.72 + 0.2 * hash(seed + i, 5)) }); x += r * (1.15 + 0.3 * hash(seed + i, 6)); }
  for (let i = 0; i <= N * 2; i++) {
    const x = i / (N * 2); let s = 0; const k = 0.0045;
    for (const q of l) { const d = (x - q.x) / q.r; if (Math.abs(d) < 1) s += Math.exp((q.y * Math.sqrt(Math.sqrt(1 - d * d)) + q.h * Math.sqrt(1 - d * d)) / k); }
    out.push([x, -k * Math.log(1 + s)]);
  }
  return out;
}
function formOf(all: Line, foot: number): Form {
  // from the first point that rises to the last, so neither end runs out into a beak
  const from = Math.max(0, all.findIndex((q) => q[1] < -0.003) - 1), to = all.length - Math.max(0, [...all].reverse().findIndex((q) => q[1] < -0.003) - 1), top = all.slice(from, to), x0 = top[0][0], x1 = top[top.length - 1][0], w = x1 - x0;
  const body = new Path2D(), line = new Path2D(), tall = Math.max(...top.map((q) => -q[1]));
  trace(body, top); body.bezierCurveTo(x1, foot * 0.6, x1 - w * 0.06, foot, x1 - w * 0.2, foot); body.lineTo(x0 + w * 0.2, foot); body.bezierCurveTo(x0 + w * 0.06, foot, x0, foot * 0.6, x0, top[0][1]); body.closePath(); trace(line, top);
  return { body, top: line, tall };
}
const forms: Form[] = [];
const formAt = (id: number): Form => (forms[id] ??= formOf(heads(id * 7 + 3, 0.15), 0.035));
const RIM: Array<[number, number]> = [[0.03, 0], [0.32, 0.8], [0.64, 0.65], [0.97, 0]];

/** `clear` is the height of the title at the top, `line` what the hills stay below, `at` the colour of the air at a height. */
export interface Air { w: number; clear: number; line: number; live: number; drift: number; p: Palette; at: (y: number) => Rgb; big: number }

/** Paints the clouds of a moment, solid, on an empty layer. */
export function clouds(c: Ctx, { w, clear, line, live, drift, p, at, big }: Air): void {
  const slim = w < 640, edge = mixRgb(p[6], [255, 255, 255], 0.2);
  // far ones low, small and near the colour of the air; near ones high, large and rare. A small room has only the far ones.
  for (const [d, up, size, tone, pace, gap] of [[2, 0.84, 0.36, 0.5, 0.35, 0.56], [1, 0.6, 0.6, 0.74, 0.75, 0.95], [0, 0.3, 0.94, 0.92, 1.3, 1.5]] as const) {
    const there = d === 0 ? step(0.22, 0.6, big + (FULL - 0.5)) : d === 1 ? step(0, 0.25, big + (FULL - 0.5) * 0.6) : 1;
    if (there < 0.01) continue;
    const wide = Math.max(slim ? 90 : 120, (slim ? line * 0.7 : Math.min(w * 0.4, line * 1.02)) * size * (0.8 + 0.34 * big) * (0.8 + 0.4 * FULL)) * 1.12, every = Math.max(wide * 1.18, w * gap * (1.35 - 0.7 * FULL)), off = live * pace * 1.6 + drift * 0.5 * pace;
    for (let n = Math.floor((off - wide * 1.4) / every); n * every - off < w + wide * 0.4; n++) {
      const f = formAt(Math.floor(hash(n, 40 + d) * 6)), k = wide * (0.76 + 0.44 * hash(n, 50 + d)), x = n * every - off + hash(n, 60 + d) * every * 0.32, y = Math.max(clear * 0.96 + k * f.tall, line * (up + 0.13 * (hash(n, 70 + d) - 0.5))), flip = hash(n, 90 + d) > 0.5;
      const body = mixRgb(mixRgb(at(y), p[2], 0.42 * tone), p[6], 0.1 * tone), light = mixRgb(body, p[6], 0.2 + 0.1 * tone);
      c.save(); c.globalAlpha = there; c.translate(flip ? x + k : x, y); c.scale(flip ? -k : k, k);
      const g = c.createLinearGradient(0, -f.tall, 0, 0.03), e = c.createLinearGradient(0, 0, 1, 0);
      g.addColorStop(0, css(mixRgb(body, light, 0.75))); g.addColorStop(0.62, css(body, 0.96)); g.addColorStop(1, css(body, 0)); c.fillStyle = g; c.fill(f.body);
      for (const [u, m] of RIM) e.addColorStop(u, css(edge, m * (0.45 + 0.4 * tone)));
      c.strokeStyle = e; c.lineWidth = (0.75 + 0.45 * tone) / k; c.lineJoin = 'round'; c.stroke(f.top);
      c.restore();
    }
  }
}
