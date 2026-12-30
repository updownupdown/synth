import { describe, expect, it } from 'vitest';
import { groundAt, lightAt } from './map';
import { paperOf } from './paper';
import { WORLD_SPOTS } from './places';

describe('the paper', () => {
  const n = 128, z = paperOf(2.625, n), mean = (q: number[]) => q.reduce((a, b) => a + b, 0) / q.length;
  it('is as light as it is dark, so it changes no colour', () => { expect(Math.abs(mean([...z]))).toBeLessThan(1e-3); });
  it('goes on over its own edges, so no seam shows', () => {
    const step = (x: number) => mean(Array.from({ length: n }, (_, y) => Math.abs(z[y * n + x] - z[y * n + ((x + 1) % n)]))), inside = Array.from({ length: n - 1 }, (_, x) => step(x));
    expect(step(n - 1)).toBeLessThan(Math.max(...inside) * 1.05);
  });
  it('is fine: a grain is gone a few points further', () => {
    const like = (d: number) => mean([...z].map((v, i) => v * z[(i - (i % n)) + ((i + d) % n)]));
    expect(like(1)).toBeGreaterThan(0.3); expect(Math.abs(like(12))).toBeLessThan(0.1);
  });
});

describe('the ground of the map', () => {
  it('has every world on a hilltop, in a light of its own', () => {
    for (const w of WORLD_SPOTS) { expect(groundAt(w.x, w.y)).toBeGreaterThan(0.9); for (const [dx, dy] of [[60, 0], [-60, 0], [0, 60], [0, -60]]) expect(groundAt(w.x + dx, w.y + dy)).toBeLessThan(groundAt(w.x, w.y)); }
    expect(new Set(WORLD_SPOTS.map((w) => lightAt(w.x, w.y).map((v) => Math.round(v / 12)).join())).size).toBe(WORLD_SPOTS.length);
  });
});
