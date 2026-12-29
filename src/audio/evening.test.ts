import { describe, expect, it } from 'vitest';
import { writeEvening } from './evening';
import type { Harmony, Song } from './core/model';
import { arcOf, Route } from './route';
import { SONG_STUDIES } from './studies';

describe('a song that keeps to its round', () => {
  const harmonies = (s: Song) => [...s.scenes.map((c) => ({ ...s.harmony, ...c.harmony })), ...Object.values(arcOf(s.id)?.colors ?? {}).map((c) => ({ ...s.harmony, ...c }))];
  const round = (h: Harmony) => !!h.loop && h.chords.length > 1 && h.chords.every((c, i) => c.to?.[(i + 1) % h.chords.length] === 1) && h.chords.reduce((n, x) => n + (x.sec ?? 0), 0) < 70;
  const looped = SONG_STUDIES.map((x) => x.song).filter((s) => s.scenes.length > 1 && harmonies(s).every(round));
  it('changes part only where the round comes home', () => {
    expect(looped.length).toBeGreaterThan(0);
    for (const s of looped) {
      const rounds = harmonies(s).map((h) => h.chords.map((x) => [x.bass, ...x.notes].join()));
      const said = writeEvening(new Route([{ mix: { [s.id]: 1 }, minutes: 15, seed: 3 }]), (m) => m, 0).map((c) => [c.bass, ...c.notes].map((n) => (((n - c.tonic) % 12) + 12) % 12).join());
      // the evening is whole rounds, one after the other, but for the last one
      let k = 0;
      while (k < said.length) {
        const fits = rounds.filter((r) => r.every((x, i) => k + i >= said.length || x === said[k + i]));
        expect(fits.length, `${s.id} at ${k}`).toBeGreaterThan(0);
        k += Math.max(...fits.map((r) => r.length));
      }
    }
  });
});
