/** Decodes the bundled CC0 recordings with ffmpeg, for rendering outside a browser. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { filesFor, buildInstrument, type Clip, type SoundTable } from '../../src/audio/core/tables';
import type { Instrument } from '../../src/audio/core/model';

const ROOT = process.env.SYNTH_ROOT ?? process.cwd();
const CACHE = process.env.CLIP_CACHE ?? '/tmp/synth-clips';

export function readClip(file: string): Clip {
  mkdirSync(CACHE, { recursive: true });
  const raw = join(CACHE, file.replace(/\W/g, '_') + '.f32');
  if (!existsSync(raw)) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', join(ROOT, 'public/samples', file), '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(String(r.stderr));
    writeFileSync(raw, r.stdout);
  }
  const b = readFileSync(raw);
  const x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const n = x.length >> 1;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i++) { left[i] = x[2 * i]; right[i] = x[2 * i + 1]; }
  return { rate: 44100, left, right };
}

const made = new Map<Instrument, SoundTable[]>();
export function tablesFor(inst: Instrument): SoundTable[] {
  let t = made.get(inst);
  if (!t) {
    t = buildInstrument(inst, new Map(filesFor(inst).map((f) => [f, readClip(f)])));
    made.set(inst, t);
  }
  return t;
}
