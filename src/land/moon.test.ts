import { describe, expect, it } from 'vitest';
import { WORLDS } from '../audio/worlds';
import { kindOf } from './moon';
import { makeSkin } from './moonskin';
import { GOLD, INK } from './notes';
import { mixRgb, paletteOf, type Rgb } from './places';

const light = (c: Rgb) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

describe('the moon', () => {
  it('tells the kind of a chord from its notes', () => {
    expect(kindOf('Cmaj7', [0, 4, 7, 11])).toBe('major');
    expect(kindOf('E♭m/B♭', [10, 3, 6])).toBe('minor');
    expect(kindOf('Gsus4', [7, 0, 2])).toBe('open');
    expect(kindOf('G7', [7, 11, 2, 5])).toBe('tense');
    expect(kindOf('Bdim', [11, 2, 5])).toBe('tense');
  });
  it('has ground without holes, dark and light', () => {
    const { tone, east, north } = makeSkin();
    for (const a of [tone, east, north]) expect(a.every(Number.isFinite)).toBe(true);
    expect(Math.min(...tone)).toBeLessThan(0.45); expect(Math.max(...tone)).toBeGreaterThan(0.85);
  });
  it('has home notes that differ from the others by more than colour, over every world', () => {
    WORLDS.forEach((_, i) => {
      const p = paletteOf(WORLDS.map((__, k) => (k === i ? 1 : 0)));
      for (const k of [0, 0.25, 0.5, 0.8]) { const sky = mixRgb(p[0], p[1], k), other = mixRgb(sky, INK, 0.72); expect(contrast(GOLD, other), `${i} ${k}`).toBeGreaterThan(6); expect(contrast([246, 240, 232], other), `${i} ${k}`).toBeGreaterThan(6); }
    });
  });
});
