/**
 * A tune for a whole round of harmonies, composed at once.
 *
 * In the piano pieces this app learns from, the tune is tied to the round: when the harmonies come
 * back, so does the tune, nearly note for note. A tune that is made up while the harmonies go by
 * never comes back, and an ear hears that as notes at random.
 *
 * Composed in two layers, as a person would:
 * 1. one note for the arrival of every harmony, chosen together for the whole round: sweet against
 *    the bass, mostly a step from the last one, rising to one summit and coming down to rest;
 * 2. a small rhythm between the arrivals, the same one again and again, that walks to the next one.
 *
 * Nothing here is stored: the same seed and the same round always give the same tune.
 */
import { mulberry } from './model';

export interface Stay { bass: number; notes: number[]; sec: number }
export interface Round { chords: Stay[]; scale: number[] }
/** `of` = which harmony of the round, `at` and `len` in parts of it. `rank` 0 = an arrival, 1 = on the way. */
export interface Sung { of: number; at: number; len: number; midi: number; rank: 0 | 1; loud: number }
export interface Range { lo: number; hi: number }

const mod = (a: number, n = 12): number => ((a % n) + n) % n;
/** How a note sits over the bass: thirds and sixths are sweet, a seventh leans, bare fifths and octaves are for arriving. */
const OVER = [1.1, 4, 1.3, 0, 0, 1.8, 3.5, 0.7, 0.25, 0.25, 0.5, 0.6];
/** Moving between arrivals, in semitones. */
const GO = [0.55, 0, 0, 0.6, 0.7, 1.5, 3, 2.2, 3, 3.2, 4, 5, 2.8];
/** Rhythms within one harmony, in sixteenths of it: the arrival first, then what leads on. */
const CELLS: number[][] = [[0, 8, 12], [0, 6, 8, 12], [0, 8, 10, 12], [0, 4, 8, 12], [0, 6, 12, 14], [0, 10, 12, 14], [2, 6, 8, 12], [0, 8, 12, 14]];

interface Bar { of: number; from: number; to: number; stay: Stay; close: boolean }

/** Long harmonies are walked through in several bars, so the tune never stands still for long. */
function bars(round: Round, bar: number): Bar[] {
  const out: Bar[] = [];
  round.chords.forEach((stay, of) => {
    const last = of === round.chords.length - 1;
    const n = Math.max(1, Math.round(stay.sec / bar));
    // the last harmony is where it comes to rest: only its first bar is sung
    for (let i = 0; i < n; i++) if (!last || i === 0) out.push({ of, from: i / n, to: (i + 1) / n, stay, close: last });
  });
  return out;
}

/** One note for every bar, the cheapest way through all of them together. */
function frame(b: Bar[], { lo, hi }: Range, rnd: () => number): number[] {
  const n = b.length, peak = 0.5 + 0.25 * rnd();
  const pitches = b.map((x, i) => {
    const pcs = new Set([x.stay.bass, ...x.stay.notes].map((v) => mod(v)));
    const home = i === n - 1, out: Array<{ m: number; cost: number }> = [];
    for (let m = lo; m <= hi; m++) {
      if (!pcs.has(mod(m))) continue;
      const over = mod(m - x.stay.bass);
      const k = n > 1 ? i / (n - 1) : 0;
      const arch = k < peak ? 0.35 + 0.55 * (k / peak) : 0.9 - 0.75 * ((k - peak) / (1 - peak));
      out.push({ m, cost: (home ? [0, 9, 9, 0.2, 0.2, 9, 9, 0.3, 4, 4, 9, 9][over] : OVER[over]) + 0.14 * Math.abs(m - (lo + arch * (hi - lo))) + rnd() * 1.1 });
    }
    return out.length ? out : [{ m: Math.round((lo + hi) / 2), cost: 0 }];
  });
  // each state remembers the two last notes, so that three alike in a row can be told apart
  let states = new Map<string, { cost: number; path: number[] }>();
  for (const p of pitches[0]) states.set(`${p.m}`, { cost: p.cost, path: [p.m] });
  for (let i = 1; i < n; i++) {
    const next = new Map<string, { cost: number; path: number[] }>();
    const bassMove = mod(b[i].stay.bass - b[i - 1].stay.bass + 6) - 6;
    for (const s of states.values()) for (const p of pitches[i]) {
      const a = s.path[s.path.length - 1], z = s.path[s.path.length - 2], move = p.m - a, far = Math.abs(move);
      let c = s.cost + p.cost + (GO[far] ?? 6);
      if (bassMove === 0 && z === p.m) c += 1.1; // nor swing between two notes
      if (bassMove === 0 && move === 0) c += 1.2; // the bass stays, so the tune should not
      if (move !== 0 && bassMove !== 0 && [0, 7].includes(mod(p.m - b[i].stay.bass)) && mod(p.m - b[i].stay.bass) === mod(a - b[i - 1].stay.bass)) c += 4; // hollow: both hands move alike
      if (move * bassMove < 0) c -= 0.25; // hands moving apart or together
      if (z !== undefined && a === z && move === 0) c += 3;
      if (z !== undefined && Math.abs(a - z) > 4 && move * (a - z) >= 0) c += 1.5; // after a leap it turns back
      const key = `${a},${p.m}`, old = next.get(key);
      if (!old || c < old.cost) next.set(key, { cost: c, path: [...s.path, p.m] });
    }
    states = next;
  }
  return [...states.values()].reduce((x, y) => (y.cost < x.cost ? y : x)).path;
}

/** The notes on the way from one arrival to the next: small steps, no slide in semitones, the last one next door. */
function way(from: number, to: number, count: number, steps: number[], tones: Set<number>, shape: number[] | null, rnd: () => number): number[] {
  if (!count) return [];
  const pool = steps.filter((m) => m >= Math.min(from, to) - 5 && m <= Math.max(from, to) + 5);
  let best: number[] = [], most = Infinity;
  const walk = (got: number[], cost: number) => {
    if (cost >= most) return;
    const here = got.length ? got[got.length - 1] : from;
    if (got.length === count) {
      const d = Math.abs(to - here), before = got.length > 1 ? got[got.length - 2] : from;
      cost += d === 0 ? 1.5 : d <= 2 ? 0 : d <= 4 ? 0.7 : 2.5;
      if (Math.abs(here - before) === 1 && to - here === here - before) cost += 2.5;
      cost += rnd() * 0.3;
      if (cost < most) { most = cost; best = got; }
      return;
    }
    const i = got.length, before = i > 1 ? got[i - 2] : i === 1 ? from : null;
    for (const m of pool) {
      const d = m - here, far = Math.abs(d);
      if (far > 9) continue;
      let c = far === 0 ? 0.9 : far <= 2 ? 0.1 : far <= 4 ? 0.35 : far <= 5 ? 0.9 : 1.6;
      if (!tones.has(mod(m)) && (far > 2 || i === 0)) c += 1.1; // a passing note is reached by step
      if (i && !tones.has(mod(here)) && far > 2) c += 1.6; // and left by step
      if (before !== null && far === 1 && d === here - before) c += 2.5;
      if (before !== null && Math.abs(here - before) > 4 && d * (here - before) > 0) c += 1;
      if (before !== null && m === before) c += 0.6;
      if (shape) c += 0.45 * Math.abs(Math.sign(d) - Math.sign(shape[i])) + 0.1 * Math.abs(d - shape[i]); // the same gesture again
      walk([...got, m], cost + c);
    }
  };
  walk([], 0);
  return best;
}

const known = new Map<string, Sung[]>();
/** `bar` = about how many seconds lie between two arrivals; `bare` = nothing else is heard, so a breath may not become a hole. */
export function tuneFor(round: Round, seed: number, range: Range, bar = 4, bare = false): Sung[] {
  const key = `${seed}|${range.lo}|${range.hi}|${bar}|${bare}|${round.chords.map((c) => `${c.bass}:${c.notes.join()}:${c.sec.toFixed(1)}`).join(' ')}`;
  const have = known.get(key);
  if (have) return have;
  const rnd = mulberry(seed);
  const b = bars(round, bar), top = frame(b, range, rnd), out: Sung[] = [];
  const one = CELLS[(rnd() * CELLS.length) | 0], other = CELLS[(rnd() * CELLS.length) | 0];
  // said, answered, said again, and a breath: every fourth bar only arrives
  const cells = b.map((x, i) => (x.close || i === b.length - 1 ? [0] : i % 4 === 3 ? (bare ? [0, 8] : [0]) : i % 4 === 1 ? other : one));
  const shapes = new Map<number[], number[]>();
  b.forEach((x, i) => {
    const cell = cells[i], span = x.to - x.from, tones = new Set([x.stay.bass, ...x.stay.notes].map((v) => mod(v)));
    const scale = new Set(round.scale.map((v) => mod(v)));
    // where the harmony has a note from outside the scale, it takes its neighbour's place
    for (const t of tones) if (!scale.has(t)) { for (const d of [1, 11]) if (!tones.has(mod(t + d))) scale.delete(mod(t + d)); scale.add(t); }
    const steps: number[] = [];
    for (let m = range.lo - 4; m <= range.hi + 3; m++) if (scale.has(mod(m))) steps.push(m);
    const to = top[i + 1] ?? top[i], mid = way(top[i], to, cell.length - 1, steps, tones, shapes.get(cell) ?? null, rnd);
    if (!shapes.has(cell) && mid.length) shapes.set(cell, mid.map((m, k) => m - (k ? mid[k - 1] : top[i])));
    [top[i], ...mid].forEach((midi, k) => {
      const at = cell[k] / 16, end = k + 1 < cell.length ? cell[k + 1] / 16 : 1;
      out.push({ of: x.of, at: x.from + at * span, len: (end - at) * span * (x.close ? 1 : 1.05), midi, rank: k ? 1 : 0, loud: k ? 0.8 : 1 });
    });
  });
  if (known.size > 60) known.clear();
  known.set(key, out);
  return out;
}
