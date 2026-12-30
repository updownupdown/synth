import { describe, expect, it } from 'vitest';
import { chainOf, placeAt, type Arc } from './core/arc';
import { Conductor, type Moment } from './core/conductor';
import { writeEvening } from './evening';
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
  it('keeps one clock: the same strokes in every bar, and harmonies that change on it', () => {
    for (const id of ['wear-seatbelt', 'first-sleep', 'dont-blow-it', 'puppet']) {
      const r = route(id), [beat, bar, snap] = arcOf(id)!.time!, c = new Conductor(7);
      const chords = writeEvening(r, (m) => m, 0);
      for (const q of chords.slice(0, -1)) expect(Math.abs((q.t / (beat * snap)) % 1 - 0.5), `${id} at ${q.t}`).toBeGreaterThan(0.49);
      const hits = new Map<string, Set<number>[]>(), names = new Map<number, string>();
      c.follow(chords, 0, 0);
      c.aim(r.moment(100), 0, 0);
      for (let t = 1; t <= 120; t++) for (const k of c.advance(t)) {
        if (k.k === 'layer') names.set(k.slot, k.layer.role === 'pulse' || k.layer.role === 'run' ? k.layer.id : '');
        if (k.k === 'notes') for (const n of k.notes) {
          const layer = names.get(n.slot);
          if (!layer) continue;
          const at = Math.round(n.t / beat), list = hits.get(layer) ?? [];
          (list[Math.floor(at / bar)] ??= new Set()).add(at % bar);
          hits.set(layer, list);
        }
      }
      expect(hits.size, id).toBeGreaterThan(0);
      for (const [layer, bars] of hits) for (let b = 1; b + 2 < bars.length; b++) if (bars[b] && bars[b + 1]) expect([...bars[b + 1]].sort((x, y) => x - y), `${id} ${layer} bar ${b}`).toEqual([...bars[b]].sort((x, y) => x - y));
    }
  });
  it('lets the deep bass be heard coming and going', () => {
    for (const id of ['wear-seatbelt', 'first-sleep', 'dont-blow-it']) {
      const r = route(id), level = (t: number) => r.moment(t).layers.find((l) => l.role === 'bass')?.level ?? -99;
      const top = Math.max(...Array.from({ length: 200 }, (_, k) => level(k * 2)));
      let last = level(1);
      for (let t = 3; t < 600; t += 2) { const now = level(t); if (last < -90 && now > -90) expect(now, `${id} comes at ${t}`).toBeLessThan(top - 4); if (now < -90 && last > -90) expect(last, `${id} goes at ${t}`).toBeLessThan(top - 4); last = now; }
    }
  });
  it('plays the bass round it has written, also after a long home', () => {
    const r = route('wear-seatbelt'), c = new Conductor(7), at: number[] = [], bass = new Set<number>();
    c.follow(writeEvening(r, (m) => m, 0), 0, 0);
    c.aim(r.moment(100), 0, 0);
    for (let t = 1; t <= 142; t++) for (const k of c.advance(t)) {
      if (k.k === 'layer') { if (k.layer.role === 'bass') bass.add(k.slot); else bass.delete(k.slot); }
      if (k.k === 'notes') for (const n of k.notes) if (bass.has(n.slot) && n.t >= 80) at.push(n.t);
    }
    // three steps every eight seconds
    expect(at.length).toBeGreaterThanOrEqual(20);
    expect(Math.max(...at.slice(1).map((t, k) => t - at[k]))).toBeLessThan(4.5);
  });
  it('opens the top of the held parts as the line climbs', () => {
    const r = route('wear-seatbelt'), tops = [8, 60, 140].map((t) => r.moment(t).layers.find((l) => l.id === 'violins-swell')!.hi);
    expect(tops[0]).toBeLessThan(tops[1]);
    expect(tops[1]).toBeLessThan(tops[2]);
  });
});
