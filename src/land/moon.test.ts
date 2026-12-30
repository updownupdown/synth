import { describe, expect, it } from 'vitest';
import { WORLDS } from '../audio/worlds';
import { glide } from './moon';
import { INK, plateOf } from './notes';
import { mixRgb, paletteOf, type Rgb } from './places';

const light = (c: Rgb) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

describe('the moon', () => {
  it('glides from one distance to the next: softly off, never past it, and the same at any number of pictures a second', () => {
    const run = (dt: number, sec: number) => { let v = 0, speed = 0; const all = [0]; for (let t = 0; t < sec - 1e-9; t += dt) { [v, speed] = glide(v, speed, 3, dt); all.push(v); } return all; };
    const fine = run(1 / 60, 3), step = fine.slice(1).map((v, i) => v - fine[i]);
    expect(Math.min(...step)).toBeGreaterThan(0); expect(Math.max(...fine)).toBeLessThanOrEqual(3); expect(fine.at(-1)).toBeGreaterThan(2.99);
    expect(step[0]).toBeLessThan(Math.max(...step) / 4); expect(Math.max(...step)).toBeLessThan(0.1);
    expect(run(1 / 20, 0.5).at(-1)).toBeCloseTo(run(1 / 60, 0.5).at(-1)!, 6);
  });
  it('has notes with a black letter that reads at every step from pale to gold, and plates that stand out from every sky', () => {
    for (let k = 0; k <= 1; k += 0.1) expect(contrast(plateOf(k), INK)).toBeGreaterThan(10);
    const [r, , b] = plateOf(0);
    expect(b).toBeLessThanOrEqual(r); // pale, and not blue
    WORLDS.forEach((_, i) => {
      const p = paletteOf(WORLDS.map((__, k) => (k === i ? 1 : 0)));
      for (const k of [0, 0.25, 0.5]) for (const home of [0, 1]) expect(contrast(plateOf(home), mixRgb(p[0], p[1], k)), `${i} ${k} ${home}`).toBeGreaterThan(2.4);
    });
  });
});
