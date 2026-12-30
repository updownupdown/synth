// place.ts JOB.json : renders places of the map (x,y) as the app plays them; writes f32, notes and chords
import { BETWEEN, Conductor, perform, type Command } from '../../src/audio/core/conductor';
import { BLOCK, SynthCore } from '../../src/audio/core/synth';
import { writeEvening } from '../../src/audio/evening';
import { finishAt, Route } from '../../src/audio/route';
import { DEFAULT_PARAMS } from '../../src/audio/params';
import { written } from '../../src/audio/shape';
import { blendAt } from '../../src/land/places';
import { tablesFor } from './clips';
import { nameChord } from '../../src/audio/naming';
import { writeFileSync, readFileSync } from 'node:fs';
const RATE = 44100, same = ((m: never) => m) as never;
const job = JSON.parse(readFileSync(process.argv[2], 'utf8')) as { sec: number; out: string; audio: boolean; at: Array<{ id: string; x?: number; y?: number; mix?: Record<string, number>; with?: object; seed?: number }> };
if (process.env.THEORY === '0') BETWEEN.theory = false; // as up to build 107, to compare
const solo = process.env.SOLO?.split(',');
for (const q of job.at) {
  const b0 = q.mix ? { mix: q.mix, with: q.with ?? {} } : blendAt(q.x!, q.y!), stops = [{ mix: b0.mix, with: b0.with, minutes: 60, seed: q.seed ?? 7 }] as never;
  const route = new Route(stops), sheet = route.sheet(0, same), con = new Conductor(q.seed ?? 7), full = (t: number) => finishAt(route, route.moment(t), t, {}, DEFAULT_PARAMS, same as never).moment;
  const evening = writeEvening(route, written(stops) as never);
  const chords = evening.filter((c) => c.t < job.sec).map((c) => ({ at: Math.round(c.t * 10) / 10, sec: Math.round(c.dur * 10) / 10, name: nameChord(c.bass, c.sounding).symbol, bass: c.bass, notes: c.notes, sounding: c.sounding, tonic: c.tonic, figure: c.figure ? c.figure.length : 0, job: c.job, lead: c.lead, t: c.t, dur: c.dur }));
  const notes: unknown[] = [];
  const core = job.audio ? new SynthCore(RATE) : null;
  const need = (ls: Array<{ inst: never }>) => { if (core) for (const l of ls) if (!core.hasInstrument(l.inst)) core.setInstrument(l.inst, ['sub', 'drum', 'air', 'synth'].includes(l.inst) ? [] : tablesFor(l.inst)); };
  con.aim(full(0.01), 0, 0.02); need(full(0.01).layers as never); con.follow(evening, 0, 0); core?.setMaster(1, 0.001); core?.setGate(true, 0.05);
  const total = Math.ceil(job.sec * RATE / BLOCK), L = new Float32Array(BLOCK), R = new Float32Array(BLOCK), out = job.audio ? new Float32Array(total * BLOCK * 2) : null; let next = 0;
  for (let b = 0; b < total; b++) {
    const now = b * BLOCK / RATE;
    if (b % 48 === 0) {
      while (next < sheet.cues.length && sheet.cues[next].at <= now) { const c = sheet.cues[next++], m = full(c.at + 0.01); need(m.layers as never); con.aim(m, now, c.sec); }
      const list = con.advance(now + 0.4) as Command[]; if (core) perform(core, list);
      for (const c of list) if (c.k === 'notes') for (const n of c.notes) { const l = con.layerOn(n.slot); if (l && l.role !== 'air') notes.push([Math.round(n.t * 100) / 100, l.id, Math.round(n.midi), Math.round(n.dur * 100) / 100, Math.round(n.vel * 100) / 100, l.level, n.release ?? l.release]); }
    }
    if (!core || !out) continue;
    if (solo && b % 8 === 0) for (let k = 0; k < 24; k++) { const l = con.layerOn(k); if (l) core.setTrim(k, solo.includes(l.inst) || solo.includes(l.id) ? 1 : 0, 0.001); }
    core.process(L, R); for (let i = 0; i < BLOCK; i++) { out[(b * BLOCK + i) * 2] = L[i]; out[(b * BLOCK + i) * 2 + 1] = R[i]; }
  }
  if (out) writeFileSync(`${job.out}/${q.id}.f32`, Buffer.from(out.buffer));
  writeFileSync(`${job.out}/${q.id}.json`, JSON.stringify({ ...b0, chords, notes, layers: full(60).layers.map((l) => [l.id, l.inst, l.role, Math.round(l.level * 10) / 10, l.lo, l.hi]) }));
}
