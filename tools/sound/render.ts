/**
 * Renders music with the same core the app uses, faster than real time.
 * Reads one JSON job per line: { out, seed, warm, parts: [{ moment, sec } or { blend, weights, sec }] } and writes raw
 * stereo 32-bit floats. Each part starts from silence and its first `warm` seconds are dropped.
 */
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
import { blend, Conductor, perform, type Moment } from '../../src/audio/core/conductor';
import { BLOCK, SynthCore } from '../../src/audio/core/synth';
import { tablesFor } from './clips';

export const RATE = 44100;
export function render(moment: Moment, sec: number, warm: number, seed: number, gain = 1): Float32Array {
  const core = new SynthCore(RATE);
  for (const l of moment.layers) if (!core.hasInstrument(l.inst)) core.setInstrument(l.inst, ['sub', 'drum', 'air'].includes(l.inst) ? [] : tablesFor(l.inst));
  const con = new Conductor(seed);
  con.aim(moment, 0, 0.01);
  core.setMaster(gain, 0.001);
  core.setGate(true, 0.01);
  const total = Math.ceil(((sec + warm) * RATE) / BLOCK);
  const skip = Math.floor((warm * RATE) / BLOCK);
  const out = new Float32Array((total - skip) * BLOCK * 2);
  const L = new Float32Array(BLOCK);
  const R = new Float32Array(BLOCK);
  for (let b = 0; b < total; b++) {
    if (b % 200 === 0) perform(core, con.advance(core.now + 1.5));
    core.process(L, R);
    if (b < skip) continue;
    const o = (b - skip) * BLOCK * 2;
    for (let i = 0; i < BLOCK; i++) { out[o + 2 * i] = L[i]; out[o + 2 * i + 1] = R[i]; }
  }
  if (core.resets) process.stderr.write(`resets ${core.resets}\n`);
  return out;
}

interface Job { out: string; seed: number; warm: number; parts: Array<{ moment?: Moment; blend?: Moment[]; weights?: number[]; sec: number }> }
process.stdout.on('error', () => process.exit(0)); // the caller has gone
createInterface({ input: process.stdin }).on('line', (line) => {
  const job = JSON.parse(line) as Job;
  try {
    const bufs = job.parts.map((p) => Buffer.from(render(p.moment ?? blend(p.blend!, p.weights!), p.sec, job.warm, job.seed).buffer));
    writeFileSync(job.out, Buffer.concat(bufs));
    process.stdout.write('ok\n');
  } catch (e) { process.stdout.write(`error ${(e as Error).stack?.replace(/\n/g, ' ')}\n`); }
});
