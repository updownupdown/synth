/**
 * What grows and stands on the land. Everything has its place from the start and keeps it:
 * it hangs on the seed of its stop, so it only moves when the evening itself is changed.
 */
import { WORLDS } from '../audio/worlds';

export type Kind = 'grass' | 'wheat' | 'reeds' | 'shrub' | 'flowers' | 'stone' | 'round' | 'pine' | 'cypress' | 'poplar' | 'bare' | 'fern' | 'house' | 'chapel' | 'fence' | 'lamp' | 'stones' | 'pool' | 'mushrooms';
/** `t` is its moment of the evening, `hill` 0 the nearest. */
export interface Thing { key: string; t: number; hill: number; kind: Kind; size: number; seed: number; wide: number }

type Kit = { low: Kind[]; tree: Kind[]; rare: Kind[] };
const KITS: Record<string, Kit> = {
  'cathedral-strings': { low: ['grass', 'grass', 'shrub', 'stone'], tree: ['cypress', 'cypress', 'round'], rare: ['house', 'chapel'] },
  'orbital-steelpan': { low: ['stone', 'grass', 'fern'], tree: ['poplar', 'bare'], rare: ['pool', 'stones'] },
  'midnight-felt': { low: ['grass', 'stone', 'shrub'], tree: ['pine', 'pine', 'pine', 'bare'], rare: ['house', 'fence'] },
  'tape-clarinet': { low: ['reeds', 'reeds', 'grass', 'fern'], tree: ['round', 'bare', 'poplar'], rare: ['pool', 'fence'] },
  'sunlit-memory': { low: ['grass', 'flowers', 'wheat', 'shrub'], tree: ['round', 'round', 'poplar'], rare: ['fence', 'house'] },
  'shadowed-vault': { low: ['stone', 'fern', 'mushrooms'], tree: ['bare', 'pine'], rare: ['stones', 'pool'] },
  'minimalist-organ': { low: ['grass', 'stone', 'grass'], tree: ['poplar', 'poplar', 'cypress'], rare: ['stones', 'fence'] },
  'dusty-salon': { low: ['wheat', 'wheat', 'shrub', 'grass'], tree: ['round', 'bare'], rare: ['lamp', 'house'] },
};
const KIT = WORLDS.map((w) => KITS[w.id]);

export const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, s: number): number => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
const EVERY = [3.2, 2.5, 2.2];

/** The furthest a thing moves when it settles. */
export const NUDGE = 1.4;
/** A thing settles where the ground is most level close by. */
export function settle(q: Thing, pitch: (voice: number, t: number) => number): Thing {
  let best = q.t, flat = Infinity;
  for (const d of [0, -NUDGE / 2, NUDGE / 2, -NUDGE, NUDGE]) { const f = Math.abs(pitch(q.hill, q.t + d + q.wide / 2) - pitch(q.hill, q.t + d - q.wide / 2)) + Math.abs(d) * 0.08; if (f < flat) { flat = f; best = q.t + d; } }
  return { ...q, t: best };
}

/** Plants one stretch, from `from` to `to`. Groves and clearings take turns; a house or a pool is a rare sight. */
export function sow(group: string, seed: number, from: number, to: number, biome: (t: number) => number[]): Thing[] {
  const out: Thing[] = [];
  for (let hill = 0; hill < 3; hill++) {
    const s0 = (seed % 9973) + hill * 131;
    let rare = 14 + 40 * hash(s0, 1);
    for (let n = 0, t = from + EVERY[hill] * hash(s0, 2); t < to; n++, t += EVERY[hill] * (0.45 + 1.1 * hash(s0 + n, 3))) {
      const r = (k: number) => hash(s0 + n * 7.31, k), grove = noise((t - from) / 11, s0);
      if (r(4) > 0.2 + 0.75 * grove * grove) continue;
      // a place belongs to one world or the other, more often to the stronger
      const w = biome(t), sum = w.reduce((a, q) => a + q * q, 0);
      let u = r(5) * sum, i = 0;
      while (i < w.length - 1 && (u -= w[i] * w[i]) > 0) i++;
      const kit = KIT[i], pick = (l: Kind[]) => l[Math.floor(r(6) * l.length)];
      let kind: Kind, wide = 1.1;
      if (t - from > rare && hill < 2) { kind = pick(kit.rare); wide = 2.4; rare = t - from + 45 + 60 * r(7); } else kind = r(8) < 0.12 + 0.42 * grove ? pick(kit.tree) : pick(kit.low);
      out.push({ key: `${group}.${hill}.${n}`, t, hill, kind, size: 0.75 + 0.5 * r(9), seed: r(10), wide });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
