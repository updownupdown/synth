import { describe, expect, it } from 'vitest';
import { form, NAMES } from './cloudforms';

describe('the clouds', () => {
  it('are soft shapes with open sky all round them, so no edge of a picture shows', () => {
    for (const name of NAMES) {
      const { w, h, mass } = form(name), at = (x: number, y: number) => mass[(y * w + x) * 4 + 3];
      let edge = 0, most = 0;
      for (let x = 0; x < w; x++) edge = Math.max(edge, at(x, 0), at(x, h - 1));
      for (let y = 0; y < h; y++) edge = Math.max(edge, at(0, y), at(w - 1, y));
      for (let i = 3; i < mass.length; i += 4) if (mass[i] > most) most = mass[i];
      expect(edge, name).toBeLessThan(12);
      expect(most, name).toBeGreaterThan(110);
    }
  });
});
