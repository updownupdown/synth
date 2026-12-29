import { describe, expect, it } from 'vitest';
import { chainOf, placeAt, type Arc } from './core/arc';
import type { Moment } from './core/conductor';
import { arcOf, Route } from './route';
import { SONG_STUDIES } from './studies';

const songs = SONG_STUDIES.map((s) => s.song.id).filter((id) => arcOf(id));
const chain = (arc: Arc, seed = 5) => chainOf(arc, { seed, round: () => 0 });
const route = (id: string, seed = 5) => new Route([{ mix: { [id]: 1 }, minutes: 25, seed }]);

describe('the plan of a song', () => {
  it('never turns back inside a build, and only falls while letting go', () => {
    for (const id of songs) {
      const c = chain(arcOf(id)!);
      let last = placeAt(c, 0);
      for (let t = 1; t < 1400; t += 2) {
        const p = placeAt(c, t);
        if (p.phrase === last.phrase && p.phrase.to > p.phrase.from) expect(p.line).toBeGreaterThanOrEqual(last.line);
        if (p.phrase === last.phrase && p.phrase.to < p.phrase.from) expect(p.line).toBeLessThanOrEqual(last.line);
        last = p;
      }
    }
  });
  it('is the same for the same seed and another one for another', () => {
    const a = arcOf('paris')!;
    expect(chain(a, 3)).toEqual(chain(a, 3));
    expect(chain(a, 3)).not.toEqual(chain(a, 4));
  });
  it('keeps the deep bass within its budget, and lets songs go without it', () => {
    for (const id of songs) {
      const arc = arcOf(id)!;
      if (arc.floor !== undefined) continue;
      const { phrases } = chain(arc), low = phrases.filter((p) => p.low), all = phrases[phrases.length - 1].end;
      if (low.length > 1) expect(low.reduce((s, p) => s + (p.end - p.at) * (1 - p.late), 0) / all, id).toBeLessThan(arc.bass[0] + 0.2);
      if (arc.bass[0] < 0.03) expect(low, id).toEqual([]);
    }
  });
  it('lets go before the music moves on', () => {
    const { phrases } = chainOf(arcOf('wear-seatbelt')!, { seed: 1, round: () => 0, leave: 400 }), last = phrases[phrases.length - 1];
    expect(last.end).toBe(400);
    expect(last.to).toBeLessThan(0.35);
  });
  it('never moves a part that goes on sounding by a jump', () => {
    for (const id of songs) {
      const r = route(id), at = (t: number): Moment => r.moment(t);
      let a = at(1);
      for (let t = 3; t < 900; t += 2) {
        const b = at(t);
        for (const l of b.layers) { const o = a.layers.find((q) => q.id === l.id); if (o) expect(Math.abs(o.level - l.level), `${id} ${l.id} at ${t}`).toBeLessThan(12); }
        a = b;
      }
    }
  });
  it('has somebody playing at any time, and never two pianists with their hands full', () => {
    for (const id of songs) {
      const r = route(id);
      for (let t = 1; t < 900; t += 5) {
        const m = r.moment(t);
        expect(m.layers.length, `${id} at ${t}`).toBeGreaterThan(0);
        expect(m.layers.filter((l) => l.role === 'hand').length, `${id} at ${t}`).toBeLessThan(2);
      }
    }
  });
});
