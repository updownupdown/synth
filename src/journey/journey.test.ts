import { describe, expect, it } from 'vitest';
import { SONG_STUDIES } from '../audio/studies';
import { WORLDS } from '../audio/worlds';
import { Route as EngineRoute } from '../audio/route';
import { biomeAt, blendAt, keyAt, keyChange, MOVE_SPOTS, placeAt, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { awayOf, keyHasSharps, lead, Score } from '../land/score';
import { arrival, firstRoute, legsOf, lengthOf, newStop, planRoute, readRoute, spotAt, starts, stopAt } from './route';
import type { PlannedChordStep } from '../audio/types';

describe('the map', () => {
  it('has a place of its own for every song, clear of the others', () => {
    expect(SONG_SPOTS).toHaveLength(SONG_STUDIES.length);
    for (const a of SONG_SPOTS) {
      expect(a.y).toBeLessThan(690);
      for (const b of SONG_SPOTS) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.study.title} and ${b.study.title}`).toBeGreaterThan(24);
    }
  });
  it('plays a song alone on its own spot, and a blend everywhere else', () => {
    for (const s of SONG_SPOTS) expect(blendAt(s.x, s.y).mix).toEqual({ [s.study.song.id]: 1 });
    for (let x = 0; x < 840; x += 40) for (let y = 40; y < 700; y += 40) {
      const m = Object.values(blendAt(x, y).mix);
      expect(m.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1);
      expect(m.length).toBeLessThanOrEqual(4);
    }
  });
  it('sounds like a world where the world is named', () => {
    for (const w of WORLD_SPOTS) {
      const want = Object.entries(w.world.recipes[0].blend).sort((a, b) => b[1] - a[1])[0][0], got = blendAt(w.x, w.y).mix;
      expect(got[want] ?? 0, `${w.world.name} ${JSON.stringify(got)}`).toBeGreaterThan(0.3);
      expect(placeAt(w.x, w.y).title).toBe(w.world.name);
    }
  });
  it('names a spot after the world whose name is closest', () => {
    for (let x = 40; x < 820; x += 30) for (let y = 60; y < 680; y += 30) {
      const near = WORLD_SPOTS.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
      expect(placeAt(x, y).world.id).toBe(near.world.id);
      expect(biomeAt(x, y).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    }
  });
  it('keeps every movement near its world', () => { for (const m of MOVE_SPOTS) expect(WORLDS.some((w) => w.id === m.world.id)).toBe(true); });
  it('says which notes change between keys', () => {
    const c = { tonic: 0, scale: [0, 2, 4, 5, 7, 9, 11], label: 'C major' }, f = { tonic: 5, scale: [5, 7, 9, 10, 0, 2, 4], label: 'F major' };
    expect(keyChange(c, f)).toBe('B to B♭');
    expect(keyChange(c, c)).toBe('same notes');
    expect(keyAt(...([503, 411] as const)).label).toMatch(/^[A-G]/);
  });
});

describe('the evening', () => {
  const r = firstRoute(), legs = legsOf(r, true);
  it('never jumps: a second of music is a small step on the map', () => {
    for (const drift of [true, false]) {
      const l = legsOf(r, drift);
      let a = spotAt(r, l, 0);
      for (let t = 1; t < lengthOf(r); t++) { const b = spotAt(r, l, t); expect(Math.hypot(a.x - b.x, a.y - b.y), `at ${t}`).toBeLessThan(18); a = b; }
    }
  });
  it('is at each stop when it says so', () => {
    r.stops.forEach((s, i) => { const p = spotAt(r, legs, arrival(r, i) + 0.5); expect(Math.hypot(p.x - s.x, p.y - s.y)).toBeLessThan(1); expect(stopAt(r, arrival(r, i) + 1)).toBe(i); });
  });
  it('gives the engine a route that keeps the same time', () => {
    const e = new EngineRoute(legs.map((l) => ({ mix: blendAt(l.x, l.y).mix, minutes: (l.leave - l.at) / 60, cross: l.cross })));
    legs.forEach((l, k) => { expect(l.leave).toBeGreaterThan(l.at); expect(e.timeOf(k), `leg ${k}`).toBeCloseTo(l.at, 3); });
    expect(legs[legs.length - 1].leave).toBeCloseTo(lengthOf(r), 6);
  });
  it('works with one short stop, and reads back what it stores', () => {
    const one = { stops: [newStop(100, 100, 2)], all: {} };
    expect(spotAt(one, legsOf(one, true), 119)).toMatchObject({ i: 0, to: -1 });
    expect(readRoute(JSON.parse(JSON.stringify(r)))!.stops.map((s) => [s.x, s.y, s.min])).toEqual(r.stops.map((s) => [s.x, s.y, s.min]));
    expect(readRoute({ stops: [{ x: 'a' }] })).toBeNull();
    for (const close of [true, false]) { const p = planRoute(close, null, {}); expect(p.stops).toHaveLength(5); expect(starts(p)[5]).toBeGreaterThan(50 * 60); }
  });
});

describe('the hills', () => {
  it('are notes of the chord, in order from low to high', () => {
    let prev: number[] | null = null;
    for (const notes of [[9, 0, 4], [5, 9, 0, 4], [0, 7], [7, 11, 2, 5, 9], [2]]) {
      const v: number[] = lead(prev, notes);
      expect(v).toHaveLength(4);
      v.forEach((m, i) => { expect(notes).toContain(m % 12); if (i) expect(m).toBeGreaterThan(v[i - 1]); });
      expect(v[0] % 12).toBe(notes[0]);
      if (notes.length === 4) expect(new Set(v.map((m) => m % 12)).size).toBe(4);
      prev = v;
    }
  });
  it('are spelled like their key and know how far from home they are', () => {
    expect(keyHasSharps('E minor')).toBe(true);
    expect(keyHasSharps('D minor')).toBe(false);
    expect(keyHasSharps('B♭ minor')).toBe(false);
    expect(keyHasSharps('A Dorian')).toBe(true);
    expect([awayOf('i'), awayOf('v'), awayOf('♭VI'), awayOf('♭VII')]).toEqual([0, 1, 4, 2]);
  });
  it('keep what has passed when the plan changes', () => {
    const s = new Score(), step = (uid: string, notes: number[], seconds: number) => ({ uid, notes, seconds, key: 'A minor', roman: 'i', symbol: uid, midi: [], bass: notes[0], elevation: 0, isModulation: false }) as PlannedChordStep;
    s.update([step('a', [9, 0, 4], 5), step('b', [5, 9, 0], 5), step('c', [0, 4, 7], 5)], 10);
    s.update([step('b', [5, 9, 0], 5), step('d', [7, 11, 2], 5)], 15);
    expect(s.chords.map((c) => [c.uid, c.at])).toEqual([['a', 10], ['b', 15], ['d', 20]]);
    expect(s.pitch(0, 12) % 12).toBe(9);
    for (let t = 8; t < 28; t += 0.1) for (let v = 0; v < 4; v++) expect(Math.abs(s.pitch(v, t + 0.1) - s.pitch(v, t))).toBeLessThan(1.6);
  });
});
