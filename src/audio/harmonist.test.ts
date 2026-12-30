import { describe, expect, it } from 'vitest';
import { band, BETWEEN, blend, Conductor, momentOf } from './core/conductor';
import { compose, linked, moving, palette, shape, type Habits, type Task } from './core/harmonist';
import HABITS from './habits.json';
import { Route } from './route';
import { SONG_STUDIES, songById } from './studies';
import { writeEvening, type EveningChord } from './evening';
import { WORLDS } from './worlds';

const habits = HABITS as unknown as Record<string, Habits>;
const mixed = WORLDS.flatMap((w) => w.recipes).filter((r) => Object.keys(r.blend).length > 1);
const evening = (mix: Record<string, number>, seed: number, more: object = {}, after = 0) => writeEvening(new Route([{ mix, minutes: 12, seed, ...more }]), (m) => m, after);
const heard = (c: EveningChord) => [c.bass, ...c.notes];

describe('harmonies between songs', () => {
  it('knows the habits of every song', () => {
    for (const { song } of SONG_STUDIES) {
      const h = habits[song.id];
      expect(h, song.id).toBeTruthy();
      expect(Object.keys(h.share).every((k) => song.harmony.scale.includes(Number(k))), song.id).toBe(true);
      expect(h.stay).toBeGreaterThan(3);
    }
  });
  it('offers only chords of the key with a true fifth, home among them', () => {
    for (const scale of [[0, 2, 4, 5, 7, 9, 10], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11]]) {
      const p = palette(scale, []);
      expect(p.some((c) => c.root === 0 && !c.turned && c.rich === 0)).toBe(true);
      for (const c of p) expect([c.chord.bass, ...c.chord.notes].every((n) => scale.includes(n))).toBe(true);
      for (const c of p.filter((x) => !x.turned)) expect(c.chord.notes).toContain((c.root + 7) % 12);
    }
  });
  it('divides a phrase into whole bars, none of them hurried, and closes at home or leans on it', () => {
    for (const aim of ['rest', 'build', 'hold', 'high', 'release'] as const) for (const bars of [4, 8, 14, 22, 40]) for (const open of [true, false]) {
      const s = shape(aim, bars, 3, 2.8, 0.7, false, false, open);
      expect(s.reduce((n, x) => n + x.bars, 0)).toBe(bars);
      for (const x of s) expect(x.bars * 2.8).toBeGreaterThan(4.5);
      expect(s[s.length - 1].home).toBe(!open);
      if (open && s.length > 1) expect(s[s.length - 1].pull).toBeGreaterThan(0.75);
    }
  });
  it('stays in its key, never hurries, never swaps two chords for long, and is the same every time and at any length', () => {
    expect(mixed.length).toBeGreaterThan(20);
    for (const r of mixed) {
      const e = evening(r.blend, 7, { with: r.with });
      expect(JSON.stringify(evening(r.blend, 7, { with: r.with }))).toBe(JSON.stringify(e));
      const longer = evening(r.blend, 7, { with: r.with }, 1200);
      for (let i = 0; i < e.length - 2; i++) expect([longer[i].t, longer[i].tag, heard(longer[i]).join(), JSON.stringify(longer[i].line)], r.id).toEqual([e[i].t, e[i].tag, heard(e[i]).join(), JSON.stringify(e[i].line)]);
      let swaps = 0;
      e.forEach((c, i) => {
        expect(heard(c).every((n) => c.scale.includes(n)), `${r.id} ${i}`).toBe(true);
        if (i) expect(c.t).toBeCloseTo(e[i - 1].t + e[i - 1].dur, 3);
        // a note that hangs over and its settling are one harmony
        if (c.job !== 'held' && e[i - 1]?.job !== 'held' && i < e.length - 1) expect(c.dur, `${r.id} ${i}`).toBeGreaterThan(4.5);
        if (i > 2 && heard(c).join() === heard(e[i - 2]).join() && heard(e[i - 1]).join() === heard(e[i - 3]).join()) swaps++;
      });
      expect(swaps, r.id).toBeLessThan(3);
    }
  });
  it('finds other ways with every seed and keeps finding them in a long evening', () => {
    for (const r of mixed) {
      const open = new Set(Array.from({ length: 8 }, (_, k) => evening(r.blend, 100 + k).slice(0, 8).map((c) => heard(c).join()).join(' ')));
      expect(open.size, r.id).toBeGreaterThan(5);
      const e = evening(r.blend, 3, {}, 2400).filter((c) => c.job !== 'held').map((c) => heard(c).join()), seen = new Set<string>();
      let fresh = 0;
      for (let i = 0; i + 4 <= e.length; i++) { const k = e.slice(i, i + 4).join(' '); if (!seen.has(k)) fresh++; seen.add(k); }
      expect(fresh / (e.length - 3), r.id).toBeGreaterThan(0.5);
    }
  }, 30000);
  it('lets a build end on a chord that leans home, and comes home after it', () => {
    const task: Task = { spans: [{ at: 0, end: 44.8, aim: 'build', from: 0.2, to: 1, arrive: false, round: 0, step: 0 }, { at: 44.8, end: 89.6, aim: 'release', from: 1, to: 0.2, arrive: false, round: 0, step: 1 }], scale: [0, 2, 4, 5, 7, 9, 10], tonic: 1, songs: [{ habits: habits['for-steven'], weight: 1 }], bar: 2.8, seed: 3 };
    for (let seed = 1; seed < 12; seed++) {
      const w = compose({ ...task, seed }), i = w.findIndex((c) => c.t > 44);
      expect(w[i - 1].job).toBe('lean');
      expect(w[i].chord.bass).toBe(0);
      expect(w[w.length - 1].job).toBe('home');
    }
  });
  it('gives the tune to one player at a time, in reach', () => {
    let both = 0;
    for (const r of mixed) for (const seed of [1, 7]) {
      const e = evening(r.blend, seed, { with: r.with }), notes = e.flatMap((c) => (c.line ?? []).map((n) => ({ ...n, t: c.t + n.at }))).sort((a, b) => a.t - b.t);
      if (new Set(notes.map((n) => n.by)).size > 1) both++;
      for (const n of notes) expect(e[0].singers).toContain(n.by);
      notes.forEach((n, i) => { const on = notes[i + 1]; if (on && on.by !== n.by) expect(on.t - n.t - n.dur, r.id).toBeGreaterThan(-0.3); });
      // nobody sings all the time
      if (notes.length) expect(notes.reduce((s, n) => s + n.dur, 0) / 720, r.id).toBeLessThan(0.75);
    }
    expect(both).toBeGreaterThan(2);
  });
  it('has one pianist, two patterns at most and one clock', () => {
    for (const r of mixed) {
      const songs = Object.keys(r.blend).map(songById), most = Math.max(2, songs[0].layers.filter((l) => l.role === 'pulse' || l.role === 'run').length);
      for (const scene of [1, 2, 3]) {
        const m = blend(songs.map((s) => momentOf(s, Math.min(scene, s.scenes.length - 1))), Object.values(r.blend));
        expect(m.layers.filter((l) => l.inst === 'piano' && l.role !== 'bass').length, r.id).toBeLessThan(2);
        const runs = m.layers.filter((l) => (l.role === 'pulse' || l.role === 'run') && l.step > 0);
        expect(runs.length, r.id).toBeLessThanOrEqual(most);
        for (const a of runs) for (const b of runs) expect([0.5, 1, 1.5, 2, 3, 4].some((k) => [k, 1 / k, k / 1.5].some((q) => Math.abs(a.step / b.step - q) < 1e-6 || Math.abs(b.step / a.step - q) < 1e-6)), `${r.id} ${a.id} ${b.id}`).toBe(true);
      }
    }
    expect(band([], [])).toEqual([]);
  });
  it('leaves a song by itself as it is', () => {
    for (const { song } of SONG_STUDIES) {
      const now = evening({ [song.id]: 1 }, 5);
      expect(now.every((c) => c.job === undefined && c.singers === undefined)).toBe(true);
      BETWEEN.theory = false;
      try { expect(JSON.stringify(evening({ [song.id]: 1 }, 5))).toBe(JSON.stringify(now)); } finally { BETWEEN.theory = true; }
    }
  });
});

describe('the way into another key', () => {
  it('goes through chords of the new key that lie near the old one', () => {
    const minor = [0, 2, 3, 5, 7, 8, 10];
    for (let tonic = 1; tonic < 12; tonic++) {
      const from = { bass: 0, notes: [3, 7] }, way = linked(minor, tonic, from, { bass: 0, notes: [3, 7] }, true), up = way.map((c) => ({ bass: (c.bass + tonic) % 12, notes: c.notes.map((n) => (n + tonic) % 12) }));
      expect(way.length).toBe(2);
      for (const c of way) expect([c.bass, ...c.notes].every((n) => minor.includes(n))).toBe(true);
      // no further than the leap from home to home would have been
      expect(moving(from, up[0])).toBeLessThanOrEqual(Math.max(3, moving(from, { bass: tonic, notes: [(tonic + 3) % 12, (tonic + 7) % 12] })));
    }
  });
  it('is written into a journey, without a gap', () => {
    const r = new Route([{ mix: { 'for-steven': 0.6, 'taco-de-macque': 0.4 }, minutes: 4, seed: 2 }, { mix: { 'noumenon': 0.6, 'sometimes': 0.4 }, minutes: 4, seed: 3 }, { mix: { catherine: 1 }, minutes: 3, seed: 4 }]);
    const e = writeEvening(r, (m) => m, 0);
    for (let i = 1; i < e.length; i++) expect(e[i].t).toBeCloseTo(e[i - 1].t + e[i - 1].dur, 3);
    expect(new Set(e.map((c) => c.tag)).size).toBe(e.length);
    expect(e.map((c) => c.id)).toEqual(e.map((_, i) => i + 1));
  });
});

describe('playing what is written', () => {
  it('plays the written tune, and nothing of the piano lies in its way', () => {
    const route = new Route([{ mix: { 'dont-bother': 0.5, 'for-steven': 0.5 }, minutes: 5, seed: 7, with: { clarinetMix: 0.74 } }]);
    const e = writeEvening(route, (m) => m, 0), con = new Conductor(7), clarinet = { ...songById('dont-bother').layers.find((l) => l.inst === 'clarinet')!, id: 'added-clarinetMix', breaths: { notes: 3, rest: 13 }, lo: 57, hi: 77 };
    const full = (t: number) => { const m = route.moment(t); return { ...m, layers: [...m.layers, clarinet] }; };
    con.aim(full(0.01), 0, 0.02);
    con.follow(e, 0, 0);
    const notes: Array<{ id: string; t: number; midi: number; dur: number }> = [];
    for (let t = 0; t < 280; t += 0.15) for (const c of con.advance(t + 0.4)) if (c.k === 'notes') for (const n of c.notes) notes.push({ id: con.layerOn(n.slot)!.id, t: n.t, midi: n.midi, dur: n.dur });
    const sung = notes.filter((n) => n.id === clarinet.id), said = e.filter((c) => c.t < 279).flatMap((c) => c.line!.filter((n) => n.by === clarinet.id));
    expect(sung.length).toBeGreaterThan(10);
    expect(Math.abs(sung.length - said.length)).toBeLessThan(3);
    for (const s of sung) for (const p of notes) if (p.id.startsWith('piano') && p.t > s.t - 0.2 && p.t < s.t + s.dur) expect(Math.abs(p.midi - s.midi), `${s.t}`).toBeGreaterThan(2);
  });
});
