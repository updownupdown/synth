import { describe, expect, it } from 'vitest';
import { describeChord } from '../audio/engine-view';
import { writeEvening } from '../audio/evening';
import { nameChord, namesIn, notesOfSymbol } from '../audio/naming';
import { Route } from '../audio/route';
import { SONG_STUDIES } from '../audio/studies';
import { Orbit } from './orbit';
import { blendAt, WORLD_SPOTS } from './places';
import { Score } from './score';

const mod = (n: number) => ((n % 12) + 12) % 12;
const scoreOf = (mix: Record<string, number>, seed = 5) => {
  const l = writeEvening(new Route([{ mix, minutes: 25, cross: 0, seed }]), (m) => m, 60);
  return new Score(l.map((c, i) => ({ id: c.tag, at: c.t, sec: c.dur, step: describeChord(c, l[i - 1] ?? null) })));
};
const places = [...SONG_STUDIES.map(({ song }) => [song.id, { [song.id]: 1 }] as const), ...WORLD_SPOTS.map((w) => [w.world.id, blendAt(w.x, w.y).mix] as const)];

describe('the moon, the chord panel and the chord’s name', () => {
  it('show the same notes under the same names, and the same ones in gold', () => {
    let n = 0;
    for (const [id, mix] of places) {
      const s = scoreOf(mix), orbit = new Orbit();
      s.chords.forEach((q, i) => {
        orbit.step(q, 99);
        const sky = orbit.stars.flatMap((o, pc) => (o.on > 0.5 ? [`${pc}${o.letter}${o.home > 0.5 ? '*' : ''}`] : [])).sort();
        const panel = [...new Set(s.parts[i].map((v) => mod(v.midi)))].map((pc) => `${pc}${q.names[pc]}${q.home.includes(pc) ? '*' : ''}`).sort();
        expect(panel, `${id} ${i} ${q.symbol}`).toEqual(sky);
        // the letters in the name of the chord are letters the sky shows
        for (const m of q.symbol.matchAll(/(?:^|\/)([A-G][♭♯]?)/g)) expect(sky.map((o) => o.replace(/^\d+|\*$/g, '')), `${id} ${q.symbol}`).toContain(m[1]);
        expect(notesOfSymbol(q.symbol).filter((pc) => !q.step.notes.map(mod).includes(pc)).length, `${id} ${q.symbol}`).toBeLessThan(2); // a silent fifth at most
        n++;
      });
    }
    expect(n).toBeGreaterThan(3000);
  });
  it('spell notes for the key', () => {
    const G = [7, 9, 11, 0, 2, 4, 5], A = [9, 11, 0, 2, 4, 5, 7];
    expect(nameChord(10, [10, 2, 7, 0, 5], namesIn(7, G)).symbol).toBe('B♭6/9');
    expect(namesIn(7, G)[6]).toBe('F♯');
    expect(namesIn(9, A).filter((x) => x.length > 1)).toEqual(['C♯', 'D♯', 'F♯', 'G♯', 'B♭']);
    expect(namesIn(1, [1, 3, 5, 6, 8, 10, 11]).filter((x) => x.length > 1)).toEqual(['D♭', 'E♭', 'G♭', 'A♭', 'B♭']);
  });
});
