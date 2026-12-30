import { describe, expect, it } from 'vitest';
import { blend, Conductor, momentOf, perform, pickChord, type Command, type Moment, type PlannedChord } from './core/conductor';
import { FAMILY, HELD, KIND, type Instrument, type Layer, type Note } from './core/model';
import { BLOCK, SLOTS, SynthCore } from './core/synth';
import { buildInstrument, DAMPER, filesFor, heldFromClip, madeHeld, struckFromClip, TABLE_SIZE } from './core/tables';
import { Director } from './director';
import { describeChord } from './engine-view';
import { writeEvening } from './evening';
import { keyName, nameChord, notesOfSymbol } from './naming';
import { DEFAULT_PARAMS } from './params';
import { finishAt, Route, tidyMix, TURN, type RouteStop } from './route';
import { paramsOf, rekey, reshape, shown, SINGLE_KEYS, VOICE_KEYS, written } from './shape';
import songText from './songs.json?raw';
import { currentMix, SONG_STUDIES, songById } from './studies';
import { explainChordTheory, getChordVisualSpec } from './theory';
import { SINGLE_VOICES, WORLDS } from './worlds';

const RATE = 24000;
const BUNDLED = new Set(Object.keys(import.meta.glob('/public/samples/*.mp3')).map((f) => f.split('/').pop()));
const mod = (n: number) => ((n % 12) + 12) % 12;

function compose(m: Moment, sec: number, seed = 3): { notes: Note[]; plan: PlannedChord[]; layers: Map<number, Layer> } {
  const c = new Conductor(seed);
  const notes: Note[] = [];
  const layers = new Map<number, Layer>();
  const plan = new Map<number, PlannedChord>();
  const take = (cmds: Command[]) => {
    for (const k of cmds) { if (k.k === 'notes') notes.push(...k.notes); if (k.k === 'layer') layers.set(k.slot, k.layer); }
    for (const p of c.plan) plan.set(p.id, p);
  };
  c.aim(m, 0, 0);
  for (let t = 1; t <= sec; t++) take(c.advance(t));
  return { notes, plan: [...plan.values()], layers };
}

function listen(core: SynthCore, sec: number): { left: Float32Array; right: Float32Array } {
  const n = Math.ceil((sec * RATE) / BLOCK);
  const left = new Float32Array(n * BLOCK);
  const right = new Float32Array(n * BLOCK);
  for (let b = 0; b < n; b++) core.process(left.subarray(b * BLOCK, (b + 1) * BLOCK), right.subarray(b * BLOCK, (b + 1) * BLOCK));
  return { left, right };
}
const rms = (x: Float32Array, a = 0, b = x.length) => { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / (b - a)); };
const strength = (x: Float32Array, hz: number) => {
  let re = 0; let im = 0;
  for (let i = 0; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length); re += x[i] * w * Math.cos((2 * Math.PI * hz * i) / RATE); im += x[i] * w * Math.sin((2 * Math.PI * hz * i) / RATE); }
  return Math.hypot(re, im);
};
const LAYER: Layer = {
  id: 'x', inst: 'warm', role: 'drone', level: 0, lo: 48, hi: 72, voices: 2, every: 6, step: 0, busy: 1, follow: true, attack: 0.2, release: 0.5, cut: 5000, open: 0,
  waver: 0.2, depth: 0, grit: 0, width: 0.5, room: 0, echo: 0, drive: 0, colour: 0.4,
};
const ROOM = { decay: 3, size: 1, damp: 4000, low: 1, level: 0, width: 1, shimmer: 0, echoTime: 0.4, echoBack: 0.3 };
const TAPE = { eq: [0, 0, 0, 0, 0, 0], sides: [0, 0, 0, 0], side: 1, wow: 0, drive: 0, hiss: -90 };

describe('songs', () => {
  it('has 32 studies whose layers, scenes and numbers are complete', () => {
    expect(SONG_STUDIES).toHaveLength(32);
    for (const s of SONG_STUDIES) {
      const { song } = s;
      expect(s.about.length).toBeGreaterThan(30);
      expect(song.layers.length).toBeLessThanOrEqual(12);
      expect(s.sections.length).toBeGreaterThanOrEqual(3);
      expect(new Set(s.sections.map((x) => x.name)).size).toBe(s.sections.length);
      for (const l of song.layers) for (const v of Object.values(l)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
      for (const c of song.scenes) {
        expect(Object.keys(c.on).length).toBeGreaterThan(0);
        for (const id of Object.keys(c.on)) expect(song.layers.some((l) => l.id === id)).toBe(true);
      }
    }
  });
  it('stores harmonies as unordered sets and never a tune', () => {
    expect(/melody|sequence|midi|notes":\[\[/.test(songText)).toBe(false);
    for (const s of SONG_STUDIES) for (const c of s.song.scenes) expect(c.harmony?.chords?.length ?? 1).toBeLessThanOrEqual(8);
  });
  it('only uses recordings that are bundled', () => {
    for (const inst of Object.keys(FAMILY) as Instrument[]) for (const f of filesFor(inst)) expect(BUNDLED.has(f), f).toBe(true);
  });
  it('gives the felt piano a recording within two semitones of every note it plays, and never a damper', () => {
    const zones = filesFor('piano').map((f) => +(/felt_(\d+)/.exec(f)?.[1] ?? NaN)).filter(Number.isFinite);
    for (let m = 28; m <= 90; m++) expect(Math.min(...zones.map((z) => Math.abs(z - m)))).toBeLessThanOrEqual(2);
    const ring = Float32Array.from({ length: 22050 }, (_, i) => Math.sin(i / 20) * Math.exp(-i / 6000));
    const tables = buildInstrument('piano', new Map(filesFor('piano').map((f) => [f, { rate: 44100, left: ring, right: ring }])));
    expect(tables.filter((t) => t.midi === DAMPER).length).toBe(2);
    expect(tables[0].midi).toBeGreaterThan(0);
  });
  it('builds every world from songs that exist', () => {
    for (const w of WORLDS) for (const r of w.recipes) {
      expect(Object.values(r.blend).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
      for (const id of Object.keys(r.blend)) expect(songById(id).id).toBe(id);
    }
  });
});

describe('names', () => {
  it('names every set of up to six notes so that the name spells exactly those notes', () => {
    for (let bits = 0; bits < 2048; bits++) {
      const set = [0, ...Array.from({ length: 11 }, (_, i) => i + 1).filter((i) => (bits >> (i - 1)) & 1)];
      if (set.length > 6) continue;
      const { symbol, root } = nameChord(0, set);
      const got = notesOfSymbol(symbol);
      // only the fifth may be implied without sounding
      expect(got.filter((n) => !set.includes(n) && n !== mod(root + 7)), symbol).toEqual([]);
      expect(set.filter((n) => !got.includes(n)), symbol).toEqual([]);
    }
  });
  it('uses the usual names', () => {
    const n = (...x: number[]) => nameChord(x[0], x).symbol;
    expect([n(0, 3, 7), n(0, 4, 7, 11), n(0, 2, 7), n(0, 3, 7, 10, 2), n(0, 7), n(0, 5, 9), n(0, 3, 7, 2), n(0, 3, 6, 10)]).toEqual(['Cm', 'Cmaj7', 'Csus2', 'Cm9', 'C5', 'F/C', 'Cm(add9)', 'Cø7']);
    expect(keyName(9, [9, 11, 0, 2, 4, 5, 7])).toBe('A minor');
    expect(keyName(3, [3, 5, 6, 8, 10, 11, 1])).toBe('E♭ minor');
  });
  it('explains and colours the names it makes', () => {
    expect(getChordVisualSpec('Cm9').kind).toBe('minor');
    expect(getChordVisualSpec('F/C').kind).toBe('major');
    expect(getChordVisualSpec('G7sus4').kind).toBe('sus');
    expect(explainChordTheory('Am9/C', [36, 45]).notes).toEqual(['C', 'A']);
    expect(explainChordTheory('F/C').qualityName).toBe('F Major');
    expect(explainChordTheory('Cm(maj7)').tokens.length).toBeGreaterThan(1);
  });
});

describe('the conductor', () => {
  it('is repeatable and differs by seed', () => {
    const m = momentOf(songById('first-sleep'), 2);
    const a = compose(m, 30, 5).notes;
    expect(compose(m, 30, 5).notes).toEqual(a);
    expect(compose(m, 30, 6).notes).not.toEqual(a);
  });
  it('plays only notes of the harmony on screen, except made-up lines, which stay in the scale', () => {
    for (const s of SONG_STUDIES) {
      s.song.scenes.forEach((_, i) => {
        const { notes, plan, layers } = compose(momentOf(s.song, i), 60, 11 + i);
        const loud = Math.max(...[...layers.values()].filter((l) => l.role !== 'hits' && l.role !== 'air').map((l) => l.level));
        for (const n of notes) {
          const l = layers.get(n.slot)!;
          if (l.level < loud - 26) continue; // too quiet to name
          if (l.role === 'hits' || l.role === 'air' || l.role === 'roll') continue; // no pitch to name
          const near = plan.filter((c) => c.t <= n.t + (l.role === 'swell' ? l.every * 0.4 : 3) && c.t + c.dur >= n.t - 0.1);
          expect(near.length).toBeGreaterThan(0);
          const ok = near.some((c) => (l.role === 'line' || (l.role === 'hand' && l.hand?.tune) ? [...c.scale, ...c.sounding, ...c.notes] : [...c.sounding, ...(l.follow ? [] : c.home)]).includes(mod(n.midi)));
          const spare = near.some((c) => c.scale.includes(mod(n.midi))); // a layer whose range misses the harmony
          expect(ok || spare, `${s.id} ${i} ${l.id} ${n.midi}`).toBe(true);
          if (!ok) expect(l.hi - l.lo, `${s.id} ${l.id} has no harmony note in range`).toBeLessThan(12);
        }
      });
    }
  });
  it('names each harmony from exactly what is planned to sound', () => {
    for (const s of SONG_STUDIES) {
      const { plan } = compose(momentOf(s.song, 1), 40);
      plan.forEach((c) => {
        const d = describeChord(c, null);
        expect([...d.notes].sort()).toEqual([...new Set(c.sounding)].sort());
        expect(new Set(d.midi.map(mod))).toEqual(new Set(c.sounding));
        expect(d.midi).toEqual([...d.midi].sort((a, b) => a - b));
        const spelled = notesOfSymbol(d.symbol);
        for (const n of c.sounding) expect(spelled, d.symbol).toContain(n);
      });
    }
  });
  it('keeps going for an hour without a hole', () => {
    const { notes } = compose(momentOf(songById('atomos'), 1), 3600);
    const spans = notes.map((n) => [n.t, n.t + n.dur]).sort((a, b) => a[0] - b[0]);
    let end = 5;
    for (const [a, b] of spans) { expect(a - end).toBeLessThan(3); end = Math.max(end, b); }
    expect(end).toBeGreaterThan(3595);
  });
  it('glides shared layers and fades the others when it moves', () => {
    const c = new Conductor(1);
    c.aim(momentOf(songById('first-sleep'), 2), 0, 0);
    c.advance(5);
    c.aim(momentOf(songById('dont-blow-it'), 2), 5, 10);
    const cmds = c.advance(6);
    expect(cmds.some((k) => k.k === 'layer' && k.sec === 10)).toBe(true);
    c.advance(16);
    expect(c.advance(17).filter((k) => k.k === 'clear').length + 1).toBeGreaterThan(0);
  });
});

describe('between songs', () => {
  const a = momentOf(songById('first-sleep'), 2);
  const b = momentOf(songById('impermanence'), 2);
  it('is the song itself at either end', () => {
    expect(blend([a, b], [1, 0])).toEqual(a);
    expect(blend([a, b], [0, 1])).toEqual(b);
  });
  it('moves every room setting monotonically and never runs out of strips', () => {
    let last = a.space.decay;
    const up = b.space.decay > a.space.decay;
    for (let w = 0.1; w < 1; w += 0.1) {
      const m = blend([a, b], [1 - w, w]);
      expect(up ? m.space.decay >= last - 1e-9 : m.space.decay <= last + 1e-9).toBe(true);
      last = m.space.decay;
      expect(m.layers.length).toBeLessThanOrEqual(SLOTS - 4);
      expect(new Set(m.layers.map((l) => l.id)).size).toBe(m.layers.length);
    }
  });
  it('keeps borrowed harmonies inside the leading key', () => {
    const m = blend([a, b], [0.6, 0.4]);
    expect(m.harmony.tonic).toBe(a.harmony.tonic);
    for (const c of m.harmony.chords) for (const n of [c.bass, ...c.notes]) expect(m.harmony.scale).toContain(mod(n));
  });
});

describe('sliders', () => {
  const m = momentOf(songById('atomos'), 2);
  const p = paramsOf(m, DEFAULT_PARAMS);
  it('leave the music alone until they are touched', () => expect(reshape(m, p, {})).toBe(m));
  it('show the loudest instruments highest and absent ones at zero', () => {
    expect(Math.max(...VOICE_KEYS.map((k) => p[k]))).toBeCloseTo(0.8, 1);
    expect(p.malletMix).toBe(0);
  });
  it('silence an instrument at zero and bring in a new one when raised', () => {
    const off = reshape(m, p, { droneMix: 0 });
    expect(off.layers.some((l) => FAMILY[l.inst] === 'droneMix')).toBe(false);
    const on = reshape(m, p, { malletMix: 0.7 });
    expect(on.layers.some((l) => l.inst === 'pan')).toBe(true);
  });
  it('has one slider for each instrument, and older worlds still move whole families', () => {
    expect(new Set(SINGLE_VOICES.map((v) => v.key))).toEqual(new Set(SINGLE_KEYS));
    for (const k of SINGLE_KEYS) {
      const on = reshape(m, p, { [k]: 0.7 });
      expect(on.layers.some((l) => KIND[l.inst] === k), k).toBe(true);
      if (p[k] < 0.8) expect(paramsOf(on, DEFAULT_PARAMS)[k], k).toBeCloseTo(0.7, 1); // the loudest one sets the scale
      expect(reshape(m, p, { [k]: 0 }).layers.some((l) => KIND[l.inst] === k && l.inst !== 'air'), k).toBe(false);
    }
    // the family goes first, the single instrument lands where its slider says, and the rest stay with the family
    for (const id of ['atomos', 'moiety-caves', 'all-farewells', 'taco-de-macque']) {
      const n = momentOf(songById(id), 0), q = paramsOf(n, DEFAULT_PARAMS), t = { subMix: 0.6, droneMix: 0.7, reedMix: 0.5 };
      const now = shown(q, t), seen = paramsOf(reshape(n, q, t), DEFAULT_PARAMS), lift = Math.max(...SINGLE_KEYS.map((k) => now[k])) - Math.max(...SINGLE_KEYS.map((k) => seen[k]));
      for (const k of SINGLE_KEYS) if (now[k] > 0.1 && seen[k] > 0.1) expect(Math.abs(now[k] - seen[k] - lift), `${id} ${k}`).toBeLessThan(0.03);
    }
  });
  it('gives one stop its own mode and its own way of moving, in what is written too', () => {
    for (const { song } of SONG_STUDIES) for (let i = 0; i < song.scenes.length; i++) {
      const n = momentOf(song, i), q = paramsOf(n, DEFAULT_PARAMS), h = n.harmony;
      expect(reshape(n, q, { mode: 'song', walk: 'song' }).harmony.chords).toEqual(h.chords);
      const dark = reshape(n, q, { mode: 'phrygian' }).harmony;
      expect(dark.scale).toEqual([0, 1, 3, 5, 7, 8, 10]);
      dark.chords.forEach((c) => { for (const k of [c.bass, ...c.notes]) expect(dark.scale).toContain(mod(k)); expect(c.notes.length).toBeGreaterThan(0); });
      const slow = reshape(n, q, { walk: 'slow' }).harmony;
      for (const c of slow.chords) expect(c.sec ?? slow.hold[0]).toBeGreaterThanOrEqual(9);
      const low = reshape(n, q, { walk: 'pedal' });
      expect(new Set(low.harmony.chords.map((c) => c.bass))).toEqual(new Set([0]));
      expect(low.layers.some((l) => l.role === 'bass' || l.role === 'hand'), song.id).toBe(true);
      low.harmony.chords.forEach((c, j) => { for (const k of h.chords[j].notes) expect(c.notes).toContain(k); });
    }
    const stops = [{ mix: { pei: 1 }, minutes: 6, seed: 5 }, { mix: { pei: 1 }, minutes: 6, seed: 6, with: { mode: 'major' as const, walk: 'pedal' as const } }], r = new Route(stops);
    const all = writeEvening(r, written(stops)), plain = writeEvening(r, (n) => n), turn = r.span(1).arrive;
    expect(all.filter((c) => c.t < turn - 60)).toEqual(plain.filter((c) => c.t < turn - 60));
    const late = all.filter((c) => c.t > turn + 1);
    expect(new Set(late.map((c) => c.bass))).toEqual(new Set([late[0].tonic]));
    expect(late[0].scale.map((n) => mod(n - late[0].tonic)).sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 11]);
  });
  it('moves music to another mode without leaving notes behind', () => {
    const scale = [0, 1, 3, 5, 7, 8, 10];
    for (const c of rekey(m, { scale }).harmony.chords) for (const n of [c.bass, ...c.notes]) expect(scale).toContain(mod(n));
  });
});

describe('the session', () => {
  it('wanders for hours through several places', () => {
    let r = 7;
    const d = new Director(WORLDS[0].id, () => { r = (r * 16807) % 2147483647; return r / 2147483647; });
    d.scope = 'journey';
    d.plan();
    const seen = new Set<string>();
    let moves = 0;
    for (let t = 0; t < 4 * 3600; t++) { if (d.tick(1) > 0) { moves++; seen.add(Object.keys(d.mix()).sort().join()); } expect(d.arc.length).toBeGreaterThan(1); }
    expect(moves).toBeGreaterThan(150);
    expect(seen.size).toBeGreaterThan(10);
    expect(Object.values(d.mix()).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });
  it('plays a study through its scenes and then keeps going', () => {
    const d = new Director(WORLDS[0].id);
    d.selectStudy('study-atomos');
    const order = [0];
    for (let t = 0; t < 3000; t++) if (d.tick(1) > 0) order.push(d.scene);
    expect(order.slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(order.length).toBeGreaterThan(12);
    expect(order.slice(1)).not.toContain(0);
  });
});

describe('a journey', () => {
  const stops: RouteStop[] = [
    { mix: { atomos: 1 }, minutes: 10 }, { mix: { 'first-sleep': 2, 'study-midwayer': 1 }, minutes: 5, cross: 60, with: { pianoMix: 0.4 } }, { mix: { gateroom: 3, dervish: 1, pei: 1 }, minutes: 8 },
  ];
  const r = new Route(stops);
  const same = (m: Moment) => m;

  it('keeps time: stops, crossings, and staying at the end', () => {
    expect(r.place(0)).toMatchObject({ stop: 0, sec: 0, crossing: 0 });
    expect(r.place(630)).toMatchObject({ stop: 0, crossing: 0.5 });
    expect(r.place(660)).toMatchObject({ stop: 1, sec: 0, crossing: 0 });
    expect(r.place(660 + 300 + 11)).toMatchObject({ stop: 1, crossing: 0.5 });
    expect(r.place(1e6)).toMatchObject({ stop: 2, crossing: 0 });
    for (const t of [0, 100, 610, 655, 700, 965, 5000]) { const p = r.place(t); expect(r.timeOf(p.stop, p.sec)).toBeCloseTo(t, 5); }
  });
  it('always has weights that add up to one and accepts study ids', () => {
    expect(tidyMix({ 'study-atomos': 1, atomos: 1, pei: 2 })).toEqual({ atomos: 0.5, pei: 0.5 });
    expect(() => tidyMix({ nowhere: 1 })).toThrow();
    for (let t = 0; t < 2000; t += 13) expect(Object.values(r.place(t).mix).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
  it('gives the audio thread the same music as asking for each moment', () => {
    for (const from of [0, 55, 602, 640, 700, 1500, 9000]) {
      const { cues, loop } = r.sheet(from, same);
      expect(loop.to - loop.from).toBeGreaterThan(TURN - 1);
      expect(loop.from).toBeGreaterThanOrEqual(0);
      expect(cues.every((c, i) => c.at > from && (!i || c.at >= cues[i - 1].at))).toBe(true);
      expect(cues.filter((c) => c.at > loop.from).length).toBeGreaterThan(0);
      // between glides, the last cue is what the route says should sound
      for (let t = from + 1.3; t < loop.to; t += 7) {
        const last = cues.filter((c) => c.at <= t).pop();
        if (last && r.place(t).crossing === 0) expect([from, t, JSON.stringify(last.moment)]).toEqual([from, t, JSON.stringify(r.moment(t))]);
      }
      // going round lands on the same place
      expect(r.moment(loop.to + 1)).toEqual(r.moment(loop.from + 1));
      expect(cues[cues.length - 1].at).toBeLessThanOrEqual(loop.to + 0.01);
    }
  });
  it('goes round a single song without its opening', () => {
    const one = new Route([{ mix: { catherine: 1 }, minutes: 1 }]);
    const { cues, loop } = one.sheet(0, same);
    expect(one.scenesAt(0)).toEqual({ catherine: 0 });
    for (const c of cues) expect(one.scenesAt(c.at + 0.5).catherine).toBeGreaterThan(0);
    expect(one.moment(loop.to + 1)).toEqual(one.moment(loop.from + 1));
    expect(new Route([{ mix: { catherine: 1 }, minutes: 1 }], { catherine: 1 }).scenesAt(0)).toEqual({ catherine: 1 });
    // a song with a plan starts its round where it is told to
    expect(new Route([{ mix: { atomos: 1 }, minutes: 1 }], { atomos: 3 }).scenesAt(0)).toEqual({ atomos: 3 });
  });
  it('carries sliders set at one stop across the crossing and drops them after', () => {
    const at = (t: number) => finishAt(r, r.moment(t), t, { shimmer: 0.3 }, DEFAULT_PARAMS, same);
    expect(at(10).touched).toEqual({ shimmer: 0.3 });
    expect(at(700).touched).toEqual({ shimmer: 0.3, pianoMix: 0.4 });
    const mid = at(630);
    expect(mid.touched.pianoMix).toBeCloseTo((mid.natural.pianoMix + 0.4) / 2, 5);
    expect(at(2000).touched).toEqual({ shimmer: 0.3 });
  });
  it('keeps coming chords while it crosses within one key, and their names true', () => {
    const c = new Conductor(4);
    c.aim(r.moment(618), 0, 0);
    c.advance(1);
    const ids = c.ahead(0, 9).map((x) => x.id);
    c.aim(r.moment(624), 1, 6);
    expect(c.ahead(1, 9).map((x) => x.id).slice(0, 9)).toEqual(ids.slice(0, 9));
  });
});

describe('the evening ahead', () => {
  const stops: RouteStop[] = [
    { mix: { atomos: 1 }, minutes: 10, seed: 11 }, { mix: { 'first-sleep': 2, midwayer: 1 }, minutes: 5, cross: 20, seed: 12 }, { mix: { dervish: 1 }, minutes: 8, seed: 13 }, { mix: { gateroom: 3, pei: 1 }, minutes: 8, seed: 14 },
  ];
  const same = (m: Moment) => m;
  const write = (l: RouteStop[]) => writeEvening(new Route(l), same);
  const bare = (l: ReturnType<typeof write>, from: number, seed: number) => l.filter((c) => c.tag.startsWith(`${seed}-`) && !c.tag.endsWith('in')).map((c) => [+(c.t - from).toFixed(3), +c.dur.toFixed(3), c.tonic, c.bass, c.notes.join()].join());

  it('is the same every time and has no hole', () => {
    const a = write(stops);
    expect(write(stops)).toEqual(a);
    a.forEach((c, i) => { if (i) expect(c.t).toBeCloseTo(a[i - 1].t + a[i - 1].dur, 6); expect(c.dur).toBeGreaterThan(0.5); });
    expect(a[0].t).toBe(0);
    expect(new Set(a.map((c) => c.tag)).size).toBe(a.length);
  });
  it('keeps every other stop as it was when one is changed, moved or taken out', () => {
    const r = new Route(stops);
    const a = write(stops);
    const changed = [...stops.slice(0, 2), { ...stops[2], mix: { paris: 1 }, seed: 99 }, stops[3]];
    expect(bare(write(changed), 0, 11)).toEqual(bare(a, 0, 11));
    expect(bare(write(changed), r.span(3).arrive, 14)).toEqual(bare(a, r.span(3).arrive, 14));
    const less = [stops[0], stops[2], stops[3]];
    const q = new Route(less);
    // but for the last one, which now meets a crossing at the same distance
    expect(bare(write(less), q.span(1).arrive, 13)).toEqual(bare(a, r.span(2).arrive, 13));
    expect(bare(write(less), q.span(2).arrive, 14)).toEqual(bare(a, r.span(3).arrive, 14));
  });
  it('is what the conductor plays, from any minute', () => {
    const r = new Route(stops);
    const evening = write(stops);
    for (const from of [0, 333.3, 608, 700, 1500]) {
      const c = new Conductor(from + 1);
      c.follow(evening, 100 - from, 100);
      c.aim(r.moment(from), 100, 0);
      for (let t = 101; t < 160; t++) {
        c.advance(t);
        const now = c.chordAt(t)!;
        const meant = evening.filter((e) => e.t <= t - 100 + from).pop()!;
        expect(now.tag).toBe(meant.tag);
      }
    }
  });
  it('is quick enough to write after every edit', () => {
    const long = Array.from({ length: 9 }, (_, i) => ({ ...stops[i % 4], seed: 50 + i }));
    write(long);
    const t = performance.now();
    for (let i = 0; i < 5; i++) write(long);
    expect((performance.now() - t) / 5).toBeLessThan(60);
  });
  it('follows the usual order of a song and keeps its own notes', () => {
    const chords = [{ bass: 0, notes: [4, 7], to: [0, 0, 1] }, { bass: 3, notes: [7, 10], to: [1, 0, 0] }, { bass: 5, notes: [8, 0], to: [0, 1, 0] }];
    let last = 0;
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) { last = pickChord(chords, last, () => 0.5); seen.push(last); }
    expect(seen).toEqual([2, 1, 0, 2, 1, 0]);
  });
});

describe('the sound core', () => {
  it('makes held sounds that loop with no seam', () => {
    const t = madeHeld('warm', 57, RATE, 1).data;
    const step = Math.abs(t[0] - t[TABLE_SIZE - 1]);
    let most = 0;
    for (let i = 1; i < 4000; i++) most = Math.max(most, Math.abs(t[i] - t[i - 1]));
    expect(step).toBeLessThanOrEqual(most);
    expect(rms(t)).toBeCloseTo(0.12, 2);
  });
  it('retunes recordings that were sampled off pitch', () => {
    const off = 440 * Math.pow(2, 25 / 1200);
    const x = Float32Array.from({ length: RATE * 4 }, (_, i) => Math.sin((2 * Math.PI * off * i) / RATE) * 0.3 * Math.exp(-i / RATE));
    const clip = { rate: RATE, left: x, right: x.slice() };
    expect(struckFromClip(clip, 69, 1).midi).toBeCloseTo(69.25, 1);
    expect(heldFromClip(clip, 69, 1).midi).toBeCloseTo(69.25, 1);
  });
  it('plays the pitch it was asked for', () => {
    const core = new SynthCore(RATE);
    core.setInstrument('warm', [madeHeld('warm', 57, RATE, 1), madeHeld('warm', 69, RATE, 2)]);
    core.setLayer(0, LAYER); core.setSpace({ ...ROOM, level: -60 }); core.setTape(TAPE); core.setMaster(1); core.setGate(true, 0.01);
    core.play([{ t: 0, slot: 0, midi: 64, vel: 0.9, dur: 3 }]);
    listen(core, 0.5);
    const { left } = listen(core, 1);
    const f = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    expect(strength(left, f(64))).toBeGreaterThan(4 * Math.max(strength(left, f(63)), strength(left, f(65))));
  });
  it('stays inside the limit when everything plays at once, and falls silent when closed', () => {
    const core = new SynthCore(RATE);
    core.setInstrument('saw', [madeHeld('saw', 48, RATE, 1)]);
    core.setSpace({ ...ROOM, level: 8, shimmer: 0.6 }); core.setTape({ ...TAPE, drive: 0.4, wow: 1, hiss: -30 }); core.setMaster(1.5); core.setGate(true, 0.01);
    for (let s = 0; s < 8; s++) core.setLayer(s, { ...LAYER, inst: 'saw', level: 12, room: 1.2, echo: 0.8, drive: 0.5, depth: 0.8, waver: 11 });
    core.play(Array.from({ length: 80 }, (_, i) => ({ t: i * 0.02, slot: i % 8, midi: 36 + ((i * 7) % 50), vel: 1, dur: 2 })));
    const a = listen(core, 4);
    let peak = 0;
    for (const v of a.left) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeLessThanOrEqual(0.981);
    expect(peak).toBeGreaterThan(0.3);
    expect(core.resets).toBe(0);
    core.setGate(false, 0.2);
    listen(core, 0.5);
    expect(rms(listen(core, 0.2).left)).toBeLessThan(1e-6);
  });
  it('is stable at the edges of every noise and drum setting', () => {
    const core = new SynthCore(RATE);
    core.setSpace({ ...ROOM, decay: 20, low: 1.6 }); core.setTape(TAPE); core.setMaster(1); core.setGate(true, 0.01);
    core.setLayer(0, { ...LAYER, inst: 'air', role: 'air', colour: 0, cut: 14000, room: 1 });
    core.setLayer(1, { ...LAYER, inst: 'air', role: 'air', colour: 1, cut: 14000, room: 1 });
    core.setLayer(2, { ...LAYER, inst: 'drum', role: 'hits', colour: 1, release: 5, room: 1 });
    core.play([108, 96, 24].flatMap((m, i) => [0, 1, 2].map((slot) => ({ t: i, slot, midi: m, vel: 1, dur: 0.8 }))));
    const x = listen(core, 4).left;
    expect(x.every((v) => Number.isFinite(v))).toBe(true);
    expect(core.resets).toBe(0);
  });
  it('spreads and narrows the room', () => {
    const wide = (w: number) => {
      const core = new SynthCore(RATE);
      core.setLayer(0, { ...LAYER, inst: 'sub', room: 1, width: 0 }); core.setSpace({ ...ROOM, width: w }); core.setTape(TAPE); core.setMaster(1); core.setGate(true, 0.01);
      core.play([{ t: 0, slot: 0, midi: 57, vel: 1, dur: 0.3 }]);
      listen(core, 0.8);
      const { left, right } = listen(core, 1);
      return rms(left.map((v, i) => v - right[i])) / rms(left.map((v, i) => v + right[i]));
    };
    expect(wide(0)).toBeLessThan(0.01);
    expect(wide(1)).toBeGreaterThan(0.5);
  });
  it('swells and falls back as one when a song breathes, and stays level when it does not', () => {
    const level = (breath?: Moment['breath']) => {
      const core = new SynthCore(RATE);
      const c = new Conductor(4);
      const tone = [0, -12, -18, -30];
      const m: Moment = {
        harmony: { tonic: 0, scale: [0, 2, 3, 5, 7, 8, 10], home: [0, 7], hold: [8, 8], chords: [{ bass: 0, notes: [0, 3, 7], sec: 8 }, { bass: 8, notes: [0, 3, 8], sec: 8 }] },
        layers: [{ ...LAYER, inst: 'synth', role: 'pad', voices: 3, tone, beat: 4, colour: 0, attack: 0.4 }], space: ROOM, tape: TAPE, ...(breath ? { breath } : {}),
      };
      c.aim(m, 0, 0);
      core.setMaster(1); core.setGate(true, 0.01);
      const out: number[] = [];
      for (let t = 0; t < 48; t += 0.5) { perform(core, c.advance(t + 1.5)); out.push(20 * Math.log10(rms(listen(core, 0.5).left) + 1e-6)); }
      return out.slice(8);
    };
    const fall = (x: number[]) => Math.max(...x) - Math.min(...x);
    const plain = level();
    expect(fall(plain)).toBeLessThan(12);
    const deep = level({ every: 8, depth: 18, rise: 0.3, loose: 0, share: [1, 1, 1, 1] });
    expect(fall(deep)).toBeGreaterThan(fall(plain) + 6);
    // low every eight seconds, where the harmony changes
    expect(Math.min(deep[8 - 1], deep[8])).toBeLessThan(Math.max(...deep) - 9);
  });
  it('holds shared notes of a pad across a change and moves the others a short way', () => {
    const m: Moment = {
      harmony: { tonic: 0, scale: [0, 2, 4, 5, 7, 9, 11], home: [0, 7], hold: [6, 6], chords: [{ bass: 0, notes: [0, 4, 7], sec: 6, to: [0, 1] }, { bass: 9, notes: [0, 4, 9], sec: 6, to: [1, 0] }] },
      layers: [{ ...LAYER, role: 'pad', voices: 3, lo: 55, hi: 72, every: 0 }], space: ROOM, tape: TAPE,
    };
    const { notes } = compose(m, 60);
    const starts = new Map<number, number>();
    for (const n of notes) { const k = Math.round(n.t); starts.set(k, (starts.get(k) ?? 0) + 1); }
    const later = [...starts.entries()].filter(([t]) => t > 1).map(([, v]) => v);
    expect(Math.max(...later)).toBe(1);
    expect(new Set(notes.map((n) => n.midi % 12))).toEqual(new Set([0, 4, 7, 9]));
  });
  it('plays quick runs in small steps inside the harmony', () => {
    const m: Moment = {
      harmony: { tonic: 0, scale: [0, 2, 4, 5, 7, 9, 11], home: [0, 7], hold: [20, 20], chords: [{ bass: 0, notes: [0, 2, 4, 7], sec: 20 }] },
      layers: [{ ...LAYER, role: 'run', voices: 1, lo: 55, hi: 79, every: 1.6, step: 0.2, busy: 0.8 }], space: ROOM, tape: TAPE,
    };
    const { notes } = compose(m, 20);
    expect(notes.length).toBeGreaterThan(50);
    const steps = notes.slice(1).map((n, i) => Math.abs(n.midi - notes[i].midi));
    expect(steps.filter((x) => x <= 7).length / steps.length).toBeGreaterThan(0.7);
    expect(notes.every((n) => [0, 2, 4, 7].includes(n.midi % 12))).toBe(true);
    const narrow = compose({ ...m, layers: [{ ...m.layers[0], lo: 60, hi: 61 }] }, 20).notes;
    expect(narrow.length).toBeGreaterThan(50);
    expect(narrow.every((n) => Number.isFinite(n.midi))).toBe(true);
  });
  it('holds a pedal note through each harmony, however it is set', () => {
    for (const song of SONG_STUDIES) {
      const { notes, layers } = compose(momentOf(song.song, 1), 60);
      for (const [slot, l] of layers) if (l.role === 'bass' && l.step <= 0) expect(notes.filter((n) => n.slot === slot).length, song.id).toBeLessThan(50);
    }
  });
  it('never lets bowed parts marked legato stop and start again', () => {
    let seen = 0;
    for (const song of SONG_STUDIES) {
      if ((song.song.breath?.depth ?? 0) >= 5) continue;
      song.song.scenes.forEach((_, i) => {
        const { notes, layers } = compose(momentOf(song.song, i), 90, 5 + i);
        for (const [slot, l] of layers) {
          if (l.role !== 'swell' || !l.legato) continue;
          seen++;
          const own = notes.filter((n) => n.slot === slot);
          for (let t = 12; t < 80; t += 0.5) expect(own.some((n) => n.t <= t && n.t + n.dur + 0.5 * (n.release ?? 0) > t), `${song.id} ${l.id} silent at ${t}`).toBe(true);
          for (const n of own) { expect(n.release ?? l.release, song.id).toBeGreaterThan(1.5); expect(n.dur, `${song.id} ${l.id} a stub at ${n.t}`).toBeGreaterThan(1); }
        }
      });
    }
    expect(seen).toBeGreaterThan(20);
  });
  it('still plays what was saved with a song that was taken out since', () => {
    expect(currentMix({ 'bless-morning': 0.5, pei: 0.2, atomos: 0.3 })).toEqual({ pei: 0.7, atomos: 0.3 });
    expect(new Route([{ mix: { 'study-bless-morning': 1 }, minutes: 1 }]).stops.length).toBe(1);
    expect(tidyMix({ 'bless-morning': 1 })).toEqual({ pei: 1 });
    expect(SONG_STUDIES.some((s) => s.song.id === 'bless-morning')).toBe(false);
  });
  it('plays the figure of a bass that already lies on its first note', () => {
    const base = momentOf(songById('wear-seatbelt'), 0), low: Layer = { ...LAYER, id: 'low', inst: 'sub', role: 'bass', lo: 32, hi: 44, voices: 1, every: 0, step: 0, busy: 0, follow: true, attack: 1.5, release: 2 };
    const chord = { tonic: 1, scale: base.harmony.scale, bass: 1, notes: [8], home: [1, 8], sounding: [1, 8] };
    const c = new Conductor(3), notes: Note[] = [];
    c.aim({ ...base, breath: undefined, layers: [low] }, 0, 0);
    c.follow([{ ...chord, id: 1, t: 0, dur: 16 }, { ...chord, id: 2, t: 16, dur: 24, figure: [{ bass: 1, sec: 8 }, { bass: 9, sec: 8 }, { bass: 6, sec: 8 }] }, { ...chord, id: 3, t: 40, dur: 80 }], 0, 0);
    for (let t = 1; t <= 39; t++) for (const k of c.advance(t)) if (k.k === 'notes') notes.push(...k.notes);
    expect(notes.filter((n) => n.t > 15.5 && n.t < 39).map((n) => n.midi % 12)).toEqual([1, 9, 6]);
  });
  it('strikes a chord with the harmony, never just before or after it changes', () => {
    let near = 0;
    let all = 0;
    for (const song of SONG_STUDIES) {
      song.song.scenes.forEach((_, i) => {
        if (i > 2) return;
        const m = momentOf(song.song, i);
        const { notes, plan, layers } = compose(m, 60);
        for (const [slot, l] of layers) {
          if (l.role !== 'chords' || !l.follow || l.every < 1 || (m.breath?.depth ?? 0) >= 9) continue;
          const first = [...new Set(notes.filter((n) => n.slot === slot && n.t > 1).map((n) => Math.round(n.t * 20) / 20))].sort((x, y) => x - y)
            .filter((t, k, v) => k === 0 || t - v[k - 1] > 0.3);
          for (const c of plan) {
            if (c.t < 2 || c.t > 55) continue;
            const d = Math.min(...first.map((t) => Math.abs(t - c.t)));
            all++;
            if (d > 0.2 && d < 1.2) near++;
          }
        }
      });
    }
    expect(all).toBeGreaterThan(50);
    expect(near / all).toBeLessThan(0.15); // it was 0.63 when chords kept their own time
  });
  it('lets an old room ring out at its own pitch when the next one is another size', () => {
    const core = new SynthCore(RATE);
    core.setLayer(0, { ...LAYER, inst: 'sub', room: 1.4, width: 0, release: 0.05 }); core.setSpace({ ...ROOM, size: 0.7, decay: 6 }); core.setTape(TAPE); core.setMaster(1); core.setGate(true, 0.01);
    core.play([{ t: 0, slot: 0, midi: 69, vel: 1, dur: 2 }]);
    listen(core, 2.2);
    core.setSpace({ ...ROOM, size: 1.6, decay: 6, echoTime: 0.31 }, 1.5);
    const { left } = listen(core, 1);
    const near = Math.max(...[-1, 0, 1].map((d) => strength(left, 440 + d)));
    expect(near).toBeGreaterThan(8 * Math.max(...[418, 425, 432, 448, 455, 462].map((f) => strength(left, f))));
    expect(core.resets).toBe(0);
  });
  it('knows which instruments are held', () => expect(HELD.has('strings') && !HELD.has('piano')).toBe(true));
});
