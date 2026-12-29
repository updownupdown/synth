import { describe, expect, it } from 'vitest';
import { heads } from './clouds';

describe('the clouds', () => {
  it('are one outline that runs from left to right, thins out to both ends and stays low', () => {
    for (let id = 0; id < 6; id++) {
      const l = heads(id * 7 + 3, 0.15), up = l.map((q) => -q[1]), most = Math.max(...up);
      expect(l.every((q, i) => q.every(Number.isFinite) && (!i || q[0] > l[i - 1][0]))).toBe(true);
      expect(Math.max(up[0], up.at(-1)!)).toBeLessThan(most / 2);
      expect(most).toBeGreaterThan(0.08); expect(most).toBeLessThan(0.3);
    }
  });
});
