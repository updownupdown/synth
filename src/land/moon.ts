/**
 * The moon, drawn like the hills: flat shapes in a few tones. Its shadow is the harmony's way from home: full on the home
 * chord, thinner the further the music goes. A few craters and a second tone along the edge of the shadow make it round.
 * It is so little to draw that every picture has a new one, and so it moves as smoothly as everything else.
 */
import { css, mixRgb, type Palette, type Rgb } from './places';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2, HALF = Math.PI / 2, WHITE: Rgb = [255, 255, 255], TILT = -0.35;
/** Where the craters are and how large, in radii of the moon. Those near its edge are seen from the side. */
const CRATERS = [[0.3, -0.36, 0.25], [0.5, 0.3, 0.17], [-0.12, 0.42, 0.29], [-0.42, -0.2, 0.18], [0.03, 0.01, 0.09], [0.73, -0.08, 0.1]].map(([x, y, z]) => ({ x, y, z, flat: z * Math.sqrt(1 - x * x - y * y), turn: Math.atan2(y, x) }));

/** The part in the light: the half on the right, and a half ellipse that reaches over to the left or falls short of it. */
function part(c: Ctx, r: number, lit: number): void {
  c.beginPath(); c.arc(0, 0, r, -HALF, HALF); c.ellipse(0, 0, r * Math.abs(2 * lit - 1), r, 0, HALF, -HALF, lit < 0.5);
}

/** `lit` is how much of it is in the light, 0..1, and `air` the colour of the sky behind it. */
export function drawMoon(c: Ctx, x: number, y: number, r: number, lit: number, p: Palette, air: Rgb): void {
  const day = mixRgb(p[6], WHITE, 0.25), fold = Math.min(0.07 + 0.12 * (1 - lit), 0.3 * lit);
  c.save(); c.translate(x, y); c.rotate(TILT);
  c.fillStyle = css(mixRgb(air, p[6], 0.14)); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.fillStyle = css(mixRgb(day, air, 0.26)); part(c, r, lit); c.fill();
  c.fillStyle = css(day); part(c, r, lit - fold); c.fill();
  if (r > 12) {
    part(c, r, lit); c.clip();
    c.fillStyle = css(mixRgb(p[1], p[0], 0.4), 0.14);
    c.beginPath();
    for (const q of CRATERS) { c.moveTo((q.x + q.flat * Math.cos(q.turn)) * r, (q.y + q.flat * Math.sin(q.turn)) * r); c.ellipse(q.x * r, q.y * r, q.flat * r, q.z * r, q.turn, 0, TAU); }
    c.fill();
  }
  c.restore();
}

/** One step of a move from `v` to `to`, `speed` being how fast it goes already: it starts and stops softly and never swings past. */
export function glide(v: number, speed: number, to: number, dt: number, pace = 4.5): [v: number, speed: number] {
  const d = v - to, k = (speed + pace * d) * dt, e = Math.exp(-pace * dt);
  return [to + (d + k) * e, (speed - pace * k) * e];
}
