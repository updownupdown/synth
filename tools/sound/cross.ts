/** Renders quick moves between songs, to look for tearing: cross.ts OUT_DIR SECONDS a:b c:d ... */
import { writeFileSync, readFileSync } from 'node:fs';
import { Conductor, momentOf, perform } from '../../src/audio/core/conductor';
import type { Song } from '../../src/audio/core/model';
import { BLOCK, SynthCore } from '../../src/audio/core/synth';
import { tablesFor } from './clips';

const RATE = 44100;
const songs = JSON.parse(readFileSync(process.env.SONGS ?? 'src/audio/songs.json', 'utf8')) as Song[];
const [dir, secs, ...pairs] = process.argv.slice(2);
for (const pair of pairs) {
  const [a, b] = pair.split(':').map((n) => momentOf(songs.find((s) => s.id === n)!, 1));
  const core = new SynthCore(RATE);
  for (const l of [...a.layers, ...b.layers]) if (!core.hasInstrument(l.inst)) core.setInstrument(l.inst, ['sub', 'drum', 'air', 'synth'].includes(l.inst) ? [] : tablesFor(l.inst));
  const con = new Conductor(5);
  con.aim(a, 0, 0.01);
  core.setMaster(0.8, 0.001); core.setGate(true, 0.01);
  const total = Math.ceil((24 * RATE) / BLOCK);
  const out = new Float32Array(total * BLOCK * 2);
  const L = new Float32Array(BLOCK); const R = new Float32Array(BLOCK);
  let moved = false;
  for (let i = 0; i < total; i++) {
    if (!moved && core.now >= 12) { con.restart(core.now + 0.08, 0.3); con.aim(b, core.now, Number(secs)); perform(core, con.advance(core.now + 1.5)); moved = true; }
    if (i % 40 === 0) perform(core, con.advance(core.now + 1.5));
    core.process(L, R);
    for (let j = 0; j < BLOCK; j++) { out[(i * BLOCK + j) * 2] = L[j]; out[(i * BLOCK + j) * 2 + 1] = R[j]; }
  }
  writeFileSync(`${dir}/${pair.replace(':', '-to-')}.f32`, Buffer.from(out.buffer));
}
