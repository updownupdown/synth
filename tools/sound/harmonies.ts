// harmonies.ts OUT SECONDS SEEDS : writes the harmonies of the 24 mixed places and 24 spots between them, for many seeds.
// THEORY=0 gives them as up to build 107, SONGS=1 those of the songs. harmonies.py measures the file.
import { BETWEEN } from '../../src/audio/core/conductor';
import { writeEvening } from '../../src/audio/evening';
import { Route } from '../../src/audio/route';
import { written } from '../../src/audio/shape';
import { MOVE_SPOTS, SONG_SPOTS, blendAt } from '../../src/land/places';
import { writeFileSync } from 'node:fs';
if (process.env.THEORY === '0') BETWEEN.theory = false;
const [out, sec, seeds] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const places: Array<{ id: string; mix: any; with: any }> = MOVE_SPOTS.map((m) => ({ id: `${m.world.id}/${m.recipe.id}`, mix: m.recipe.blend, with: m.recipe.with ?? {} }));
let s = 12345; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let k = 0; k < 24; k++) { const x = 60 + r() * 720, y = 100 + r() * 540, b = blendAt(x, y); places.push({ id: `spot-${Math.round(x)}-${Math.round(y)}`, mix: b.mix, with: b.with }); }
if (process.env.SONGS) places.splice(0, 99, ...SONG_SPOTS.map((q) => ({ id: `song:${q.study.song.id}`, mix: { [q.study.song.id]: 1 }, with: {} })));
const res: any = {};
for (const p of places) {
  res[p.id] = { mix: p.mix, runs: [] };
  for (let k = 1; k <= seeds; k++) {
    const stops = [{ mix: p.mix, with: p.with, minutes: sec / 60, seed: k * 977 }] as any;
    const e = writeEvening(new Route(stops), written(stops) as any, 0);
    res[p.id].runs.push(e.map((c: any) => ({ t: +c.t.toFixed(2), dur: +c.dur.toFixed(2), bass: c.bass, notes: c.notes, tonic: c.tonic, scale: c.scale, job: c.job })));
  }
}
writeFileSync(out, JSON.stringify(res));
