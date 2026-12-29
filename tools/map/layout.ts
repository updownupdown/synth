/**
 * Lays out the map so that neighbours sound alike (land/alike.ts). Run it again after the songs change much:
 *   npx vite-node tools/map/layout.ts          writes src/land/layout.json
 *   npx vite-node tools/map/layout.ts check    only measures the map as it is
 *   npx vite-node tools/map/layout.ts 8 4 out.json    eight tries from the fifth on, written elsewhere
 * When it moves places, keep the old file as the next layout-N.json and raise MAP in land/places.ts, so that
 * spots people saved find their way.
 *
 * Worlds, movements and songs all lie where their sound belongs. The rules besides that: nothing lies on top of
 * another, worlds keep some distance, a movement stays in the country of its world, and the whole sheet is used.
 */
import { writeFileSync } from 'node:fs';
import { mulberry } from '../../src/audio/core/model';
import { SONG_STUDIES } from '../../src/audio/studies';
import { WORLDS } from '../../src/audio/worlds';
import { apartIn, KIN, traitsOf, type Kin } from '../../src/land/alike';
import { BOX, MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS } from '../../src/land/places';

const songs = SONG_STUDIES.map((s) => s.song), S = songs.length, W = WORLDS.length, ids = songs.map((s) => s.id);
const FAR = songs.map((a) => songs.map((b) => apartIn(a, b)));
/** Songs, then the worlds, then their other movements. Each is a mix of songs. */
const moves = WORLDS.flatMap((w, wi) => w.recipes.slice(1).map((r) => ({ wi, id: `${w.id}/${r.id}`, name: r.name, blend: r.blend })));
const mixes = [...ids.map((id) => ({ [id]: 1 }) as Record<string, number>), ...WORLDS.map((w) => w.recipes[0].blend), ...moves.map((m) => m.blend)].map((b) => { const e = Object.entries(b).map(([id, v]): [number, number] => [ids.indexOf(id), v]).filter(([i]) => i >= 0), s = e.reduce((a, [, v]) => a + v, 0); return e.map(([i, v]): [number, number] => [i, v / s]); });
const N = mixes.length, across = (a: Array<[number, number]>, b: Array<[number, number]>) => a.reduce((s, [i, v]) => s + b.reduce((t, [j, w]) => t + v * w * FAR[i][j], 0), 0), own = mixes.map((m) => across(m, m));
/** How unlike any two of them sound. */
const D = mixes.map((a, i) => mixes.map((b, j) => (i === j ? 0 : Math.max(0.02, across(a, b) - (own[i] + own[j]) / 2))));
const names = [...SONG_STUDIES.map((s) => s.title), ...WORLDS.map((w) => w.name), ...moves.map((m) => m.name)];
const isWorld = (i: number) => i >= S && i < S + W, homeOf = (i: number) => (i >= S + W ? S + moves[i - S - W].wi : -1);

/** How far every song is from what a world stands for, all its movements taken together, over what the best world for it would be. */
const whole = WORLDS.map((w) => { const all: Array<[number, number]> = []; for (const r of w.recipes) { const s = Object.values(r.blend).reduce((a, b) => a + b, 0); for (const [id, v] of Object.entries(r.blend)) all.push([ids.indexOf(id), v / s / w.recipes.length]); } return all; });
/** What the name of a world promises. A song without it belongs somewhere else. */
const PROMISE: Record<string, Kin> = { 'cathedral-strings': 'bowed', 'orbital-steelpan': 'pan', 'midnight-felt': 'piano', 'tape-clarinet': 'blown', 'shadowed-vault': 'voices', 'minimalist-organ': 'pipes', 'dusty-salon': 'piano' };
const STRAY = songs.map((s, i) => { const c = whole.map((m, w) => { const k = PROMISE[WORLDS[w].id]; return across([[i, 1]], m) - across(m, m) / 2 + (k && traitsOf(s).kin[KIN.indexOf(k)] < 0.08 ? 0.12 : 0); }), low = Math.min(...c); return c.map((v) => v - low); });

const SCALE = 780, REACH = 92;
function mark(x: Float64Array, y: Float64Array) {
  let near = 0, much = 0, shape = 0, broken = 0, abroad = 0;
  const people = new Array<number>(W).fill(0);
  for (let i = 0; i < N; i++) {
    const wall = Math.max(0, BOX.x0 + (isWorld(i) ? 74 : 18) - x[i], x[i] - BOX.x1 + (isWorld(i) ? 74 : 18)) + Math.max(0, BOX.y0 + (isWorld(i) ? 50 : 26) - y[i], y[i] - BOX.y1 + (isWorld(i) ? 50 : 18));
    broken += wall / 5;
    for (let j = 0; j < i; j++) {
      const d = Math.hypot(x[i] - x[j], y[i] - y[j]), u = D[i][j], k = Math.exp(-((d / REACH) ** 2));
      near += k * u * u; much += k;
      const e = d - u * SCALE;
      shape += (e * e) / (u * SCALE + 60);
      const least = isWorld(i) && isWorld(j) ? 158 : i < S && j < S ? 41 : 33;
      if (d < least) broken += (least - d) / 7;
    }
    if (i < S) { let w = 0, d = 1e9; for (let k = 0; k < W; k++) { const q = Math.hypot(x[i] - x[S + k], y[i] - y[S + k]); if (q < d) { d = q; w = k; } } abroad += STRAY[i][w]; people[w]++; broken += Math.max(0, d - 125) / 20; }
    const h = homeOf(i);
    if (h >= 0) { const d = Math.hypot(x[i] - x[h], y[i] - y[h]); for (let k = S; k < S + W; k++) if (k !== h) broken += Math.max(0, d + 14 - Math.hypot(x[i] - x[k], y[i] - y[k])) / 10; }
  }
  for (const cx of [BOX.x0 + 70, (BOX.x0 + BOX.x1) / 2, BOX.x1 - 70]) for (const cy of [BOX.y0 + 60, BOX.y1 - 60]) { let d = 1e9; for (let i = S; i < S + W; i++) d = Math.min(d, Math.hypot(x[i] - cx, y[i] - cy)); broken += Math.max(0, d - 120) / 25; }
  for (const n of people) broken += Math.max(0, 2 - n) + Math.max(0, n - 6) * 0.3;
  const r = { near: Math.sqrt(near / much), shape: shape / (N * (N - 1) / 2), abroad, broken };
  return { ...r, total: r.near * 60 + r.shape * 0.09 + abroad * 2.6 + broken };
}
type Map = { x: Float64Array; y: Float64Array };
/** For every song, how unlike its three nearest are on the map, and the best any map could do. */
const around = (m: Map) => { let a = 0, b = 0, all = 0; for (let i = 0; i < S; i++) { const o = ids.map((_, j) => j).filter((j) => j !== i), l = [...o].sort((p, q) => Math.hypot(m.x[p] - m.x[i], m.y[p] - m.y[i]) - Math.hypot(m.x[q] - m.x[i], m.y[q] - m.y[i])).slice(0, 3), t = [...o].sort((p, q) => D[i][p] - D[i][q]).slice(0, 3); a += l.reduce((s, j) => s + D[i][j], 0) / 3; b += t.reduce((s, j) => s + D[i][j], 0) / 3; all += o.reduce((s, j) => s + D[i][j], 0) / o.length; } return [a / S, b / S, all / S]; };
const show = (n: string, m: Map) => { const k = mark(m.x, m.y), a = around(m); console.log(n.padEnd(8), `a song and its three nearest ${a[0].toFixed(3)} apart (best possible ${a[1].toFixed(3)}, by chance ${a[2].toFixed(3)}), songs out of their world ${k.abroad.toFixed(2)}, broken ${k.broken.toFixed(2)}, total ${k.total.toFixed(2)}`); };

const spots = [...SONG_SPOTS, ...WORLD_SPOTS, ...MOVE_SPOTS.filter((m) => m.index)], start: Map = { x: Float64Array.from(spots.map((s) => s.x)), y: Float64Array.from(spots.map((s) => s.y)) };
show('now', start);
let best = start;
if (process.argv[2] !== 'check') {
  let high = Infinity;
  const from = Number(process.argv[3] ?? 0);
  for (let run = from; run < from + Number(process.argv[2] ?? 6); run++) {
    const rnd = mulberry(29 + run * 97), T = 60000, m: Map = run % 2 ? { x: start.x.slice(), y: start.y.slice() } : { x: Float64Array.from({ length: N }, () => BOX.x0 + 40 + rnd() * (BOX.x1 - BOX.x0 - 80)), y: Float64Array.from({ length: N }, () => BOX.y0 + 40 + rnd() * (BOX.y1 - BOX.y0 - 80)) };
    let sc = mark(m.x, m.y).total;
    for (let n = 0; n < T; n++) {
      const heat = 1 - n / T, temp = 1.4 * heat ** 3 + 0.002, i = Math.floor(rnd() * N), j = Math.floor(rnd() * N), u = rnd(), ox = m.x[i], oy = m.y[i], px = m.x[j], py = m.y[j];
      if (u < 0.22 && i !== j) { m.x[i] = px; m.y[i] = py; m.x[j] = ox; m.y[j] = oy; }
      else if (u < 0.4 && i !== j) { m.x[i] = px + (rnd() - 0.5) * 110; m.y[i] = py + (rnd() - 0.5) * 110; } // beside another
      else { const z = 8 + 240 * heat; m.x[i] += (rnd() - 0.5) * z; m.y[i] += (rnd() - 0.5) * z; }
      const t = mark(m.x, m.y).total;
      if (t < sc || rnd() < Math.exp((sc - t) / temp)) sc = t; else { m.x[i] = ox; m.y[i] = oy; if (i !== j) { m.x[j] = px; m.y[j] = py; } }
    }
    show(`run ${run + 1}`, m);
    if (sc < high) { high = sc; best = m; }
  }
  const at = (i: number) => [Math.round(best.x[i]), Math.round(best.y[i])];
  const out = { worlds: Object.fromEntries(WORLDS.map((w, i) => [w.id, at(S + i)])), moves: Object.fromEntries(moves.map((q, i) => [q.id, at(S + W + i)])), songs: Object.fromEntries(ids.map((id, i) => [id, at(i)])) };
  writeFileSync(process.argv[4] ?? 'src/land/layout.json', JSON.stringify(out).replace(/("[^"]+":\[[^\]]+\],?)/g, '\n  $1').replace(/\}/g, '\n}') + '\n');
}
const dist = (i: number, j: number) => Math.hypot(best.x[i] - best.x[j], best.y[i] - best.y[j]);
for (let k = S; k < S + W; k++) {
  const l = ids.map((_, i) => i).filter((i) => WORLDS.every((_, q) => dist(i, k) <= dist(i, S + q)));
  console.log(`${names[k]} (${Math.round(best.x[k])}, ${Math.round(best.y[k])}): ${l.sort((a, b) => dist(a, k) - dist(b, k)).map((i) => names[i]).join(', ')}`);
}
const close: Array<[number, number, number]> = [];
for (let i = 0; i < S; i++) for (let j = 0; j < i; j++) if (dist(i, j) < 95) close.push([D[i][j], i, j]);
console.log('strangers side by side:', close.sort((a, b) => b[0] - a[0]).slice(0, 8).map(([d, i, j]) => `${names[i]} / ${names[j]} ${d.toFixed(2)}`).join('; '));
