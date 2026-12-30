/**
 * What grows and stands on the land. It comes in groups, the way it does outside: a copse with a tall tree or two and its young
 * around it, a house with its trees and a path, stones that lie together, and then open ground with nothing on it.
 * Everything has its place from the start and keeps it: it hangs on the seed of its stop, so it only moves when the evening itself is changed.
 */
import { WORLDS } from '../audio/worlds';

export type Kind = 'grass' | 'wheat' | 'reeds' | 'fern' | 'flowers' | 'shrub' | 'stone' | 'log' | 'stump' | 'mushrooms'
  | 'sapling' | 'oak' | 'elm' | 'birch' | 'olive' | 'umbrella' | 'pine' | 'scots' | 'cypress' | 'poplar' | 'willow' | 'palm' | 'bare' | 'snag'
  | 'house' | 'barn' | 'chapel' | 'windmill' | 'tower' | 'dome' | 'ruin' | 'stones' | 'dolmen' | 'fence' | 'dyke' | 'hay' | 'lamp' | 'post' | 'boat' | 'pool' | 'path'
  | 'sheep' | 'deer' | 'heron';
/** `t` is the moment of the evening its group stands at, `dx` how far beside that it stands, in its hill's own units; `hill` 0 is the nearest. `wide` is the group's width in seconds. */
export interface Thing { key: string; t: number; dx: number; hill: number; kind: Kind; size: number; seed: number; wide: number }

/** How large things are on the hills, near to far, and how many of their units go by in a second on the nearest. */
export const SCALE = [1, 0.66, 0.46];
const PACE = 11;
/** The most a group reaches to each side. */
export const REACH = 95;

/** One thing of a group. */
type Part = [Kind, number, number];
/** The trees of a world, first the one that leads; what grows at their feet and out in the open; the rare sights, and who may be seen there. */
interface Kit { tree: Kind[]; under: Kind[]; open: Kind[]; sight: Sight[]; alive?: Kind }
type Sight = 'home' | 'farm' | 'chapel' | 'water' | 'stones' | 'ruin' | 'mill' | 'tower' | 'dome' | 'lamp' | 'dolmen';
const KITS: Record<string, Kit> = {
  'cathedral-strings': { tree: ['cypress', 'umbrella', 'olive'], under: ['grass', 'shrub', 'shrub', 'stone'], open: ['grass', 'stone', 'flowers'], sight: ['chapel', 'home', 'home', 'ruin'] },
  'orbital-steelpan': { tree: ['palm', 'palm', 'poplar'], under: ['fern', 'grass', 'stone'], open: ['stone', 'grass'], sight: ['water', 'dome', 'water', 'stones'], alive: 'heron' },
  'midnight-felt': { tree: ['pine', 'pine', 'birch', 'scots'], under: ['fern', 'stone', 'sapling', 'log'], open: ['grass', 'stone', 'stump'], sight: ['home', 'home', 'tower'], alive: 'deer' },
  'tape-clarinet': { tree: ['willow', 'birch', 'elm', 'bare'], under: ['reeds', 'fern', 'grass'], open: ['reeds', 'grass', 'reeds'], sight: ['water', 'water', 'home'], alive: 'heron' },
  'sunlit-memory': { tree: ['oak', 'elm', 'oak', 'poplar'], under: ['grass', 'shrub', 'flowers', 'fern'], open: ['flowers', 'wheat', 'grass'], sight: ['farm', 'home', 'mill'], alive: 'sheep' },
  'shadowed-vault': { tree: ['bare', 'scots', 'pine', 'snag'], under: ['fern', 'mushrooms', 'stone', 'log'], open: ['stone', 'grass', 'mushrooms'], sight: ['ruin', 'stones', 'dolmen', 'water'], alive: 'deer' },
  'minimalist-organ': { tree: ['poplar', 'poplar', 'cypress', 'birch'], under: ['grass', 'shrub', 'stone'], open: ['grass', 'stone'], sight: ['stones', 'tower', 'stones', 'home'] },
  'dusty-salon': { tree: ['oak', 'olive', 'bare', 'poplar'], under: ['shrub', 'grass', 'wheat'], open: ['wheat', 'wheat', 'grass'], sight: ['farm', 'lamp', 'mill', 'home'], alive: 'sheep' },
};
const KIT = WORLDS.map((w) => KITS[w.id]);

export const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };

/** The furthest a group moves to stand well. */
export const NUDGE = 4;
/** A group settles where the ground is most level close by. All of it has the same moment and width, so all of it goes the same way. */
export function settle(q: Thing, pitch: (voice: number, t: number) => number): Thing {
  let best = q.t, flat = Infinity;
  const half = Math.min(2.2, q.wide / 2);
  for (const d of [0, -1, 1, -2, 2, -3, 3, -NUDGE, NUDGE]) { const f = Math.abs(pitch(q.hill, q.t + d + half) - pitch(q.hill, q.t + d - half)) + Math.abs(d) * 0.05; if (f < flat) { flat = f; best = q.t + d; } }
  return { ...q, t: best };
}

type Dice = (k: number) => number;
const one = <T>(l: T[], u: number): T => l[Math.min(l.length - 1, Math.floor(u * l.length))];
/** Most often the first. */
const lead = <T>(l: T[], u: number): T => one(l, u ** 1.7);

/** A tall tree or two off the middle, smaller ones leaning in, and undergrowth at their feet. `n` is how many trees. */
function copse(kit: Kit, r: Dice, n: number, tall = 1): Part[] {
  const main = lead(kit.tree, r(1)), other = one(kit.tree, r(2)), out: Part[] = [], mid = (r(3) - 0.5) * 8;
  let left = mid, right = mid;
  for (let i = 0; i < n; i++) {
    const size = tall * (i === 0 ? 1.05 + 0.3 * r(4) : i === 1 && r(5) > 0.6 ? 0.9 + 0.2 * r(6) : 0.45 + 0.4 * r(10 + i)), step = (4.5 + 7.5 * r(20 + i)) * (0.6 + 0.5 * size) + (r(30 + i) > 0.82 ? 13 : 0);
    const a = i === 0 ? mid : r(40 + i) > 0.42 ? (right += step) : (left -= step);
    out.push([i > 1 && r(50 + i) > 0.86 ? 'sapling' : i && r(60 + i) > 0.72 ? other : main, a, size]);
  }
  for (let i = 0, k = Math.min(3, 1 + Math.floor(r(7) * (0.6 + n * 0.4))); i < k; i++) out.push([lead(kit.under, r(70 + i)), left - 7 + (right - left + 14) * r(80 + i), 0.6 + 0.4 * r(90 + i)]);
  return out;
}
/** A patch of one low plant, thick in the middle and thin at the edges, with now and then something else in it. */
function patch(kit: Kit, r: Dice): Part[] {
  const kind = lead(kit.open, r(1)), n = 1 + Math.floor(3.6 * r(2)), wide = 9 + 7 * n;
  return Array.from({ length: n }, (_, i): Part => { const u = r(10 + i) + r(20 + i) - 1; return [i && r(30 + i) > 0.8 ? one(kit.open, r(40 + i)) : kind, u * wide, (0.95 - 0.4 * Math.abs(u)) * (0.75 + 0.4 * r(50 + i))]; });
}
/** One large stone and smaller ones that came off it. */
const rocks = (r: Dice): Part[] => [['stone', 0, 1.1 + 0.5 * r(1)], ['stone', (r(2) > 0.5 ? 1 : -1) * (7 + 3 * r(3)), 0.55 + 0.3 * r(4)], ...(r(5) > 0.4 ? [['stone', (r(6) > 0.5 ? 1 : -1) * (12 + 6 * r(7)), 0.3 + 0.3 * r(8)] as Part] : []), ['grass', 5 - 10 * r(9), 0.6]];

/** The rare sights, each with what belongs to it. */
function sight(what: Sight, kit: Kit, r: Dice): Part[] {
  const side = r(1) > 0.5 ? 1 : -1, tree = lead(kit.tree, r(2)), near = (a: number): Part => [lead(kit.under, r(3 + a)), side * a, 0.6 + 0.3 * r(4 + a)];
  const trees = (a: number, n: number): Part[] => Array.from({ length: n }, (_, i): Part => [i > 1 ? 'sapling' : tree, side * (a + Math.sign(a) * i * (6 + 5 * r(10 + i))), i === 0 ? 1 + 0.25 * r(5) : 0.5 + 0.35 * r(20 + i)]);
  switch (what) {
    case 'home': return [...trees(-13 - 4 * r(6), 1 + Math.floor(2.6 * r(7))), ['house', 0, 0.95 + 0.15 * r(8)], ['path', side * -3, 1], ...(r(9) > 0.35 ? [['fence', side * (27 + 5 * r(11)), 0.8] as Part] : [near(17)]), ...(r(12) > 0.6 ? [[tree, side * (48 + 8 * r(13)), 0.7] as Part] : [])];
    case 'farm': return [['house', 0, 1], ['path', side * 2, 1], ['barn', side * -30, 0.9 + 0.2 * r(6)], ...trees(18, 1 + Math.floor(2 * r(7))), ['hay', side * (46 + 6 * r(8)), 0.9], ...(kit.alive && r(9) > 0.4 ? [[kit.alive, side * 64, 0.85], [kit.alive, side * (72 + 5 * r(11)), 0.8]] as Part[] : [['fence', side * -56, 0.8] as Part])];
    case 'chapel': return [...trees(-17, 2), ['chapel', 0, 1], ['path', side * -2, 1], ...trees(16 + 3 * r(6), 1), ['dyke', side * 36, 0.7]];
    case 'mill': return [['windmill', 0, 1.05], ['path', side, 1], ['hay', side * -16, 0.85], ['wheat', side * 14, 0.8], ['wheat', side * 23, 0.7], ['fence', side * -36, 0.75]];
    case 'tower': return [...trees(-10, 3), ['tower', 0, 0.95], ['stone', side * 9, 0.8], near(15)];
    case 'dome': return [['dome', 0, 1.05], ['path', side * -4, 1], ...trees(-25, 2), ['stone', side * 17, 0.7]];
    case 'water': return [['pool', 0, 1 + 0.3 * r(6)], ...trees(-21 - 4 * r(7), 1 + Math.floor(1.8 * r(8))), ['reeds', side * 15, 0.85], ['reeds', side * (20 + 4 * r(9)), 0.6], ...(kit.alive === 'heron' && r(11) > 0.35 ? [['heron', side * 4, 0.9] as Part] : r(12) > 0.5 ? [['boat', side * -3, 0.8] as Part] : [])];
    case 'stones': return [['stones', 0, 1 + 0.25 * r(6)], ...(r(7) > 0.5 ? [['stones', side * 31, 0.65] as Part] : []), ['stone', side * -18, 0.7], ['grass', side * 9, 0.7]];
    case 'dolmen': return [['dolmen', 0, 1.05], ['stone', side * 16, 0.8], ['snag', side * -20, 0.9], ['grass', side * -9, 0.7]];
    case 'ruin': return [['ruin', 0, 1.05], ['shrub', side * -15, 0.8], ...trees(-23, 1), ['stone', side * 23, 0.6]];
    case 'lamp': return [['lamp', 0, 1], ['path', side * 3, 0.9], ['dyke', side * -20, 0.75], ...(r(6) > 0.4 ? trees(-40, 1) : []), ['post', side * 13, 0.75]];
  }
}

/** Open ground between two groups in seconds, and how rare a sight is. */
const GAP = [18, 17, 16.5];

/** The longest stretch, on all hills together, with nothing taller than grass. A phone shows about 30 seconds. */
const LONELY = 15;
const LOW = new Set<Kind>(['grass', 'stone', 'path', 'flowers', 'mushrooms']);

/** Plants one stretch, from `from` to `to`: a group, then open ground, now short and now long. */
export function sow(group: string, seed: number, from: number, to: number, biome: (t: number) => number[]): Thing[] {
  const out: Thing[] = [];
  // a place belongs to one world or the other, more often to the stronger
  const kitAt = (t: number, u: number): Kit => { const w = biome(t); let i = 0; u *= w.reduce((a, q) => a + q * q, 0); while (i < w.length - 1 && (u -= w[i] * w[i]) > 0) i++; return KIT[i]; };
  /** Puts a group down from `t` on and says how many seconds it takes up. */
  const plant = (parts: Part[], t: number, hill: number, name: string, r: Dice): number => {
    const lo = Math.min(...parts.map((q) => q[1])) - 6, hi = Math.max(...parts.map((q) => q[1])) + 6, wide = ((hi - lo) * SCALE[hill]) / PACE, mid = (lo + hi) / 2;
    parts.forEach(([kind, dx, size], j) => out.push({ key: `${group}.${hill}.${name}.${j}`, t: t + wide / 2, dx: dx - mid, hill, kind, size, seed: r(200 + j), wide }));
    return wide;
  };
  for (let hill = 0; hill < 3; hill++) {
    const s0 = (seed % 9973) + hill * 131;
    let rare = 12 + 45 * hash(s0, 1);
    for (let n = 0, t = from + GAP[hill] * hash(s0, 2); t < to; n++) {
      const r: Dice = (k) => hash(s0 + n * 7.31, k), kit = kitAt(t, r(105)), what = r(104);
      let parts: Part[];
      if (hill < 2 && t - from > rare) { parts = sight(one(kit.sight, r(106)), kit, r); rare = t - from + 70 + 80 * r(107); }
      else if (what < (hill === 2 ? 0.46 : 0.38)) parts = copse(kit, r, 3 + Math.floor((hill === 2 ? 2.8 : 3.4) * r(108)), hill === 2 ? 0.9 : 1);
      else if (what < 0.56) parts = copse(kit, r, 1, 0.95);
      else if (what < 0.66) parts = rocks(r);
      else if (what < 0.72 && kit.alive && kit.alive !== 'heron' && hill < 2) parts = [[kit.alive, 0, 0.85], [kit.alive, 11 + 9 * r(109), 0.75], ...(r(110) > 0.5 ? [[kit.alive, -9 - 8 * r(111), 0.8] as Part] : []), ['grass', -4, 0.6]];
      else parts = patch(kit, r);
      const open = r(112);
      t += plant(parts, t, hill, `${n}`, r) + GAP[hill] * (0.25 + 0.9 * open + 2.1 * open ** 5);
    }
  }
  // where all hills happen to lie open at once, a tree or two stands in the middle distance
  const seen = out.filter((q) => !LOW.has(q.kind)).map((q) => ({ key: q.key, x: q.t + (q.dx * SCALE[q.hill]) / PACE })).sort((a, b) => a.x - b.x);
  for (let i = 1; i < seen.length && seen[i].x < to; i++) {
    const { key, x } = seen[i - 1], far = seen[i].x - x, r: Dice = (k) => hash((seed % 9973) + (Math.round(x * 10) % 9973), k);
    for (let k = 1, n = Math.floor(far / LONELY); k <= n; k++) { const t = x + (far * (k - 0.2 + 0.4 * r(120 + k))) / (n + 1), q: Dice = (j) => r(j + 300 * k); plant(copse(kitAt(t, q(105)), q, 1 + Math.floor(3 * q(108)), 0.95), t, q(113) > 0.4 ? 1 : 2, `f${key.slice(group.length + 1)}/${k}`, q); }
  }
  return out.sort((a, b) => a.t - b.t);
}
