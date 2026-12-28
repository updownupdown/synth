/** How much of one processor core the sound takes, for the heaviest places in the app. */
import { readFileSync } from 'node:fs';
import { blend, Conductor, momentOf, perform, type Moment } from '../../src/audio/core/conductor';
import type { Song } from '../../src/audio/core/model';
import { BLOCK, SynthCore } from '../../src/audio/core/synth';
import { tablesFor } from './clips';

const songs = JSON.parse(readFileSync('src/audio/songs.json', 'utf8')) as Song[];
const RATE = 48000;
function cost(m: Moment): { load: number; worst: number; bytes: number } {
  const core = new SynthCore(RATE);
  let bytes = 0;
  for (const l of m.layers) if (!core.hasInstrument(l.inst)) {
    const t = ['sub', 'drum', 'air'].includes(l.inst) ? [] : tablesFor(l.inst);
    bytes += t.reduce((s, x) => s + (x.kind === 'held' ? x.data.byteLength : x.left.byteLength * 2 + (x.tail?.byteLength ?? 0)), 0);
    core.setInstrument(l.inst, t);
  }
  const c = new Conductor(5);
  c.aim(m, 0, 0.01);
  core.setMaster(1); core.setGate(true, 0.01);
  const L = new Float32Array(BLOCK); const R = new Float32Array(BLOCK);
  const run = (sec: number) => {
    let worst = 0;
    const t0 = performance.now();
    for (let b = 0; b < (sec * RATE) / BLOCK; b++) {
      const t = performance.now();
      if (b % 48 === 0) perform(core, c.advance(core.now + 0.4));
      core.process(L, R);
      worst = Math.max(worst, performance.now() - t);
    }
    return { ms: performance.now() - t0, worst };
  };
  run(12);
  const r = run(12);
  return { load: r.ms / 120, worst: r.worst, bytes };
}
const budget = (BLOCK / RATE) * 1000;
const rows = songs.map((s) => ({ name: s.id, ...cost(momentOf(s, 1)) }));
const three = (a: number, b: number, c: number) => ({ name: `${songs[a].id} + ${songs[b].id} + ${songs[c].id}`, ...cost(blend([momentOf(songs[a], 2), momentOf(songs[b], 2), momentOf(songs[c], 2)], [0.4, 0.3, 0.3])) });
rows.push(three(6, 13, 28), three(3, 31, 32), three(30, 29, 9));
rows.sort((a, b) => b.load - a.load);
for (const r of rows.slice(0, 8)) console.log(`${r.load.toFixed(1)}% of a core, longest block ${r.worst.toFixed(2)} of ${budget.toFixed(2)} ms, ${(r.bytes / 1e6).toFixed(0)} MB: ${r.name}`);
console.log(`median ${rows[rows.length >> 1].load.toFixed(1)}%`);
