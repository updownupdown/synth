/**
 * A note as a small round mark, the same around the moon and in the chord panel. A note of the home chord is a full golden
 * disc with a dark letter; every other note is only an outline with a light letter. So they differ in more than colour.
 */
import { css, type Rgb } from './places';

export const GOLD: Rgb = [255, 216, 143], INK: Rgb = [24, 20, 31];
const PALE: Rgb = [246, 240, 232];

/** `home` is how much it belongs to the home chord, `on` how much of the mark is there, both 0..1. */
export function noteMark(c: CanvasRenderingContext2D, x: number, y: number, r: number, letter: string, home: number, on = 1): void {
  const was = c.globalAlpha, full = (a: number, q = r) => { c.globalAlpha = was * on * a; c.beginPath(); c.arc(x, y, q, 0, Math.PI * 2); };
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${r * (letter.length > 1 ? 1.14 : 1.3)}px "Outfit Variable", system-ui, sans-serif`;
  if (home < 1) {
    full(1 - home); c.fillStyle = 'rgba(20,17,30,.72)'; c.fill();
    full(1 - home, r - 0.7); c.strokeStyle = css(PALE, 0.9); c.lineWidth = 1.4; c.stroke();
    c.fillStyle = css(PALE); c.fillText(letter, x, y + r * 0.08);
  }
  if (home > 0) { full(home); c.fillStyle = css(GOLD); c.fill(); c.fillStyle = css(INK); c.fillText(letter, x, y + r * 0.08); }
  c.globalAlpha = was;
}
