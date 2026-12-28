/**
 * Lays out the map from what the songs are made of. Run it again after the songs change:
 *   npx vite-node tools/map/layout.ts          writes src/land/layout.json
 *   npx vite-node tools/map/layout.ts check    only measures the map as it is
 *   npx vite-node tools/map/layout.ts 2 4 out.json    two tries from the fifth on, written elsewhere
 *
 * It wants three things. From anywhere, a short way should lead to many instruments. Any two instruments
 * should meet somewhere. And a song stays with its world, clear of its neighbours, near songs in a related key.
 */
import { writeFileSync } from 'node:fs';
import { momentOf } from '../../src/audio/core/conductor';
import { mulberry } from '../../src/audio/core/model';
import { DEFAULT_PARAMS } from '../../src/audio/params';
import { paramsOf, VOICE_KEYS } from '../../src/audio/shape';
import { SONG_STUDIES } from '../../src/audio/studies';
import { WORLDS } from '../../src/audio/worlds';
import layout from '../../src/land/layout.json';
import { BOX, HOMES, pull } from '../../src/land/places';

type P = [number, number];
const V = VOICE_KEYS.length, S = SONG_STUDIES.length, W = WORLDS.length, ids = SONG_STUDIES.map((s) => s.song.id);
const SPAN = 48, FULL = 0.8, amp = (v: number) => (v > 0 ? 10 ** (((v - FULL) * SPAN) / 20) : 0);
/** How loud each instrument is in each song, over the whole of it. */
const LOUD = SONG_STUDIES.map(({ song }) => {
  const all = song.scenes.reduce((a, c) => a + c.dur, 0), p = song.scenes.map((_, i) => paramsOf(momentOf(song, i), DEFAULT_PARAMS));
  return VOICE_KEYS.map((k) => p.reduce((a, q, i) => a + (song.scenes[i].dur / all) * amp(q[k]), 0));
});
const TONIC = SONG_STUDIES.map(({ song: { harmony: h } }) => (h.tonic + (h.scale.includes(3) ? 3 : 0)) % 12); // of the major key with the same notes, roughly
const fifths = (a: number, b: number) => { const d = (((a - b) * 7) % 12 + 12) % 12; return Math.min(d, 12 - d); };
/** The world a song belongs to: the one whose movements use it most, or else the one it lay in. */
const OWN = ids.map((id, i) => {
  const use = WORLDS.map((w) => w.recipes.reduce((a, r) => a + (r.blend[id] ?? 0), 0)), most = Math.max(...use);
  if (most > 0) return use.indexOf(most);
  const p = layout.songs[id as keyof typeof layout.songs] as P | undefined ?? [420, 370 + i], d = HOMES.map((h) => Math.hypot(h[0] - p[0], h[1] - p[1]));
  return d.indexOf(Math.min(...d));
});
const MOVES = WORLDS.flatMap((w, wi) => w.recipes.map((r, k) => ({ wi, k, parts: Object.entries(r.blend).map(([id, v]) => [ids.indexOf(id), v] as P), extra: VOICE_KEYS.map((key) => r.with?.[key] ?? 0) })));

const STEP = 38, GRID: P[] = [];
for (let x = BOX.x0 + 10; x < BOX.x1; x += STEP) for (let y = BOX.y0 + 10; y < BOX.y1; y += STEP) GRID.push([x, y]);
const NEAR = GRID.map((g, i) => GRID.flatMap((h, j) => (i !== j && Math.hypot(g[0] - h[0], g[1] - h[1]) < 112 ? [j] : [])));

interface Map { songs: P[]; homes: P[] }
interface Marks { heard: number; near: number; met: number; keys: number; broken: number; total: number }
const lev = new Float64Array(GRID.length * V), land = new Uint8Array(GRID.length);
function mark(m: Map): Marks {
  const at = MOVES.map((q): P => {
    const h = m.homes[q.wi];
    if (!q.k) return h;
    let x = 0, y = 0, s = 0;
    for (const [i, w] of q.parts) { x += w * m.songs[i][0]; y += w * m.songs[i][1]; s += w; }
    return [(x / s) * 0.45 + h[0] * 0.55, (y / s) * 0.45 + h[1] * 0.55];
  });
  const mix = new Float64Array(S);
  let heard = 0, spots = 0;
  for (let g = 0; g < GRID.length; g++) {
    const [x, y] = GRID[g];
    mix.fill(0);
    let sum = 0, close = 1e9;
    for (let i = 0; i < S; i++) { const d2 = (m.songs[i][0] - x) ** 2 + (m.songs[i][1] - y) ** 2, w = pull(d2); mix[i] = w; sum += w; if (d2 < close) close = d2; }
    const w2 = at.map((p) => pull((p[0] - x) ** 2 + (p[1] - y) ** 2));
    w2.forEach((w, k) => { sum += w; for (const [i, v] of MOVES[k].parts) mix[i] += v * w; });
    const top: number[] = [];
    for (let i = 0; i < S; i++) { if (top.length < 4 || mix[i] > mix[top[3]]) { top.push(i); top.sort((a, b) => mix[b] - mix[a]); top.length = Math.min(4, top.length); } }
    const all = top.reduce((a, i) => a + mix[i], 0);
    let loud = 0;
    const o = g * V;
    for (let v = 0; v < V; v++) { let a = 0; for (const i of top) a += (mix[i] / all) * LOUD[i][v]; lev[o + v] = a; if (a > loud) loud = a; }
    for (let v = 0; v < V; v++) lev[o + v] = Math.max(0, FULL + (20 * Math.log10(lev[o + v] / loud + 1e-9)) / SPAN);
    w2.forEach((w, k) => { const s = w / sum; if (s > 0.12) MOVES[k].extra.forEach((e, v) => { if (e) lev[o + v] = Math.max(lev[o + v], e * Math.min(1, s * 1.6)); }); });
    land[g] = close < 62 * 62 ? 1 : 0;
    if (!land[g]) continue;
    spots++;
    for (let v = 0; v < V; v++) heard += Math.min(1, Math.max(0, (lev[o + v] - 0.4) / 0.2));
  }
  let near = 0;
  const pair = new Float64Array(V * V);
  for (let g = 0; g < GRID.length; g++) {
    if (!land[g]) continue;
    for (let v = 0; v < V; v++) { let b = lev[g * V + v]; for (const j of NEAR[g]) if (land[j] && lev[j * V + v] > b) b = lev[j * V + v]; near += Math.min(1, Math.max(0, (b - 0.4) / 0.2)); }
    for (let a = 0; a < V; a++) for (let b = 0; b < a; b++) { const q = Math.min(lev[g * V + a], lev[g * V + b]); if (q > pair[a * V + b]) pair[a * V + b] = q; }
  }
  let met = 0;
  for (let a = 0; a < V; a++) for (let b = 0; b < a; b++) met += Math.min(1, Math.max(0, (pair[a * V + b] - 0.25) / 0.35));
  let broken = 0, keys = 0;
  for (let i = 0; i < S; i++) {
    const p = m.songs[i], h = m.homes[OWN[i]], d = Math.hypot(p[0] - h[0], p[1] - h[1]);
    broken += Math.max(0, d - 92) / 20 + Math.max(0, BOX.x0 + 18 - p[0], p[0] - BOX.x1 + 18, BOX.y0 + 26 - p[1], p[1] - BOX.y1 + 18) / 6 + Math.max(0, 27 - d) / 8;
    for (let k = 0; k < W; k++) if (k !== OWN[i]) broken += Math.max(0, d + 14 - Math.hypot(p[0] - m.homes[k][0], p[1] - m.homes[k][1])) / 14;
    for (let j = 0; j < i; j++) { const q = Math.hypot(p[0] - m.songs[j][0], p[1] - m.songs[j][1]); if (q < 40) broken += (40 - q) / 8; if (q < 90) keys += (1 - q / 90) * fifths(TONIC[i], TONIC[j]); }
  }
  // a movement lies in its own world's country
  MOVES.forEach((q, n) => { if (q.k) for (let k = 0; k < W; k++) if (k !== q.wi) broken += Math.max(0, Math.hypot(at[n][0] - m.homes[q.wi][0], at[n][1] - m.homes[q.wi][1]) + 12 - Math.hypot(at[n][0] - m.homes[k][0], at[n][1] - m.homes[k][1])) / 14; });
  // the whole sheet is used: every corner has a world not far away
  for (const x of [BOX.x0 + 90, (BOX.x0 + BOX.x1) / 2, BOX.x1 - 90]) for (const y of [BOX.y0 + 80, BOX.y1 - 80]) broken += Math.max(0, Math.min(...m.homes.map((h) => Math.hypot(h[0] - x, h[1] - y))) - 105) / 30;
  for (let i = 0; i < W; i++) {
    const h = m.homes[i];
    broken += Math.max(0, BOX.x0 + 74 - h[0], h[0] - BOX.x1 + 74, BOX.y0 + 62 - h[1], h[1] - BOX.y1 + 62) / 6;
    for (let j = 0; j < i; j++) broken += Math.max(0, 176 - Math.hypot(h[0] - m.homes[j][0], (h[1] - m.homes[j][1]) * 1.05)) / 7;
  }
  const r = { heard: heard / Math.max(1, spots), near: near / Math.max(1, spots), met: met / 45, keys: keys / S, broken };
  return { ...r, total: r.heard * 0.5 + r.near * 1.6 + r.met * 9 - r.keys * 0.35 - broken * 1.2 };
}
const show = (n: string, k: Marks) => console.log(n.padEnd(8), `clear at a spot ${k.heard.toFixed(2)}, within a short way ${k.near.toFixed(2)} of ${V}, pairs that meet ${(k.met * 100).toFixed(0)}%, keys apart ${k.keys.toFixed(2)}, broken ${k.broken.toFixed(2)}, total ${k.total.toFixed(2)}`);

const start: Map = { songs: ids.map((id, i) => (layout.songs[id as keyof typeof layout.songs] as P | undefined) ?? [HOMES[OWN[i]][0] + 40, HOMES[OWN[i]][1] + 40]), homes: HOMES.map((h) => [...h] as P) };
show('now', mark(start));
if (process.argv[2] !== 'check') {
  let champion = start, high = mark(start).total;
  const from = Number(process.argv[3] ?? 0);
  for (let run = from; run < from + Number(process.argv[2] ?? 4); run++) {
    const rnd = mulberry(11 + run * 97), N = 26000;
    let cur: Map = { songs: start.songs.map((p) => [...p] as P), homes: start.homes.map((p) => [...p] as P) }, sc = mark(cur).total;
    for (let n = 0; n < N; n++) {
      const heat = 1 - n / N, temp = 0.9 * heat * heat + 0.004, next: Map = { songs: cur.songs.slice(), homes: cur.homes.slice() }, u = rnd();
      const shift = (w: number, dx: number, dy: number) => { next.homes[w] = [next.homes[w][0] + dx, next.homes[w][1] + dy]; next.songs = next.songs.map((p, i) => (OWN[i] === w ? [p[0] + dx, p[1] + dy] : p)); };
      if (u < 0.05 * heat) { const a = Math.floor(rnd() * W), b = Math.floor(rnd() * W), [p, q] = [next.homes[a], next.homes[b]]; shift(a, q[0] - p[0], q[1] - p[1]); if (a !== b) shift(b, p[0] - q[0], p[1] - q[1]); }
      else if (u < 0.17) shift(Math.floor(rnd() * W), (rnd() - 0.5) * (12 + 90 * heat), (rnd() - 0.5) * (12 + 90 * heat));
      else if (u < 0.3) { const i = Math.floor(rnd() * S), l = ids.map((_, j) => j).filter((j) => OWN[j] === OWN[i]), j = l[Math.floor(rnd() * l.length)]; [next.songs[i], next.songs[j]] = [next.songs[j], next.songs[i]]; }
      else if (u < 0.36) { const w = Math.floor(rnd() * W), a = rnd() * 6.3, h = next.homes[w], c = Math.cos(a), s = Math.sin(a); next.songs = next.songs.map((p, i) => (OWN[i] === w ? [h[0] + (p[0] - h[0]) * c - (p[1] - h[1]) * s, h[1] + (p[0] - h[0]) * s + (p[1] - h[1]) * c] : p)); }
      else { const i = Math.floor(rnd() * S), z = 10 + 110 * heat, p = next.songs[i]; next.songs[i] = [p[0] + (rnd() - 0.5) * z, p[1] + (rnd() - 0.5) * z]; }
      const t = mark(next).total;
      if (t > sc || rnd() < Math.exp((t - sc) / temp)) { cur = next; sc = t; }
    }
    show(`run ${run + 1}`, mark(cur));
    if (sc > high) { high = sc; champion = cur; }
  }
  const r = (p: P): P => [Math.round(p[0]), Math.round(p[1])];
  const out = { worlds: Object.fromEntries(WORLDS.map((w, i) => [w.id, r(champion.homes[i])])), songs: Object.fromEntries(ids.map((id, i) => [id, r(champion.songs[i])])) };
  writeFileSync(process.argv[4] ?? 'src/land/layout.json', JSON.stringify(out).replace(/("[^"]+":\[[^\]]+\],?)/g, '\n  $1').replace(/\}/g, '\n}') + '\n');
  show('written', mark({ songs: champion.songs.map(r), homes: champion.homes.map(r) }));
}
