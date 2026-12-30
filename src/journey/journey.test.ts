import { describe, expect, it } from 'vitest';
import { SONG_STUDIES } from '../audio/studies';
import { Route as EngineRoute } from '../audio/route';
import { biomeAt, blendAt, keyAt, MOVE_SPOTS, nameAt, placeAt, setOwn, SONG_SPOTS, WORLD_SPOTS, BOX } from '../land/places';
import { awayOf, homeOf, Score } from '../land/score';
import { arrival, farOf, firstRoute, legsOf, lengthOf, newStop, radiusOf, readRoute, ROUND, spotAt, stopAt, strayed, swapped, wander, wayPoint, WIDE, writeRoute, ENDLESS } from './route';
import { soundAt, soundOf, spotFor } from './sound';
import { SINGLE_KEYS } from '../audio/shape';
import { apartIn } from '../land/alike';
import before from '../land/layout-1.json';
import second from '../land/layout-2.json';
import { Cut, Land, Morph, type Part } from '../land/land';
import { angleOf, INNER, Orbit, OUTER } from '../land/orbit';
import { hillOf, playOf } from '../land/players';
import { describeChord } from '../audio/engine-view';
import { writeEvening as compose } from '../audio/evening';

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
  it('keeps every movement in the country of its world', () => { for (const m of MOVE_SPOTS) expect(placeAt(m.x + 0.1, m.y).world.id).toBe(m.world.id); });
  it('has neighbours that sound alike', () => {
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, far = SONG_SPOTS.map((a) => SONG_SPOTS.filter((b) => b !== a).map((b) => ({ d: Math.hypot(a.x - b.x, a.y - b.y), u: apartIn(a.study.song, b.study.song) })).sort((p, q) => p.d - q.d));
    const near = mean(far.flatMap((l) => l.slice(0, 3).map((q) => q.u))), all = mean(far.flatMap((l) => l.map((q) => q.u)));
    // when this fails after songs were tuned, lay the map out again: tools/map/layout.ts
    expect(near).toBeLessThan(all * 0.68);
    for (const l of far) for (const q of l) if (q.d < 60) expect(q.u).toBeLessThan(0.45);
  });
  it('names the key of a spot', () => {
    expect(keyAt(...([503, 411] as const)).label).toMatch(/^[A-G]/);
  });
});

describe('the evening', () => {
  const r = firstRoute(), legs = legsOf(r);
  it('never jumps: a second of music is a small step on the map', () => {
    for (const stray of [0, 40, 150]) {
      const far = { stops: r.stops.map((q) => ({ ...q, stray })) }, l = legsOf(far);
      let a = spotAt(far, l, 0);
      for (let t = 1; t < lengthOf(far); t++) { const b = spotAt(far, l, t); expect(Math.hypot(a.x - b.x, a.y - b.y), `at ${t}`).toBeLessThan(60); a = b; }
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
    const one = { stops: [newStop(100, 100, 2)] };
    expect(spotAt(one, legsOf(one), 119)).toMatchObject({ i: 0, to: -1 });
    expect(readRoute(JSON.parse(JSON.stringify(writeRoute(r))))!.stops.map((s) => [s.x, s.y, s.min])).toEqual(r.stops.map((s) => [s.x, s.y, s.min]));
    expect(readRoute({ stops: [{ x: 'a' }] })).toBeNull();
  });
});

describe('staying in one place', () => {
  it('has no end, and the music strays inside the ring and comes home again', () => {
    const q = { ...newStop(WORLD_SPOTS[2].x, WORLD_SPOTS[2].y), stray: 90 }, one = { stops: [q] }, l = legsOf(one);
    expect(lengthOf(one)).toBe(ENDLESS);
    expect(l.length).toBeGreaterThan(18);
    for (const p of l) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThanOrEqual(91);
    expect(l.filter((p) => p.x === q.x && p.y === q.y).length).toBeGreaterThan(l.length / 4);
    expect(new Set(l.map((p) => `${p.x},${p.y}`)).size).toBeGreaterThan(5);
    expect(strayed(q, 7)).toEqual(strayed(q, 7));
    expect(legsOf({ stops: [{ ...q, stray: 0 }] })).toHaveLength(1);
  });
});

describe('one home, and how far', () => {
  const homes = [...WORLD_SPOTS, ...SONG_SPOTS].map((w) => newStop(w.x, w.y));
  it('stays home at the left end, strolls close by, and travels from far enough on', () => {
    expect([radiusOf(0), radiusOf(0.03)]).toEqual([0, 0]);
    for (const v of [0.04, 0.2, 0.5, 1]) expect(farOf(radiusOf(v))).toBeCloseTo(v, 6);
    for (const h of homes) {
      const still = wander(h, 0, 5), near = wander(h, 0.3, 5);
      expect(legsOf(still)).toHaveLength(1);
      expect(near.stops).toHaveLength(1);
      for (const l of legsOf(near)) expect(Math.hypot(l.x - h.x, l.y - h.y)).toBeLessThanOrEqual(radiusOf(0.3) + 1);
    }
  });
  it('makes a round trip of different places inside the ring, the same each time', () => {
    for (const h of homes) for (const v of [farOf(WIDE + 1), 0.6, 0.8, 1]) {
      const r = wander(h, v, 7), key = r.stops.map((q) => q.at ?? 'home');
      expect(r.stops[0].id).toBe(h.id);
      expect(r.stops.length).toBeGreaterThan(radiusOf(v) > 350 ? ROUND - 1 : 3);
      expect(new Set(key).size).toBe(key.length);
      for (const q of r.stops) expect(Math.hypot(q.x - h.x, q.y - h.y)).toBeLessThanOrEqual(radiusOf(v) + 1);
      expect(r.stops.some((q) => Math.hypot(q.x - h.x, q.y - h.y) > Math.min(radiusOf(v), 420) / 2)).toBe(true);
      expect(wander(h, v, 7)).toEqual(r);
    }
  });
  it('trades one place for another and leaves the rest', () => {
    const h = homes[0], r = wander(h, 0.7, 3), q = swapped(r, 2, h, 0.7);
    expect(q.stops.filter((k, i) => k === r.stops[i])).toHaveLength(r.stops.length - 1);
    expect(r.stops.map((k) => k.at)).not.toContain(q.stops[2].at);
    expect(swapped(r, 0, h, 0.7)).toBe(r);
    expect(wayPoint(q.stops, 0, 0)).toEqual([h.x, h.y]);
  });
});

describe('worlds of one’s own', () => {
  it('do not find only themselves when a new map places them again', () => {
    const base = blendAt(WORLD_SPOTS[1].x, WORLD_SPOTS[1].y), want = soundOf(base.mix);
    // a spot of the same grid, by a song far from there
    const spots = Array.from({ length: 44 * 34 }, (_, i) => ({ x: BOX.x0 + 14 + (i % 44) * 18, y: BOX.y0 + 22 + Math.floor(i / 44) * 18 }));
    const lost = spots.find((p) => Math.hypot(p.x - WORLD_SPOTS[1].x, p.y - WORLD_SPOTS[1].y) > 250 && SONG_SPOTS.some((q) => { const d = Math.hypot(q.x - p.x, q.y - p.y); return d > 30 && d < 50; }) && [...SONG_SPOTS, ...MOVE_SPOTS].every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 22))!;
    setOwn([{ id: 'a', name: 'Mine', mix: base.mix, set: {}, ...lost }]);
    const [x, y] = spotFor(want, 'a');
    setOwn([]);
    expect(Math.hypot(x - WORLD_SPOTS[1].x, y - WORLD_SPOTS[1].y)).toBeLessThan(100);
  });
  it('sound as they were set, keep their name, and lie where the map sounds most alike', () => {
    const base = blendAt(WORLD_SPOTS[1].x, WORLD_SPOTS[1].y), set = { pianoMix: 0.8, malletMix: 0.7 }, want = { ...soundOf(base.mix), ...set }, [x, y] = spotFor(want);
    setOwn([{ id: 'a', name: 'Mine', mix: base.mix, set, x, y }]);
    expect(placeAt(x, y)).toMatchObject({ title: 'Mine', kind: 'own' });
    expect(blendAt(x, y)).toEqual({ mix: base.mix, with: set });
    expect(soundAt(x, y).pianoMix).toBe(0.8);
    expect(nameAt(x, y)).toBe('own:a');
    setOwn([{ id: 'a', name: 'Mine', mix: base.mix, set: { mode: 'phrygian' }, x, y }]);
    expect(keyAt(x, y).label).toMatch(/Phrygian$/);
    setOwn([]);
    const v = soundAt(x, y), far = SINGLE_KEYS.reduce((a, k) => a + (v[k] - want[k]) ** 2, 0), rnd = WORLD_SPOTS.map((w) => SINGLE_KEYS.reduce((a, k) => a + (soundAt(w.x, w.y)[k] - want[k]) ** 2, 0));
    expect(far).toBeLessThan(rnd.reduce((a, b) => a + b, 0) / rnd.length);
  });
  it('take over what older versions had changed at a stop, and a stop stays with its place when the map moves', () => {
    const [x, y] = before.songs['first-sleep'], [u, v] = before.worlds['dusty-salon'], made: string[] = [];
    const r = readRoute({ stops: [{ x, y, min: 9, set: {} }, { x: u, y: v, min: 9, set: { pianoMix: 0.2 } }], all: {} }, (name, at, set) => { made.push(`${name} ${JSON.stringify(set)}`); return at; })!;
    expect(r.stops[0].at).toBe('song:first-sleep');
    expect(placeAt(r.stops[1].x, r.stops[1].y).title).toBe('Dusty Salon');
    expect(made).toEqual(['My Dusty Salon {"pianoMix":0.2}']);
  });
  it('finds the same places after the second layout of the map, by name or by what lay around', () => {
    const [x, y] = second.songs.pei, [u, v] = second.songs['atrus-theme'], [a, b] = second.songs.gateroom, base = { min: 18, stray: 0, seed: 5 };
    const r = readRoute({ v: 2, stops: [{ ...base, x, y, at: 'song:pei' }, { ...base, x, y }, { ...base, x: (u + a) / 2, y: (v + b) / 2 }] })!;
    for (const i of [0, 1]) expect(r.stops[i].at).toBe('song:pei');
    expect(placeAt(r.stops[2].x, r.stops[2].y).world.name).toBe('Shadowed Vault');
    // what is stored now stays where it is
    const s = newStop(301, 333), again = readRoute(JSON.parse(JSON.stringify(writeRoute({ stops: [s] }))))!.stops[0];
    expect([again.x, again.y]).toEqual([301, 333]);
  });
});

describe('the hills', () => {
  it('gather the bass, the held middle, the struck and the high sounds', () => {
    expect(hillOf({ role: 'bass', lo: 30, hi: 45 })).toBe(0);
    expect(hillOf({ role: 'drone', lo: 28, hi: 38 })).toBe(0);
    expect(hillOf({ role: 'swell', lo: 50, hi: 70 })).toBe(1);
    expect(hillOf({ role: 'pulse', lo: 60, hi: 80 })).toBe(2);
    expect(hillOf({ role: 'drone', lo: 74, hi: 91 })).toBe(3);
  });
  it('are flat where nothing plays, name who does, and never break', () => {
    const l = land([4, 10]);
    for (let k = 0; k < 4; k++) for (let t = -30; t < 700; t += 0.1) expect(Math.abs(l.pitch(k, t + 0.1) - l.pitch(k, t)), `hill ${k} at ${t}`).toBeLessThan(1);
    const all = SONG_SPOTS.map((q) => { const r = new EngineRoute([{ mix: { [q.study.song.id]: 1 }, minutes: 5, seed: 5 }]); return new Land([{ group: 'a', seed: 5, at: 0, leave: 300, cross: 0 }], () => biomeAt(q.x, q.y), playOf(r.stops), written(r)); });
    for (const q of all) {
      const who = [0, 1, 2, 3].map((k) => q.players.who(k, 100));
      expect(who.filter(Boolean).length).toBeGreaterThan(0);
      who.forEach((w, k) => { if (!w) expect(Math.max(...[95, 100, 105].map((t) => q.pitch(k, t))) - Math.min(...[95, 100, 105].map((t) => q.pitch(k, t)))).toBeLessThan(4); }); // a part that is leaving still sinks a little
    }
  });
  it('rise and fall with what the instruments really play', () => {
    const at = (id: string) => { const r = new EngineRoute([{ mix: { [id]: 1 }, minutes: 5, seed: 7 }]), p = playOf(r.stops); return { r, l: new Land([{ group: 'a', seed: 7, at: 0, leave: 300, cross: 0 }], () => biomeAt(400, 300), p, written(r)) }; };
    // Pei opens with high strings almost alone, and the lower ones join after the first part
    const { l } = at('pei'), mean = (k: number, a: number, b: number) => { let s = 0; for (let t = a; t < b; t++) s += l.pitch(k, t); return s / (b - a); };
    expect(mean(1, 60, 95) - mean(1, 8, 32)).toBeGreaterThan(1.2);
    // without its instruments a hill lies level
    const silent = [0, 1, 2, 3].filter((k) => !l.players.who(k, 80));
    for (const k of silent) expect(Math.abs(l.pitch(k, 80) - l.pitch(k, 90))).toBeLessThan(0.01);
  });
  it('are spelled like their key and know how far from home they are', () => {
    expect(homeOf('E minor').names[6]).toBe('F♯');
    expect(homeOf('D minor').names[10]).toBe('B♭');
    expect(homeOf('B♭ minor').names[3]).toBe('E♭');
    expect([awayOf('i'), awayOf('v'), awayOf('♭VI'), awayOf('♭VII')]).toEqual([0, 1, 4, 2]);
  });
  const parts = (seeds: number[], len = 300): Part[] => seeds.map((seed, i) => ({ group: `s${seed}`, seed, at: i * (len + 20), leave: i * (len + 20) + len, cross: i ? 20 : 0 }));
  /** The engine's evening for these places. */
  const journey = (l: Part[]) => new EngineRoute(l.map((q) => ({ mix: blendAt(WORLD_SPOTS[q.seed % 8].x, WORLD_SPOTS[q.seed % 8].y).mix, minutes: (q.leave - q.at) / 60, cross: q.cross, seed: q.seed })));
  const written = (r: EngineRoute) => compose(r, (m) => m).map((c, i, a) => ({ id: c.tag, at: c.t, sec: c.dur, step: describeChord(c, i ? a[i - 1] : null) }));
  const writeEvening = (l: Part[]) => written(journey(l));
  const home = (t: number) => biomeAt(WORLD_SPOTS[t < 310 ? 3 : 1].x, WORLD_SPOTS[t < 310 ? 3 : 1].y);
  const land = (seeds: number[]) => { const l = parts(seeds), r = journey(l); return new Land(l, home, playOf(r.stops), written(r)); };
  it('are written out without a gap for the whole evening, the same every time', () => {
    const e = writeEvening(parts([3, 9, 12]));
    e.forEach((c, i) => { if (i) expect(c.at).toBeCloseTo(e[i - 1].at + e[i - 1].sec, 6); expect(c.sec).toBeGreaterThan(0.5); });
    expect(e[e.length - 1].at + e[e.length - 1].sec).toBeGreaterThan(940);
    expect(writeEvening(parts([3, 9, 12]))).toEqual(e);
  });
  it('stay as they are where nothing was changed', () => {
    const a = new Score(writeEvening(parts([3, 9, 12]))), b = new Score(writeEvening(parts([3, 9, 21]))), c = new Score(writeEvening(parts([9, 12])));
    const of = (s: Score, g: string) => s.chords.filter((q) => q.uid.startsWith(`${g}-`) && !q.uid.endsWith('-in')).map((q) => [q.uid, q.step.notes]);
    expect(of(b, '3')).toEqual(of(a, '3'));
    expect(of(b, '9')).toEqual(of(a, '9'));
    expect(of(c, '9').slice(0, 20)).toEqual(of(a, '9').slice(0, 20));
  });
  it('keep their hills when another place is taken out before them', () => {
    const a = land([3, 9, 12]), b = land([3, 12]);
    let off = 0, n = 0;
    for (const k of [0, 1, 2, 3]) for (let t = 40; t < 280; t += 7) { off += Math.abs(b.pitch(k, t + 320) - a.pitch(k, t + 640)); n++; }
    expect(off / n).toBeLessThan(0.9); // within a semitone: the harmonies are the same, only the voices come in from other notes
  });
  it('carry the same things at the same spots, few of them, and turn into another land smoothly', () => {
    const a = land([3, 9]), b = land([3, 17]);
    const near = a.between(100, 140);
    expect(near.length).toBeGreaterThan(5);
    expect(near.length).toBeLessThan(45);
    expect(b.between(100, 140)).toEqual(near);
    const m = new Morph(a, b, 0, 0.5);
    expect(m.seen(100, 140).every((q) => q.alpha === 1)).toBe(true);
    expect(m.seen(400, 440).some((q) => q.alpha === 0.5)).toBe(true);
    expect(m.pitch(0, 420)).toBeCloseTo((a.pitch(0, 420) + b.pitch(0, 420)) / 2, 6);
  });
  it('leave out the long middle of a far skip, and are whole at both ends', () => {
    const l = land([3, 9]);
    for (const [from, to] of [[50, 500], [500, 50]]) {
      const span = Math.sign(to - from) * 90, moved = to - span - from, cut = new Cut(l, moved, to - span / 2, to > from);
      expect(cut.pitch(1, to - span)).toBeCloseTo(l.pitch(1, from), 6);
      expect(cut.pitch(1, to)).toBeCloseTo(l.pitch(1, to), 6);
      expect(cut.biome(to)).toEqual(l.biome(to));
      const a = Math.min(to - span, to), b = Math.max(to - span, to);
      for (let t = a; t < b; t += 0.1) expect(Math.abs(cut.pitch(3, t + 0.1) - cut.pitch(3, t))).toBeLessThan(1.8);
      expect(cut.seen(a, b).length).toBeGreaterThan(5);
    }
  });
});

describe('the notes around the moon', () => {
  it('each have a direction, the home note on top and its nearest relatives beside it', () => {
    expect(homeOf('E♭ minor')).toMatchObject({ tonic: 3, home: [3, 6, 10] });
    expect(homeOf('G Mixolydian')).toMatchObject({ tonic: 7, home: [7, 11, 2] });
    const top = angleOf(0, 0);
    expect(top).toBeCloseTo(-Math.PI / 2, 6);
    expect([angleOf(7, 0) - top, angleOf(6, 0) - top]).toEqual([expect.closeTo(Math.PI / 6, 6), expect.closeTo(Math.PI, 6)]);
    expect(new Set(Array.from({ length: 12 }, (_, pc) => Math.round(angleOf(pc, 5) * 100))).size).toBe(12);
  });
  it('come close when they play and leave when the harmony changes', () => {
    const o = new Orbit(), chord = (notes: number[]) => ({ key: 'C major', ...homeOf('C major'), step: { notes } }) as never;
    o.step(chord([0, 4, 7]), 9);
    expect(o.stars[4]).toMatchObject({ far: INNER, home: 1, letter: 'E' });
    expect(o.stars[6]).toMatchObject({ far: OUTER, on: 0, home: 0 });
    expect(o.stars[4].on).toBeGreaterThan(0.99);
    for (let i = 0; i < 200; i++) o.step(chord([5, 9, 0]), 0.03);
    expect(o.stars[4].on).toBeLessThan(0.01);
    expect(o.stars[4].far).toBeCloseTo(OUTER, 1);
    expect(o.stars[9].far).toBeCloseTo(INNER, 1);
  });
});
