/**
 * A note as a small round plate, the same around the moon and in the chord panel: golden for a note of the home chord,
 * pale as paper for any other. The letter is always black and there is no border, so when a note changes its part only the plate fades.
 */
import { css, mixRgb, type Rgb } from './places';

export const GOLD: Rgb = [255, 209, 120], INK: Rgb = [24, 20, 31], PALE: Rgb = [244, 240, 232];
/** The colour of a plate. `home` is how much the note belongs to the home chord, 0..1. */
export const plateOf = (home: number): Rgb => mixRgb(PALE, GOLD, home);

/** `on` is how much of the mark is there, 0..1. */
export function noteMark(c: CanvasRenderingContext2D, x: number, y: number, r: number, letter: string, home: number, on = 1): void {
  const was = c.globalAlpha;
  c.globalAlpha = was * on; c.fillStyle = css(plateOf(home)); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${r * (letter.length > 1 ? 1.14 : 1.3)}px "Outfit Variable", system-ui, sans-serif`;
  c.fillStyle = css(INK); c.fillText(letter, x, y + r * 0.08);
  c.globalAlpha = was;
}
