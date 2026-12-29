import { describe, expect, it } from 'vitest';
import { describeChord } from '../audio/engine-view';
import { writeEvening } from '../audio/evening';
import { Route } from '../audio/route';
import { SONG_STUDIES } from '../audio/studies';
import { RANGE } from './parts';
import { Score } from './score';

const scoreOf = (id: string) => {
  const l = writeEvening(new Route([{ mix: { [id]: 1 }, minutes: 12, cross: 0, seed: 5 }]), (m) => m, 60);
  return new Score(l.map((c, i) => ({ id: c.tag, at: c.t, sec: c.dur, step: describeChord(c, l[i - 1] ?? null) })));
};
const mod = (n: number) => ((n % 12) + 12) % 12;

describe('the parts of the chords', () => {
  it('hold exactly the notes that sound, and go on from where they were', () => {
    for (const { song } of SONG_STUDIES) {
      const s = scoreOf(song.id);
      s.parts.forEach((v, i) => {
        const want = [...new Set(s.chords[i].step.notes.map(mod))].slice(0, 7), got = new Set(v.map((q) => mod(q.midi)));
        for (const n of got) expect(want, `${song.id} ${i}`).toContain(n);
        expect(want.every((n) => got.has(n)), `${song.id} ${i}`).toBe(true);
        expect(v.filter((q) => q.bass)).toHaveLength(1);
        expect(new Set(v.map((q) => q.id)).size).toBe(v.length);
        for (const q of v) { const was = s.parts[i - 1]?.find((p) => p.id === q.id); expect(q.from).toBe(was ? was.midi : null); if (q.from !== null && !q.bass) expect(Math.abs(q.from - q.midi)).toBeLessThan(19); }
      });
    }
  });
  it('show the bass walking down under held notes in They Will Shade Us', () => {
    const s = scoreOf('shade-wings'), down = s.parts.slice(4, 40).filter((v) => { const b = v.find((q) => q.bass)!; return b.from !== null && b.from > b.midi && b.from - b.midi <= 2 && v.filter((q) => !q.bass && q.from === q.midi).length >= 2; });
    expect(down.length).toBeGreaterThan(15);
  });
  it('stay in a range that never changes, so the picture need not stretch', () => {
    for (const { song } of SONG_STUDIES) for (const v of scoreOf(song.id).parts.flat()) { const [a, b] = v.bass ? RANGE.bass : RANGE.above; expect(v.midi, song.id).toBeGreaterThanOrEqual(a); expect(v.midi, song.id).toBeLessThanOrEqual(b); }
  });
  it('lie on the ring as arcs that never cover each other, one long arc for a note that stays', () => {
    for (const { song } of SONG_STUDIES) {
      const s = scoreOf(song.id), last = new Map<number, number>();
      for (const q of s.arcs) { expect(q.from, song.id).toBeGreaterThanOrEqual((last.get(q.band) ?? 0) - 1e-6); last.set(q.band, q.to); }
      const chords = s.chords.slice(0, 30), sum = (l: Array<{ from: number; to: number }>) => l.reduce((x, q) => x + q.to - q.from, 0);
      expect(sum(s.arcs), song.id).toBeCloseTo(s.parts.reduce((x, v, i) => x + v.length * s.chords[i].sec, 0), 0);
      expect(chords.every((q, i) => s.arcs.filter((r) => r.from < q.at + q.sec / 2 && r.to > q.at + q.sec / 2).length === s.parts[i].length), song.id).toBe(true);
    }
  });
  it('are given a name where they do something, one at a time and not all the time', () => {
    const seen = new Set<string>();
    for (const { song } of SONG_STUDIES) {
      const { ideas, chords } = scoreOf(song.id), end = chords[chords.length - 1].at;
      ideas.forEach((d, i) => { seen.add(d.term); expect(d.until - d.at).toBeGreaterThan(8.99); if (i) expect(d.at).toBeGreaterThan(ideas[i - 1].until); });
      expect(ideas.reduce((a, d) => a + d.until - d.at, 0) / end, song.id).toBeLessThan(0.4);
    }
    expect([...seen].sort()).toEqual(['Cadence', 'Contrary motion', 'Descending bass', 'Inversion', 'Parallel motion', 'Pedal point', 'Resolution', 'Suspension']);
    expect(scoreOf('shade-wings').ideas.map((d) => d.term)).toContain('Descending bass');
  });
  it('mark a change only where a note changes', () => {
    for (const id of ['pei', 'catherine', 'paris']) { const s = scoreOf(id); for (const t of s.turns(0, 700)) { const i = s.indexAt(t.t + 0.01); expect(s.chords[i].step.notes.map(mod).join()).not.toBe(s.chords[i - 1].step.notes.map(mod).join()); expect(t.much).toBeLessThanOrEqual(1); } }
  });
});
