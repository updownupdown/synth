/**
 * Writes the music of a place between songs: which harmonies, for how long, and one tune over them.
 *
 * A song by itself plays the chords that were read from its recording. Between two songs there is no recording
 * to follow, and shuffling the chords of both only sounded odd. So here every chord has a job in a phrase that
 * goes somewhere: at home, a step away, leaning, home again. Theory says which chords can do which job and how
 * one leads to the next. The songs say how much of the time they spend on which chord, how long they stay, how
 * their bass likes to move and which chords they play in a way of their own (habits.json).
 *
 * It remembers what it has played. A phrase that comes round again keeps its beginning and finds a new end, every
 * third round goes to another corner of the key first, and what was heard lately costs more than what wasn't.
 *
 * Pure: the same task always gives the same music, however far it is written.
 */
import { mulberry, type Chord, type Layer } from './model';
import type { Aim } from './arc';

/** What is taken from a recording: shares and lengths, never an order of notes. Semitones above its key note. */
export interface Habits {
  /** Seconds a harmony lasts. */
  stay: number;
  /** Share of the time by root. */
  share: Record<string, number>;
  /** How the bass moves on, in semitones up. */
  move: Record<string, number>;
  /** Chords it plays in a way of its own. */
  own: Array<{ root: number; bass: number; notes: number[]; share: number }>;
  /** A few low notes that lead up to home and stay there, in bars. */
  figure?: Array<{ bass: number; bars: number }>;
}
export interface Span { at: number; end: number; aim: Aim; from: number; to: number; arrive: boolean; round: number; step: number }
/** One written note of a tune and who plays it. `at` in seconds from the beginning of its harmony. */
export interface Lead { by: string; at: number; midi: number; dur: number; loud: number }
export type Job = 'home' | 'away' | 'lean' | 'held';
export interface Written {
  t: number; dur: number; chord: Chord;
  /** What the chord does here. `held` = a note of the last chord hangs over and settles with the next one. */
  job: Job;
  /** The bass steps on toward the next chord shortly before it comes. */
  into?: { bass: number; sec: number };
  lead: string | null; line: Lead[];
}
/** Somebody who can have the tune, and the range it lies in. */
export interface Singer { id: string; lo: number; hi: number }
export interface Task {
  spans: Span[];
  scale: number[];
  tonic: number;
  songs: Array<{ habits: Habits; weight: number }>;
  /** Seconds of a bar: the clock that harmonies, figures and tune share. */
  bar: number;
  seed: number;
  /** Who sings over the others, and who has the tune while things are still. */
  voice?: Singer;
  hand?: Singer;
  /** Notes that somebody holds or repeats whatever the harmony is. */
  fixed?: number[];
  /** A piano strikes the chords: two notes a semitone apart would bite. */
  struck?: boolean;
  /** How much slower or faster than usual the listener wants it. */
  slow?: number;
}

const mod = (a: number, n = 12): number => ((a % n) + n) % n;
const apart = (a: number, b: number): number => Math.min(mod(a - b), mod(b - a));
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

/** A chord the key offers. */
export interface Color { chord: Chord; root: number; rich: number; bite: boolean; turned: boolean; share: number }

/**
 * Every chord of the key with a true fifth: plain, with a seventh or ninth, and standing on its third, which lets a bass walk.
 * A chord on a diminished fifth has no rest in it and is left out. `share` = how much the songs like it.
 */
export function palette(scale: number[], songs: Task['songs']): Color[] {
  const has = (n: number) => scale.includes(mod(n)), sum = songs.reduce((x, q) => x + q.weight, 0) || 1, out: Color[] = [], seen = new Set<string>();
  const share = (root: number) => songs.reduce((x, q) => x + (q.weight / sum) * (q.habits.share[root] ?? 0), 0) + 0.03;
  const add = (root: number, bass: number, notes: number[], s: number) => {
    const all = [...new Set([bass, ...notes].map((n) => mod(n)))], key = `${mod(bass)}:${all.map(String).sort().join()}`;
    if (seen.has(key)) { const c = out.find((q) => `${q.chord.bass}:${[q.chord.bass, ...q.chord.notes].map(String).sort().join()}` === key)!; c.share += s; return; }
    seen.add(key);
    out.push({ chord: { bass: mod(bass), notes: all.filter((n) => n !== mod(bass)) }, root: mod(root), rich: all.length - 3, bite: all.some((a) => all.some((b) => apart(a, b) === 1)), turned: mod(bass) !== mod(root), share: s });
  };
  for (const root of scale) for (const third of [3, 4]) {
    if (!has(root + third) || !has(root + 7) || (root === 8 && third === 3 && has(0))) continue; // in harmonic minor the sixth step could be minor too, and that is another world
    const s = share(root) / (has(root + 3) && has(root + 4) ? 2 : 1), triad = [root + third, root + 7];
    add(root, root, triad, s);
    if (has(root + 2)) add(root, root, [...triad, root + 2], s * 0.7);
    if (has(root + 10)) add(root, root, [...triad, root + 10], root === 0 ? s * 0.25 : s * 0.7); // home rests, and a seventh would lean away from it
    if (third === 4 && has(root + 11)) add(root, root, [...triad, root + 11], s * 0.5);
    add(root, root + third, [root, root + 7], s * 0.45);
  }
  if (has(2) && has(7)) add(0, 0, [2, 7], share(0) * 0.6); // home with its door open
  for (const { habits, weight } of songs) for (const o of habits.own) if ([o.bass, ...o.notes].every(has)) add(o.root, o.bass, o.notes, (weight / sum) * o.share);
  return out;
}

/** How strongly a chord wants to go home, by the distance of its root. */
const PULL = [0, 0.9, 0.72, 0.38, 0.42, 0.62, 0.8, 1, 0.5, 0.4, 0.9, 0.95];
const pullOf = (c: Color, centre: number): number => { const p = PULL[mod(c.root - centre)]; return p === 0 && c.turned ? 0.24 : p; };
/** What it costs a root to move so far up, other things being equal. */
const ROOTS = [3, 0.5, 0.15, 0.2, 0.2, 0, 1.8, 0.1, 0.2, 0.2, 0.1, 0.5];
/** What the bass line is doing in this phrase. */
type Gesture = 'down' | 'up' | 'fifths' | 'free';
const LINE: Record<Gesture, number[]> = {
  down: [0.9, 1.1, 1.1, 0.8, 0.8, 0.55, 1, 0.5, 0.4, 0.35, 0, 0],
  up: [0.9, 0, 0, 0.35, 0.4, 0.4, 1, 0.6, 0.8, 0.8, 1.1, 1.1],
  fifths: [1, 0.6, 0.6, 0.6, 0.6, 0, 1.2, 0.15, 0.6, 0.6, 0.6, 0.6],
  free: [0.6, 0.15, 0.1, 0.2, 0.2, 0.1, 0.8, 0.1, 0.2, 0.2, 0.1, 0.15],
};
/** Semitones the voices have to move from one chord to the next, each by the shortest way. */
export function moving(a: Chord, b: Chord): number {
  const x = [a.bass, ...a.notes], y = [b.bass, ...b.notes];
  return x.reduce((s, p) => s + Math.min(...y.map((q) => apart(p, q))), 0) + y.filter((q) => !x.some((p) => apart(p, q) <= 2)).length;
}

interface Slot { pull: number; bars: number; home?: boolean; lean?: boolean }
/** Nothing changes faster than this many seconds. */
const LEAST = 4.6;
/** A song may stand on one chord for a minute. Between songs, where a phrase has to be heard going somewhere, none is planned longer than this. */
const LONGEST = 16;
const PACE: Record<Aim, number> = { rest: 1.5, build: 1, hold: 1, high: 1.1, release: 1.3 };

/**
 * How a phrase is divided: how far from home each harmony should be, and for how many bars. `open`: the next phrase
 * begins at home, so this one ends on the chord that asks for it.
 */
export function shape(aim: Aim, bars: number, stay: number, bar: number, height: number, atHome: boolean, arrives: boolean, open: boolean): Slot[] {
  const least = Math.max(1, Math.ceil(LEAST / bar)), S = Math.max(least, stay * PACE[aim]), going = atHome && !arrives, most = clamp(Math.round(bars / S), 1, 9);
  // home and then home again would be one long chord: where there is room, something lies between them
  const n = !open && most === (going ? 1 : 2) && bars >= (most + 1) * least ? most + 1 : most;
  if (n === 1 || bars < 2 * least) return [{ pull: open ? 0.8 : 0, bars, home: !open, lean: open }];
  const want: number[] = [], w: number[] = [], start = going ? 0.4 : 0, far = 0.55 + 0.4 * height;
  if (aim === 'build') for (let k = 0; k < n; k++) { want.push(k === 0 ? start : start + (far - start) * (k / (n - 1))); w.push(1.2 - 0.4 * (k / (n - 1))); }
  else if (aim === 'hold' || aim === 'high') {
    // a question and its answer: they begin alike and end differently
    const h = n >= 4 ? Math.ceil(n / 2) : n;
    for (let k = 0; k < n; k++) { const j = k < h ? k : k - h, m = k < h ? h : n - h; want.push(j === 0 ? (k ? 0.1 : start) : 0.3 + (far - 0.3) * (j / Math.max(1, m - 1))); w.push(j === 0 ? 1.15 : 1); }
  } else if (aim === 'release') for (let k = 0; k < n; k++) { want.push(k === 0 && arrives ? 0 : 0.35 + 0.35 * height * (1 - k / (n - 1))); w.push(1 + 0.3 * (k / (n - 1))); }
  else for (let k = 0; k < n; k++) { want.push(k % 2 ? 0.4 : k ? 0 : start); w.push(k % 2 ? 0.85 : 1.15); }
  if (open) { want[n - 1] = Math.max(0.9, want[n - 1]); w[n - 1] *= 0.85; }
  else { want[n - 1] = 0; w[n - 1] = 1.3; if (n > 2 && aim !== 'rest') want[n - 2] = Math.max(want[n - 2], aim === 'release' ? 0.5 : 0.75); }
  if (arrives) w[0] *= 1.25;
  // whole bars, and pairs of them where there is room
  const g = S >= 4 ? 2 : 1, sum = w.reduce((a, b) => a + b, 0), low = Math.ceil(least / g) * g, len = w.map((x) => Math.max(low, Math.round((bars * x) / sum / g) * g));
  for (let left = bars - len.reduce((a, b) => a + b, 0), guard = 0; left && guard < 200; guard++) {
    const by = left > 0 ? Math.min(g, left) : -Math.min(g, -left);
    // what is over goes to the chord that is shortest for its weight, what is missing comes from the longest one
    let k = 0, best = -Infinity;
    len.forEach((x, i) => { const q = (by > 0 ? -1 : 1) * (x / w[i]); if ((by > 0 || x + by >= least) && q > best) { best = q; k = i; } });
    if (best === -Infinity) { len[len.length - 1] += left; break; }
    len[k] += by; left -= by;
  }
  return want.map((pull, k) => ({ pull, bars: len[k], home: k === n - 1 && !open, lean: k === n - 1 && open }));
}

/** What going from one chord to the next costs, whatever the phrase: once for all pairs. */
const between = (colors: Color[]): Float64Array => {
  const n = colors.length, out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out[i * n + j] = 0.11 * moving(colors[i].chord, colors[j].chord) + ROOTS[mod(colors[j].root - colors[i].root)];
  return out;
};
/** Changes of root heard so far, two and three in a row. What is long ago counts less. */
class Heard {
  private readonly two = new Float64Array(144);
  private readonly three = new Float64Array(1728);
  fade(): void { for (const l of [this.two, this.three]) for (let i = 0; i < l.length; i++) l[i] *= 0.72; }
  add(a: number, b: number, before: number): void { this.two[a * 12 + b]++; if (before >= 0) this.three[(before * 12 + a) * 12 + b]++; }
  cost(a: number, b: number, before: number): number { return 0.45 * this.two[a * 12 + b] + (before >= 0 ? 0.9 * this.three[(before * 12 + a) * 12 + b] : 0); }
}
const BEAM = 32;
interface Search { colors: Color[]; step: Float64Array; slots: Slot[]; centre: number; last: number; begin: number[]; gesture: Gesture; rich: number; heard: Heard; fixed: number[]; struck: boolean; rnd: () => number }
/** The best way through a phrase: a beam search over all the chords of the key. */
function way({ colors, step, slots, centre, last, begin, gesture, rich, heard, fixed, struck, rnd }: Search): number[] {
  type Path = { cost: number; of: number[] };
  const N = colors.length, half = Math.ceil(slots.length / 2), pull = colors.map((c) => pullOf(c, centre)), line = LINE[gesture], leans = pull.some((p, i) => p >= 0.85 && !colors[i].bite);
  const own = colors.map((c) => {
    const tones = [c.chord.bass, ...c.chord.notes], rub = fixed.filter((f) => !tones.includes(f) && tones.some((t) => apart(t, f) === 1)).length;
    return -0.38 * Math.log(c.share) + 0.45 * rub + (c.bite ? (struck ? 1.5 : 0.35) : 0) + 0.3 * Math.abs(c.rich - rich) + (c.turned ? 0.35 : 0);
  });
  let paths: Path[] = [{ cost: 0, of: [] }];
  slots.forEach((slot, k) => {
    const best: Array<{ cost: number; from: Path; i: number }> = [], luck = colors.map(() => rnd() * 0.7);
    for (let i = 0; i < N; i++) {
      const c = colors[i], at = c.root === centre;
      if (k < begin.length) { if (begin[k] !== i) continue; }
      else if (slot.home || slot.pull === 0) { if (!at || c.turned) continue; }
      else if (slot.lean && leans && pull[i] < 0.85) continue;
      else if (at && !(c.turned && slot.pull < 0.5) && !(k === half && slot.pull < 0.2)) continue;
      const here = own[i] + luck[i] + 2.3 * Math.abs(pull[i] - slot.pull);
      for (const p of paths) {
        const was = k ? p.of[k - 1] : last;
        let cost = p.cost + here;
        if (was >= 0) {
          const a = colors[was];
          if (a.root === c.root && !(k === 0 && begin.length)) continue;
          const before = k > 1 ? p.of[k - 2] : k === 1 ? last : -1, first = before >= 0 ? colors[before].root : -1;
          cost += step[was * N + i] + 0.8 * line[mod(c.chord.bass - a.chord.bass)] + heard.cost(a.root, c.root, first);
          // what leans home goes home, or to the chord that stands in for it
          if (pull[was] >= 0.85 && ![0, 3, 4, 8, 9].includes(mod(c.root - centre))) cost += 0.7;
          if (first === c.root && !at) cost += 1;
        }
        // the answer begins like the question
        if (slots.length >= 4 && k === half && i === p.of[0]) cost -= 0.8;
        if (best.length === BEAM && cost >= best[BEAM - 1].cost) continue;
        let q = best.length;
        while (q > 0 && best[q - 1].cost > cost) q--;
        best.splice(q, 0, { cost, from: p, i });
        if (best.length > BEAM) best.pop();
      }
    }
    if (best.length) paths = best.map((x) => ({ cost: x.cost, of: [...x.from.of, x.i] }));
    else { const at = colors.findIndex((c) => c.root === centre && !c.turned); paths = paths.map((p) => ({ ...p, of: [...p.of, at] })); }
  });
  return paths[0].of;
}

/** The one idea of a place: a few short notes that lead into a long one. In quarters of a bar, and in steps of the scale from the long note. */
interface Motif { lens: number[]; steps: number[] }
const MOTIFS: Motif[] = [
  { lens: [1, 1], steps: [-2, -1] }, { lens: [2, 1], steps: [-1, 1] }, { lens: [1, 1, 1], steps: [-3, -2, -1] }, { lens: [2, 1], steps: [-2, -1] }, { lens: [1, 1, 1], steps: [-1, 0, 1] }, { lens: [1.5, 0.5, 1], steps: [-2, -1, 1] },
  { lens: [1, 1], steps: [1, -1] }, { lens: [2, 1, 1], steps: [-2, -3, -1] },
];
/** How a long note sits over the bass: thirds, sixths and ninths carry, the root says that it is over. */
const OVER = [0.9, 5, 0.35, 0, 0, 1.6, 4, 0.5, 0.3, 0.2, 0.6, 1.2];

interface Unit { t: number; dur: number; color: Color; pull: number; job: Job; phrase: number; height: number; lead: string | null; line: Lead[]; held?: { chord: Chord; sec: number } }
/** The long notes of the tune, chosen together: near the line, by step, never stuck on one note. */
function targets(list: Unit[], heights: number[], who: Singer, tonic: number, rnd: () => number): number[] {
  type Path = { cost: number; of: number[] };
  let paths: Path[] = [{ cost: 0, of: [] }];
  list.forEach((p, k) => {
    const { bass, notes } = p.color.chord, tones = [bass, ...notes].map((n) => mod(n + tonic)), next: Path[] = [], aim = who.lo + heights[k] * (who.hi - who.lo);
    for (let m = who.lo; m <= who.hi; m++) {
      if (!tones.includes(mod(m))) continue;
      const here = OVER[mod(m - tonic - bass)] * (p.job === 'home' && k === list.length - 1 ? 0.3 : 1) + 0.22 * Math.abs(m - aim) + rnd() * 0.4;
      for (const q of paths) {
        const d = k ? Math.abs(m - q.of[k - 1]) : 0;
        next.push({ cost: q.cost + here + (k ? (d === 0 ? 1.1 : d <= 2 ? 0 : d <= 4 ? 0.4 : d <= 7 ? 1.1 : 3) : 0), of: [...q.of, m] });
      }
    }
    paths = next.length ? next.sort((a, b) => a.cost - b.cost).slice(0, 40) : paths.map((q) => ({ ...q, of: [...q.of, q.of[k - 1] ?? Math.round(aim)] }));
  });
  return paths[0].of;
}

/** Whoever accompanies stays under this note while somebody else has the tune. */
export const UNDER = 62;

export function compose(task: Task): Written[] {
  const { spans, scale, tonic, songs, bar, seed, voice, hand, fixed = [], struck = false, slow = 1 } = task;
  const colors = palette(scale, songs), sum = songs.reduce((s, q) => s + q.weight, 0) || 1;
  const stay = Math.max(1, (Math.min(LONGEST, Math.exp(songs.reduce((s, q) => s + (q.weight / sum) * Math.log(q.habits.stay), 0))) * slow) / bar);
  const moves = (...by: number[]) => songs.reduce((s, q) => s + (q.weight / sum) * by.reduce((x, k) => x + (q.habits.move[k] ?? 0), 0), 0);
  const gestures: Array<[Gesture, number]> = [['down', 0.25 + moves(8, 9, 10, 11)], ['up', 0.2 + moves(1, 2, 3, 4)], ['fifths', 0.15 + moves(5, 7)], ['free', 0.3]];
  const start = mulberry(seed ^ 0x2c1b3c6d), motif = MOTIFS[Math.floor(start() * MOTIFS.length)];
  // corners of the key where a tune can live for a while
  const corners = [3, 4, 5, 8, 9].filter((r) => colors.some((c) => c.root === r && !c.turned)).map((r): [number, number] => [r, colors.filter((c) => c.root === r).reduce((s, c) => s + c.share, 0.05)]);
  const draw = <T>(list: Array<[T, number]>, u: number): T => { let x = u * list.reduce((s, q) => s + q[1], 0); for (const [v, w] of list) if ((x -= w) <= 0) return v; return list[list.length - 1][0]; };
  const steps = Math.max(1, ...spans.map((p) => p.step + 1)), told = new Map<number, { path: number[]; gesture: Gesture }>(), heard = new Heard(), step = between(colors), units: Unit[] = [];
  let last = -1;

  spans.forEach((p, i) => {
    // chance of its own for every phrase, so the music stays the same however far it is written
    const rnd = mulberry(Math.imul(seed ^ (i * 7919 + 13), 2654435761)), next = spans[i + 1];
    const bars = Math.max(1, Math.round((p.end - p.at) / bar)), turn = p.round % 3, inside = p.step > 1 && p.step <= Math.ceil(steps / 2) && bars >= 2.5 * stay && next?.round === p.round;
    const centre = turn === 2 && inside && corners.length ? draw(corners, mulberry(seed ^ Math.imul(p.round + 5, 40503))()) : 0;
    const atHome = last >= 0 && colors[last].root === centre, arrives = p.arrive || spans[i - 1]?.aim === 'build';
    const open = centre === 0 && !!next && (next.arrive || p.aim === 'build');
    const slots = shape(p.aim, bars, stay, bar, p.to, atHome, arrives, open), known = told.get(p.step), again = !!known && centre === 0 && (turn === 1 || (turn === 0 && p.round > 0 && rnd() < 0.5));
    const gesture = again ? known.gesture : draw(gestures, rnd());
    // a phrase that comes round again keeps its beginning and finds another end
    let begin = again ? known.path.slice(0, Math.min(Math.ceil(known.path.length / 2), slots.length - 1)) : [];
    if (begin.length && last >= 0 && colors[begin[0]].root === colors[last].root && colors[begin[0]].root !== centre) begin = [];
    const path = way({ colors, step, slots, centre, last, begin, gesture, rich: p.to > 0.75 ? 1.4 : p.to > 0.35 ? 0.9 : 0.35, heard, fixed, struck, rnd });
    if (!again && centre === 0) told.set(p.step, { path, gesture });
    heard.fade();
    let t = p.at;
    slots.forEach((slot, k) => {
      const color = colors[path[k]], dur = k === slots.length - 1 ? p.end - t : slot.bars * bar, pull = pullOf(color, 0), a = units[units.length - 1];
      const job: Job = color.root === 0 && !color.turned ? 'home' : pull >= 0.85 ? 'lean' : 'away', height = p.from + (p.to - p.from) * ((k + 1) / slots.length);
      if (a && a.color.root === color.root && a.color.chord.bass === color.chord.bass) { a.dur += dur; a.phrase = i; a.height = height; } // it stands there already: it simply lasts
      else {
        if (a) heard.add(a.color.root, color.root, units[units.length - 2]?.color.root ?? -1);
        units.push({ t, dur, color, pull, job, phrase: i, height, lead: null, line: [] });
      }
      t += dur;
    });
    last = path[path.length - 1];
  });

  // a note of the last chord may hang over into the next and settle there: the fourth into the third, or the second up into it
  units.forEach((u, k) => {
    const a = units[k - 1], r = mulberry(Math.imul(seed ^ Math.round(u.t * 10), 1597334677)), { root, chord, turned } = u.color;
    if (!a || turned || u.dur < 2 * LEAST) return;
    const third = chord.notes.find((n) => [3, 4].includes(mod(n - root))), before = [a.color.chord.bass, ...a.color.chord.notes];
    if (third === undefined) return;
    const from = [5, 2].map((n) => mod(root + n)).find((n) => before.includes(n) && scale.includes(n) && !chord.notes.includes(n));
    if (from === undefined || r() > (u.job === 'home' && a.job === 'lean' ? 0.6 : 0.3)) return;
    const sec = clamp(Math.round((u.dur * 0.4) / bar) * bar, Math.ceil(3 / bar) * bar, u.dur - LEAST);
    u.held = { chord: { bass: chord.bass, notes: chord.notes.map((n) => (n === third ? from : n)) }, sec };
  });

  // who has the tune: the voice carries what builds and the arrival after it, the hand speaks while things are still. Never both
  const beat = bar / 4, stepsFrom = (m: number, k: number): number => { const all: number[] = []; for (let x = m - 16; x <= m + 16; x++) if (scale.some((s) => mod(s + tonic) === mod(x))) all.push(x); const i = all.indexOf(m); return i < 0 ? m + k * 2 : all[Math.max(0, Math.min(all.length - 1, i + k))]; };
  /** The idea over some harmonies: the same short notes each time, into another long one. It turns over where the music lets go. */
  const say = (list: Unit[], who: Singer, heights: number[], falling: boolean, push: number, short: boolean, rnd: () => number): void => {
    const longs = targets(list, heights, who, tonic, rnd), lens = short ? motif.lens.slice(-1) : motif.lens, by = short ? motif.steps.slice(-1) : motif.steps, led = lens.reduce((a, b) => a + b, 0) * beat;
    list.forEach((c, j) => {
      const m = longs[j], a = units[units.indexOf(c) - 1];
      c.lead = who.id;
      // the short notes come before the change, so the harmony is already being asked for when it arrives
      let at = -led;
      if (a && a.dur > led + 2 * beat && (a.lead === null || a.lead === who.id) && (a.dur > 3.2 * bar || j % 2 === 0)) lens.forEach((len, q) => {
        a.line.push({ by: who.id, at: a.dur + at, midi: stepsFrom(m, falling ? -by[q] : by[q]), dur: len * beat, loud: (0.52 + 0.12 * push) * (0.94 + (0.12 * q) / lens.length) });
        a.lead ??= who.id;
        at += len * beat;
      });
      const { bass, notes } = c.color.chord, all = [bass, ...notes].map((x) => mod(x + tonic)), long = Math.min(c.dur - led - beat, (who === voice ? 6.5 : 8) * beat * (0.85 + 0.3 * push));
      c.line.push({ by: who.id, at: 0, midi: m, dur: Math.max(2 * beat, long), loud: 0.62 + 0.2 * push });
      const third = notes.find((n) => [3, 4].includes(mod(n - c.color.root)));
      if (c.held && third !== undefined && mod(m - tonic) === third) c.held = undefined; // the tune already says what was to be waited for
      const only = c.line[c.line.length - 1];
      // over a long harmony on the way up it goes on to the next note of the chord, so that the second half leans forward
      if (!falling && !c.held && who === voice && c.dur > 3.5 * bar && heights[j] > 0.4) {
        const on = [1, 2, 3].map((q) => stepsFrom(m, q)).find((x) => all.includes(mod(x)) && x <= who.hi + 2);
        if (on) { only.dur = 7 * beat; c.line.push({ by: who.id, at: 7 * beat, midi: on, dur: Math.min(4 * beat, c.dur - led - 8 * beat), loud: 0.6 + 0.2 * push }); }
      } else if (c.job === 'home' && !c.held && c.dur > 4.5 * bar && j === list.length - 1) {
        // where it has arrived it comes down by a step or two and is silent
        const under = [1, 2, 3, 4].map((q) => stepsFrom(m, -q)).find((x) => all.includes(mod(x))) ?? stepsFrom(m, -2), via = stepsFrom(m, -1), from = Math.max(2 * beat, Math.round(only.dur / beat) * beat);
        only.dur = from;
        if (via !== under) c.line.push({ by: who.id, at: from, midi: via, dur: beat, loud: 0.55 + 0.1 * push });
        c.line.push({ by: who.id, at: from + (via !== under ? beat : 0), midi: under, dur: 5 * beat, loud: 0.58 + 0.1 * push });
      }
    });
  };
  if (voice || hand) spans.forEach((p, i) => {
    const mine = units.filter((u) => u.phrase === i), rnd = mulberry(Math.imul(seed ^ (i * 104729 + 7), 1597334677)), led = spans[i - 1]?.aim === 'build';
    if (!mine.length) return;
    const sings = !!voice && (p.aim === 'build' || p.aim === 'high'), who = sings ? voice! : hand ?? voice!;
    if (led && voice && !sings) say([mine[0]], voice, [0.95], true, 1, false, rnd);
    let chosen = sings ? mine.slice(mine.length > 2 ? 1 : 0) : mine.filter((_, k) => (led && voice ? k >= 2 && k % 4 >= 2 : k >= 1 && k % 4 <= 2 && k % 4 > 0));
    // somebody alone with the tune is silent for a phrase now and then, and always while the music rests
    if ((!hand || !voice) && !sings && p.aim !== 'release' && rnd() < 0.35) chosen = [];
    if (p.aim === 'rest') chosen = chosen.slice(0, 1);
    if (!chosen.length) return;
    const n = chosen.length, at = (k: number) => (n > 1 ? k / (n - 1) : 1);
    const height = (k: number) => (p.aim === 'build' ? 0.2 + 0.65 * at(k) * (0.5 + 0.5 * p.to) : p.aim === 'release' ? 0.7 - 0.55 * at(k) : 0.32 + 0.4 * (at(k) < 0.64 ? at(k) / 0.64 : 1 - (at(k) - 0.64) / 0.5)); // highest about two thirds in
    say(chosen, who, chosen.map((_, k) => clamp(height(k))), p.aim === 'release' || (p.round % 3 === 2 && p.aim !== 'build'), p.aim === 'build' ? 0.5 + 0.5 * p.to : 0.55, p.aim === 'rest', rnd);
  });

  const figure = [...songs].sort((a, b) => b.weight - a.weight)[0]?.habits.figure?.filter((q) => scale.includes(q.bass)), whole = (figure ?? []).reduce((s, q) => s + q.bars, 0) * bar;
  return units.flatMap((u, k): Written[] => {
    const next = units[k + 1], bass = u.color.chord.bass, tones = [bass, ...u.color.chord.notes], r = mulberry(Math.imul(seed ^ Math.round(u.t * 10 + 3), 2654435761));
    // before a wider step the bass goes on ahead, over a note that lies on the way: the change is announced
    let into: Written['into'];
    const far = next ? mod(next.color.chord.bass - bass) : 0;
    if (next && [3, 4, 5, 7, 8, 9].includes(far) && u.dur >= 3 * bar && r() < 0.6) {
      const goal = next.color.chord.bass, side = far <= 5 ? -1 : 1, on = [1, 2].map((d) => mod(goal + side * d)).find((n) => scale.includes(n) && !tones.some((q) => q !== n && apart(q, n) === 1));
      if (on !== undefined && on !== bass) into = { bass: on, sec: bar < 2.2 ? bar : bar / 2 };
    }
    // the low figure of the songs, where home lasts and the music is up: it leads somewhere there, and doesn't wear out
    const goes = figure && figure.length > 1 && u.job === 'home' && !u.held && u.height > 0.55 && u.dur >= 2 * whole;
    const all = { chord: goes ? { ...u.color.chord, figure: figure!.map((q) => ({ bass: q.bass, sec: q.bars * bar })) } : u.color.chord, job: u.job, lead: u.lead };
    if (goes) into = undefined;
    if (!u.held) return [{ t: u.t, dur: u.dur, ...all, line: u.line, ...(into ? { into } : {}) }];
    const { chord, sec } = u.held;
    return [
      { t: u.t, dur: sec, chord, job: 'held', lead: u.lead, line: u.line.filter((n) => n.at < sec - 0.01) },
      { t: u.t + sec, dur: u.dur - sec, ...all, line: u.line.filter((n) => n.at >= sec - 0.01).map((n) => ({ ...n, at: Math.max(0, n.at - sec) })), ...(into ? { into } : {}) },
    ];
  });
}

/** The way from one key into the next: one or two chords of the new key, the first close to where the music stands, the last leaning on what follows. */
export function linked(scale: number[], tonic: number, before: Chord, after: Chord, two: boolean): Chord[] {
  const up = (c: Chord, by: number): Chord => ({ bass: mod(c.bass + by), notes: c.notes.map((n) => mod(n + by)) });
  const old = up(before, -tonic), list = palette(scale, []).filter((c) => !c.bite && c.rich <= 1);
  const lean = (c: Color) => 0.13 * moving(c.chord, after) + (c.root === mod(after.bass) ? 3 : 0) + 1.2 * Math.abs(PULL[mod(c.root - after.bass)] - 0.9) + (c.turned ? 0.3 : 0);
  let best: Color[] = [], least = Infinity;
  for (const b of list) {
    const one = 0.2 * moving(old, b.chord) + lean(b);
    if (!two) { if (one < least) { least = one; best = [b]; } continue; }
    for (const a of list) {
      if (a.root === b.root) continue;
      const cost = 0.3 * moving(old, a.chord) + 0.13 * moving(a.chord, b.chord) + ROOTS[mod(b.root - a.root)] + lean(b) + (a.turned ? 0.3 : 0);
      if (cost < least) { least = cost; best = [a, b]; }
    }
  }
  return best.map((c) => c.chord);
}

/** Gives every part a floor of its own, so that whoever has the tune has the middle top to itself: held parts end under it or begin over it. */
export function floors(layers: Layer[], voice: string | undefined): Layer[] {
  const lead = layers.find((l) => l.id === voice);
  if (!lead) return layers;
  return layers.filter((l) => l === lead || !lead.breaths || l.inst !== lead.inst).map((l) => {
    if (l === lead) return lead.breaths ? { ...l, level: l.level + 3 } : l; // it plays a third less than a part that makes up its own, and is meant to be followed
    if (!['drone', 'pad', 'swell'].includes(l.role)) return l;
    if (l.lo >= 72) return { ...l, lo: Math.max(l.lo, 77), hi: Math.max(l.hi, 85) };
    return l.hi > UNDER + 2 ? { ...l, lo: Math.min(l.lo, UNDER - 10), hi: UNDER + 2 } : l;
  });
}
