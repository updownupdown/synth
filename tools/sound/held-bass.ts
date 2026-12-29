/**
 * How often a song keeps its lowest note under a change of chord, as written for ten minutes of an evening.
 *   npx vite-node tools/sound/held-bass.ts [song ...]
 * Prints chord changes, how many keep the bass, the share of time spent on a bass that outlasts its chord, different chords and basses.
 */
import { SONG_STUDIES } from '../../src/audio/studies';
import { Route } from '../../src/audio/route';
import { writeEvening } from '../../src/audio/evening';

for (const { song } of SONG_STUDIES) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(song.id)) continue;
  const e = writeEvening(new Route([{ mix: { [song.id]: 1 }, minutes: 10 }]), (m) => m).filter((c) => c.t < 600);
  const name = (c: (typeof e)[0]) => `${c.bass}:${[...new Set(c.notes)].sort((a, b) => a - b).join('.')}`;
  let changes = 0, kept = 0, time = 0;
  e.forEach((c, i) => {
    const p = e[i - 1], n = e[i + 1];
    if (p && name(p) !== name(c)) { changes++; if (p.bass === c.bass) kept++; }
    if ((p && name(p) !== name(c) && p.bass === c.bass) || (n && name(n) !== name(c) && n.bass === c.bass)) time += c.dur;
  });
  console.log(`${song.id.padEnd(22)} changes ${String(changes).padStart(3)}  bass kept ${String(Math.round((100 * kept) / Math.max(1, changes))).padStart(3)}%  time ${String(Math.round(time / 6)).padStart(3)}%  chords ${new Set(e.map(name)).size}  basses ${new Set(e.map((c) => c.bass)).size}`);
}
