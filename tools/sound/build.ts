/** Joins the hand-written layer lists with the measured harmonies into untuned songs: build.ts ANALYSIS_DIR OUT.json */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Harmony, Layer, Scene, Song } from '../../src/audio/core/model';
import { MODES, pc, SPECS } from './author';

interface Found { t0: number; t1: number; level: number; band: number[]; side: number[]; hold: [number, number]; chords: Array<{ bass: number; notes: number[]; w: number }> }
const mod = (a: number): number => ((a % 12) + 12) % 12;

function harmonies(f: Found, tonic: number, scale: number[]): Harmony['chords'] {
  const out: Harmony['chords'] = [];
  const snap = (n: number) => { for (const d of [0, -1, 1]) if (scale.includes(mod(n + d))) return mod(n + d); return n; };
  for (const c of f.chords) {
    const raw = c.notes.map((n) => mod(n - tonic));
    const bass = snap(mod(c.bass - tonic));
    let notes = [...new Set(raw.filter((n) => scale.includes(n)))].filter((n) => n !== bass);
    // three neighbours in a row is smear from a passing note, not a harmony
    notes = notes.filter((n) => !([mod(n - 1), mod(n + 1)].every((k) => k === bass || notes.includes(k))));
    if (notes.length === 0) notes = scale.includes(mod(bass + 7)) ? [mod(bass + 7)] : [bass];
    const same = out.find((o) => o.bass === bass && o.notes.every((n) => notes.includes(n)) && notes.length === o.notes.length);
    if (same) same.weight = (same.weight ?? 0) + c.w; else out.push({ bass, notes: notes.sort((a, b) => a - b), weight: Math.round(c.w * 100) / 100 });
  }
  return out;
}

const dir = process.argv[2];
const songs: Array<Song & { refs: Array<{ band: number[]; side: number[]; sec: number }> }> = [];
for (const s of SPECS) {
  const a = JSON.parse(readFileSync(`${dir}/${s.id}.json`, 'utf8')) as { scenes: Found[] };
  const tonic = pc(s.key);
  const scale = MODES[s.mode];
  let found = a.scenes.filter((f) => f.level > -18 && f.t1 - f.t0 >= 12 && f.chords.length);
  if (found.length > 5) found = [...found].sort((x, y) => y.t1 - y.t0 + y.level * 3 - (x.t1 - x.t0 + x.level * 3)).slice(0, 5).sort((x, y) => x.t0 - y.t0);
  const hold = (f: Found): [number, number] => s.hold ?? [Math.max(2.5, f.hold[0]), Math.max(4, Math.min(16, f.hold[1]))];
  const scenes: Scene[] = found.map((f, i) => ({
    name: String(i + 1), dur: Math.round(f.t1 - f.t0), on: Object.fromEntries(s.layers.map((l) => [l.id, 0])),
    harmony: { chords: harmonies(f, tonic, scale), hold: hold(f) },
  }));
  // how much of the recording is only in the difference between left and right
  const side = found.reduce((x, f) => x + Math.max(...f.side.slice(1)), 0) / found.length;
  const wide = Math.round(100 * Math.min(1, Math.pow(10, side / 12))) / 100;
  for (const l of s.layers) l.width = Math.round(100 * Math.min(l.width, l.width * 0.3 + wide * 0.7) * (wide < 0.5 ? wide * 2 : 1)) / 100;
  songs.push({
    id: s.id,
    harmony: { tonic, scale, home: s.home.split(' ').map((n) => mod(pc(n) - tonic)), chords: scenes[0].harmony!.chords!, hold: scenes[0].harmony!.hold! },
    layers: s.layers as Layer[],
    space: { decay: s.decay ?? 5, size: 1, damp: 3500, low: 1, level: -4, width: wide, shimmer: s.shimmer ?? 0.05, echoTime: s.echoTime ?? 0.5, echoBack: 0.35 },
    tape: { eq: [0, 0, 0, 0, 0, 0], sides: [0, 0, 0, 0], side: 1, wow: 0.2, drive: 0.05, hiss: s.hiss ?? -60 },
    scenes, refs: found.map((f) => ({ band: f.band, side: f.side, sec: f.t1 - f.t0 })),
  });
}
writeFileSync(process.argv[3], JSON.stringify(songs));
for (const s of songs) console.log(s.id, s.scenes.map((c) => `${c.dur}s/${c.harmony!.chords!.length}`).join(' '));
