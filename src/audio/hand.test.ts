import { describe, expect, it } from 'vitest';
import { Hand, invent, sense, type Under } from './core/hand';
import { mulberry, type HandSpec } from './core/model';

const spec: HandSpec = { every: 2.4, slots: 8, fill: [[0.9, 0.9, 0.2], [0, 0.4, 0.2], [0.1, 0.5, 0.2], [0, 0.4, 0.2], [0.4, 0.8, 0.2], [0, 0.4, 0.2], [0.1, 0.5, 0.2], [0, 0.4, 0.2]], keep: 1, free: 1, tune: { lo: 66, hi: 78, share: 0.3, notes: [5, 7] } };
const chords: Under[] = [{ t: 0, dur: 9.7, bass: 2, notes: [5, 9], scale: [0, 2, 4, 5, 7, 9, 10] }, { t: 9.7, dur: 7, bass: 7, notes: [10, 2], scale: [0, 2, 4, 5, 7, 9, 10] }];
function play(h: HandSpec, seed: number, rounds: number): Array<{ t: number; midi: number; vel: number; dur: number; c: Under }> {
  const hand = new Hand(mulberry(seed)), out: Array<{ t: number; midi: number; vel: number; dur: number; c: Under }> = [];
  let at = 0;
  for (let k = 0; k < rounds; k++) {
    const c = { ...chords[k % 2], t: at }, sec = Hand.round(h, c);
    for (let t = at; t < at + c.dur - 0.01; t += sec) hand.write(h, { lo: 38, hi: 64 }, c, t, sec, t, (a, midi, vel, dur) => out.push({ t: a, midi, vel, dur, c }));
    at += c.dur;
  }
  return out;
}
describe('one player', () => {
  it('is repeatable and differs by seed', () => { expect(play(spec, 3, 6)).toEqual(play(spec, 3, 6)); expect(play(spec, 4, 6)).not.toEqual(play(spec, 3, 6)); });
  it('starts every chord with its bass and never plays a chord ahead of its time', () => {
    for (const n of play({ ...spec, tune: undefined }, 5, 10)) { expect(n.t).toBeGreaterThanOrEqual(n.c.t); expect(n.t).toBeLessThan(n.c.t + n.c.dur); expect([n.c.bass, ...n.c.notes]).toContain(n.midi % 12); }
    const at = (t: number, l: ReturnType<typeof play>) => l.filter((n) => Math.abs(n.t - t) < 0.03).map((n) => n.midi % 12);
    const l = play(spec, 5, 4);
    for (const n of l) expect(at(n.c.t, l)).toContain(n.c.bass);
  });
  it('comes back to the same figure when the chord comes back', () => {
    const l = play({ ...spec, tune: undefined }, 8, 5), of = (k: number) => l.filter((n) => Math.abs(n.c.t - k) < 0.01).map((n) => `${Math.round((n.t - k) / 0.1)}:${n.midi}`).slice(0, 8);
    const a = of(0), b = of(16.7);
    expect(b.filter((x) => a.includes(x)).length).toBeGreaterThan(a.length * 0.6);
  });
  it('lets the tune rest most of the time and keeps it in reach', () => {
    const l = play(spec, 2, 30), tune = l.filter((n) => n.vel > 0.58 && n.midi >= 63), end = l[l.length - 1].t;
    expect(tune.length).toBeGreaterThan(20);
    for (const n of tune) { expect(n.midi).toBeGreaterThanOrEqual(63); expect(n.midi).toBeLessThanOrEqual(81); }
    const busy = new Set(tune.map((n) => Math.floor(n.t))).size / end;
    expect(busy).toBeGreaterThan(0.12); expect(busy).toBeLessThan(0.6);
  });
  it('invents ideas that move mostly by step', () => {
    let step = 0, far = 0, all = 0;
    for (let s = 1; s < 200; s++) for (const m of invent(mulberry(s), 6).moves) { all++; if (Math.abs(m) <= 1) step++; if (Math.abs(m) >= 3) far++; }
    expect(step / all).toBeGreaterThan(0.6); expect(far / all).toBeLessThan(0.12);
    expect(sense({ gaps: [1, 1, 2, 1, 1, 4], moves: [1, 1, 0, -1, -1], lean: -1 })).toBeGreaterThan(sense({ gaps: [3, 1, 2, 3, 1, 4], moves: [4, 3, -4, 4, 4], lean: -1 }));
  });
});
