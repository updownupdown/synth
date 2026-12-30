import { describe, expect, it } from 'vitest';
import { WORLDS } from '../audio/worlds';
import { REACH, settle, sow, type Thing } from './sow';

const only = (i: number) => () => WORLDS.map((_, k) => (k === i ? 1 : 0));
const groups = (l: Thing[]): Thing[][] => { const m = new Map<string, Thing[]>(); for (const q of l) { const k = q.key.slice(0, q.key.lastIndexOf('.')); m.set(k, [...(m.get(k) ?? []), q]); } return [...m.values()]; };

describe('what stands on the land', () => {
  it('stays where it is when the evening gets longer', () => {
    const short = sow('a', 41, 0, 600, only(2)), long = sow('a', 41, 0, 1500, only(2));
    const sure = short.filter((q) => q.t < 560);
    expect(long.slice(0, sure.length)).toEqual(sure);
  });
  it('stands in groups with open ground between them, in every world', () => {
    WORLDS.forEach((w, i) => {
      const l = sow('a', 7 + i, 0, 3600, only(i)), all = groups(l), a = all.filter((g) => g[0].hill === 0).sort((x, y) => x[0].t - y[0].t);
      expect(l.length / 60, w.id).toBeGreaterThan(20);
      expect(l.length / 60, w.id).toBeLessThan(48);
      expect(all.filter((g) => g.length > 2).length, w.id).toBeGreaterThan(all.length * 0.3);
      for (const g of all) for (const q of g) expect(Math.abs(q.dx)).toBeLessThan(REACH);
      const open = a.slice(1).map((g, k) => g[0].t - g[0].wide / 2 - (a[k][0].t + a[k][0].wide / 2));
      expect(Math.max(...open), w.id).toBeGreaterThan(25);
    });
  });
  it('never leaves a whole phone empty', () => {
    WORLDS.forEach((w, i) => {
      const at = sow('a', 23 + i, 0, 5400, only(i)).filter((q) => !['grass', 'stone', 'path', 'flowers', 'mushrooms'].includes(q.kind)).map((q) => q.t).sort((a, b) => a - b);
      expect(Math.max(...at.slice(1).map((t, k) => t - at[k])), w.id).toBeLessThan(26);
    });
  });
  it('settles as a whole group, on level ground', () => {
    const [g] = groups(sow('a', 3, 0, 900, only(4))).filter((q) => q.length > 3), pitch = (_: number, t: number) => 5 * Math.sin(t / 6), s = g.map((q) => settle(q, pitch));
    expect(new Set(s.map((q) => q.t)).size).toBe(1);
    const steep = (t: number) => Math.abs(pitch(0, t + 1) - pitch(0, t - 1));
    expect(steep(s[0].t)).toBeLessThanOrEqual(steep(g[0].t) + 0.2);
  });
});
