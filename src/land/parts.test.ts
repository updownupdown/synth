import { describe, expect, it } from 'vitest';
import { describeChord } from '../audio/engine-view';
import { writeEvening } from '../audio/evening';
import { Route } from '../audio/route';
import { SONG_STUDIES } from '../audio/studies';
import { tell, type Voice } from './parts';
import { Score } from './score';
import { marks } from './overlay';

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
  it('say in words what moves', () => {
    const v = (id: number, midi: number, from: number | null, stays = 1, bass = false): Voice => ({ id, midi, from, stays, bass });
    expect(tell([v(0, 36, 38, 1, true), v(1, 53, 53, 5), v(2, 60, 60, 2)], 'F minor')).toEqual({ change: 'The bass steps down to C while F and C stay.', pedal: 'F has stayed through five chords. That is a pedal point.' });
    expect(tell([v(0, 38, 36, 1, true), v(1, 55, 53)], 'C major').change).toBe('The bass and F step up to D and G, and nothing stays.');
  });
  it('mark a change only where a note changes', () => {
    for (const id of ['pei', 'catherine', 'paris']) { const s = scoreOf(id); for (const t of s.turns(0, 700)) { const i = s.indexAt(t.t + 0.01); expect(s.chords[i].step.notes.map(mod).join()).not.toBe(s.chords[i - 1].step.notes.map(mod).join()); expect(t.much).toBeLessThanOrEqual(1); } }
  });
});
it('knows who leads at every place of the map', () => { const l = marks(); expect(l).toHaveLength(SONG_STUDIES.length + 8); expect(l.every((m) => m.who)).toBe(true); expect(l.find((m) => m.title === 'First Sleep')?.who).toBe('Steelpan'); });
