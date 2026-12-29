/**
 * Hills that echo: behind the hills of the music stand copies of them, each later, lower and fainter than the one in front,
 * as an echo is. How long the space echoes sets how many there are, its size how far apart they stand and how high they climb,
 * and where it shimmers far lights blink on the slopes. A dry room has none.
 */
import { css, mixRgb, type Palette, type Rgb } from './places';
import type { Room } from './players';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
/** `line` is where the hills of the music end and the sky begins, `sound` how high the music swells at a time (0 is flat, about 3 is full). */
export interface Echo { w: number; h: number; line: number; px: number; live: number; drift: number; speed: number; now: number; t: number; p: Palette; sound: (t: number) => number }

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The colour of the open sky at a height, 0 at the top and 1 at the horizon. */
export function airAt(p: Palette, u: number): Rgb { const mid = mixRgb(p[0], p[1], 0.52); return u < 0.55 ? mixRgb(p[0], mid, clamp(u / 0.55)) : mixRgb(mid, p[1], clamp((u - 0.55) / 0.45)); }

/** Small lights that come and go on a path. */
function glints(c: Ctx, g: { live: number; p: Palette }, shine: number, n: number, at: (i: number) => [number, number]): void {
  if (shine < 0.05) return;
  const white = mixRgb(g.p[6], [255, 255, 255], 0.5);
  for (let i = 0; i < Math.round(n * shine); i++) {
    const on = Math.max(0, Math.sin(g.live * (0.22 + 0.25 * hash(i, 71)) + i * 2.4)) ** 6;
    if (on < 0.03) continue;
    const [x, y] = at(i), r = 0.7 + 0.7 * hash(i, 75);
    c.fillStyle = css(white, 0.9 * on); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
}

export function echoes(c: Ctx, g: Echo, q: Room): void {
  const { w, h, line, p, px, sound } = g, many = q.long * 6, shown = Math.ceil(many + 0.001), gap = px * mix(2.1, 4.6, q.big), late = mix(3, 6.5, q.big), foot = line - px * 2.4, haze = mixRgb(p[1], p[6], 0.16);
  // the swell is read once for every second and a half and shared by all the rows, a quarter of the work
  const heard = new Map<number, number>(), raw = (i: number) => { let v = heard.get(i); if (v === undefined) heard.set(i, v = sound(Math.abs(i * 1.5))); /* before the evening began they mirror it */ return v; };
  const soft = (i: number) => (raw(i - 2) + 2 * raw(i - 1) + 3 * raw(i) + 2 * raw(i + 1) + raw(i + 2)) / 9;
  const settle = (T: number) => { const q = T / 1.5, i = Math.floor(q), f = q - i; return soft(i) * (1 - f) + soft(i + 1) * f; };
  for (let i = shown; i >= 1; i--) {
    const on = clamp(many - i + 1), z = (i - 1) / 5.5, up = foot - gap * (1 - 0.84 ** i) / 0.16 + (1 - on) * px * 3, tall = px * mix(1, 1.5, q.big) * 0.86 ** i * 2.9, pace = g.speed * mix(0.6, 0.34, z);
    const col = mixRgb(mixRgb(p[2], p[1], 0.25 + 0.62 * z), airAt(p, clamp((up - tall * 2) / line)), 0.2 + 0.62 * z);
    let top = h;
    c.beginPath(); c.moveTo(-10, h);
    for (let x = -10; x <= w + 10; x += 8) {
      const u = (g.drift * pace + x) / (px * 42) + i * 3.7, y = up - tall * (settle(g.t - i * late + (x - g.now) / pace) * 1.5 + 0.45 * Math.sin(u) + 0.22 * Math.sin(u * 2.1 + i));
      if (y < top) top = y; c.lineTo(x, y);
    }
    c.lineTo(w + 10, h); c.closePath();
    const f = c.createLinearGradient(0, top, 0, top + gap + tall * 2.4); // mist lies in the valley in front of each
    f.addColorStop(0, css(col, on)); f.addColorStop(1, css(mixRgb(col, haze, 0.62), on));
    c.fillStyle = f; c.fill();
  }
  // where the sound shimmers, far windows blink on the slopes
  if (shown) glints(c, g, q.shine, 18, (i) => { const k = 1 + Math.floor(hash(i, 81) * Math.min(4, shown)), pace = g.speed * mix(0.6, 0.34, (k - 1) / 5.5), W = w + 40; return [((((hash(i, 82) * W - g.drift * pace) % W) + W) % W) - 20, foot - gap * (1 - 0.84 ** k) / 0.16 + px * (0.5 + 1.6 * hash(i, 83))]; });
}
