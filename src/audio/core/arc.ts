/**
 * The plan of a song: a chain of phrases, each with one aim, and one line that everything follows.
 *
 * A song used to walk through fixed parts whose instruments and levels had nothing to do with one
 * another. Now a phrase builds, holds, lets go or rests, the line says how much is going on (0..1),
 * and who plays, how many notes, how high, how bright and last of all how loud are read off it.
 * What a typical round looks like was measured in the recordings (arcs.json): lengths, heights and
 * the time each part joins, never a note. Every round is drawn anew from that shape.
 */
import { mulberry, type Harmony, type Layer } from './model';

export type Aim = 'rest' | 'build' | 'hold' | 'high' | 'release';

export interface ArcStep {
  aim: Aim;
  /** Usual length in seconds, and where the line stands at its end. */
  sec: number;
  to: number;
  /** Which of the song's stored parts lends its harmonies, or one of the arc's own `colors`. */
  scene: number | string;
  /** The deep bass may sound here. */
  low?: boolean;
  /** It waits for this share of the phrase, where the whole of it would be more than the song's budget. */
  late?: number;
  /** The deep bass is already there, this many dB under its level: it hints at what is coming. */
  soft?: number;
  /** What was held back comes in with this phrase. */
  arrive?: boolean;
  /** Parts that step aside, whatever the line says. */
  less?: string[];
}

export interface Arc {
  kind: 'climb' | 'waves' | 'release' | 'steady';
  /** How far the line moves the music, 0..1. A steady song has little. */
  height: number;
  steps: ArcStep[];
  /** For each part: where on the line it comes in, where it is fully there, and its level against the song's own (dB). */
  parts: Record<string, [number, number, number]>;
  /** The most the deep bass may sound: share of the time, and seconds without a break. Only ever an upper limit. */
  bass: [number, number];
  /** The held part that leads from one phrase into the next. */
  link?: string;
  /** Where the deep bass sinks instead of leaving, by this many dB. */
  floor?: number;
  colors?: Record<string, Partial<Harmony>>;
  /** One clock for everybody, where the recording has one: seconds a beat, beats in a bar, and the beats that harmonies are rounded to. */
  time?: [number, number, number];
  /** Written for version 9: the bass is heard coming and going, the top of held sounds climbs with the line, a pianist never drops the beat. Without it a song sounds as before. */
  led?: boolean;
}
/** The nearest length that fits the beat: several beats, or an even part of one. */
const inTime = (sec: number, beat: number): number => (sec >= beat * 0.75 ? Math.max(1, Math.round(sec / beat)) * beat : beat / Math.round(beat / sec));
/** Seconds of a bar, 0 without one clock. */
export const barOf = (arc: Arc): number => (arc.time ? arc.time[0] * arc.time[1] : 0);

export interface Phrase {
  at: number;
  end: number;
  aim: Aim;
  from: number;
  to: number;
  scene: number | string;
  low: boolean;
  late: number;
  soft: number;
  arrive: boolean;
  less: string[];
  /** Which time round, and which step of it. */
  round: number;
  step: number;
}

/** One place in the plan. The line stands still inside a step of the grid; the engine glides from one to the next. */
export interface Place {
  /** Which phrase, and which grid step of it. */
  phrase: Phrase;
  n: number;
  /** When this grid step begins and ends. */
  at: number;
  end: number;
  /** The line where the step ends. */
  line: number;
  /** 1 at the edge between two phrases, where the connector is at its fullest. */
  link: number;
  /** A breath out before something arrives, 0..1. */
  hush: number;
  /** Seconds into the phrase where the step ends. */
  since: number;
  /** Seconds left of the phrase where the step begins, and what the neighbours are. */
  rest: number;
  before: Phrase | null;
  after: Phrase;
}

export interface Chain { phrases: Phrase[]; /** After `to` it goes on as at `from`. */ loop: { from: number; to: number } }

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const smooth = (u: number): number => u * u * (3 - 2 * u);
/** Seconds between two readings of the line. */
const GRID = 6;
/** The plan is written this far, then its rounds come again. */
const FAR = 1500;

export interface ChainOptions {
  seed: number;
  /** Seconds one round of the harmonies of a scene takes, or 0 where they have no fixed order. */
  round: (scene: number | string) => number;
  /** The last moment before the music moves on to another place: it lets go by then. */
  leave?: number;
  /** Begin with this step of the round. */
  first?: number;
  /** The line never goes under this. A short visit has no time to begin from nothing, and the change of place would be a drop in volume. */
  least?: number;
}

/** Writes the phrases from 0 on. */
export function chainOf(arc: Arc, { seed, round, leave = Infinity, first = 0, least = 0 }: ChainOptions): Chain {
  const r = mulberry(seed ^ 0x5bd1e995);
  const out: Phrase[] = [];
  const S = arc.steps, start = clamp(Math.floor(first), 0, S.length - 1);
  let t = 0, line = start > 0 ? S[start - 1].to : S[0].aim === 'build' || S[0].aim === 'rest' ? Math.min(0.12, S[0].to) : S[0].to;
  line = Math.max(least, line);
  let loopFrom = 0, sung = 0, heard = 0;
  const until = Number.isFinite(leave) ? leave : FAR;
  for (let n = 0; t < until && n < 60; n++) {
    if (n === 1) loopFrom = t;
    // every third time round stays low and keeps its reserve; the others differ by a little
    const calm = n > 0 && n % 3 === 2 && arc.kind !== 'steady';
    const lift = n === 0 ? 0 : (r() - 0.5) * 0.12;
    for (let k = n === 0 ? start : 0; k < S.length && t < until; k++) {
      const s = S[k];
      let sec = s.sec * (n === 0 ? 0.94 + 0.12 * r() : 0.82 + 0.4 * r());
      // a phrase begins where a round of the harmonies does, if that costs little
      const turn = round(s.scene);
      if (turn > 0) { const whole = Math.max(1, Math.round(sec / turn)) * turn; if (Math.abs(whole - sec) <= Math.max(8, sec * 0.25)) sec = whole; }
      const to = clamp((calm ? s.to * 0.62 : s.to) + (s.to > 0.2 ? lift : 0), least);
      // nothing hurries: from the bottom to the top takes 40 seconds or more
      sec = Math.max(10, sec, 40 * Math.abs(to - line));
      const bar = barOf(arc);
      if (bar) sec = Math.max(1, Math.round(sec / bar)) * bar;
      let low = !!s.low;
      if (low && calm && s.arrive) low = false;
      out.push({ at: t, end: t + sec, aim: s.aim, from: line, to, scene: s.scene, low, late: s.late ?? 0, soft: low ? 0 : s.soft ?? 0, arrive: !!s.arrive && !calm, less: s.less ?? [], round: n, step: k });
      t += sec;
      line = to;
    }
    if (!Number.isFinite(leave) && n >= 1 && t >= FAR * 0.6) break;
  }
  if (Number.isFinite(leave)) letGo(out, leave, least, barOf(arc));
  const total = out[out.length - 1].end;
  if (loopFrom <= 0) loopFrom = out.find((p) => p.round > 0)?.at ?? 0;
  // the deep bass has a budget, spent from the beginning: no longer in one stretch and no larger a share than in the recording
  for (const p of out) {
    const d = p.end - p.at;
    heard += d;
    const d2 = d * (1 - p.late);
    if (!p.low) { sung = 0; continue; }
    if (arc.floor !== undefined) continue;
    if (arc.bass[0] < 0.03 || (sung > 0 && sung + d2 > arc.bass[1] * 1.25 + 8)) { p.low = false; sung = 0; } else sung += d2;
  }
  if (arc.floor === undefined) for (let guard = 0; guard < out.length; guard++) {
    const lows = out.filter((p) => p.low), share = lows.reduce((s, p) => s + (p.end - p.at) * (1 - p.late), 0) / heard;
    if (share <= arc.bass[0] + 0.08 || lows.length < 2) break;
    // the lowest place on the line gives its bass up first, never the arrival
    const give = lows.filter((p) => !p.arrive).sort((a, b) => a.to - b.to)[0];
    if (!give) break;
    give.low = false;
  }
  return { phrases: out, loop: { from: loopFrom, to: total } };
}

/** The chain ends on `leave`, letting go on its way there. */
function letGo(out: Phrase[], leave: number, least: number, bar: number): void {
  const first = leave - Math.min(30, leave * 0.4), at = bar ? Math.max(0, Math.floor(first / bar)) * bar : first;
  while (out.length > 1 && out[out.length - 1].at >= at - 6) out.pop();
  const last = out[out.length - 1];
  if (last.at >= at - 6) { last.end = leave; last.to = Math.min(last.to, Math.max(least, 0.3)); last.aim = 'release'; return; }
  const u = clamp((at - last.at) / Math.max(1, last.end - last.at), 0, 1);
  last.to = last.from + (last.to - last.from) * u;
  last.end = at;
  out.push({ ...last, at, end: leave, aim: 'release', from: last.to, to: Math.min(last.to, Math.max(least, 0.22)), arrive: false, step: last.step });
}

/** Where a time lies once the chain has begun to repeat. */
export function fold(c: Chain, t: number): number {
  const { from, to } = c.loop;
  return t < to || to - from < 1 ? Math.max(0, Math.min(t, to - 0.01)) : from + ((t - from) % (to - from));
}

export function phraseAt(c: Chain, t: number): Phrase {
  const u = fold(c, t);
  let a = 0, b = c.phrases.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (c.phrases[m].at <= u + 1e-6) a = m; else b = m - 1; }
  return c.phrases[a];
}

/** How far a phrase has come on its way: a steady pull, softened at both ends. What arrives is there soon and then stays. */
const way = (p: Phrase, u: number): number => (p.arrive && p.aim !== 'release' ? Math.max(smooth(clamp((u * (p.end - p.at)) / 20)) * 0.7, u) : 0.55 * u + 0.45 * smooth(u));

export function placeAt(c: Chain, t: number, bar = 0): Place {
  const p = phraseAt(c, t), u = fold(c, t), sec = p.end - p.at, grid = bar ? bar * Math.max(1, Math.round(GRID / bar)) : GRID, steps = Math.max(bar ? 1 : 2, Math.round(sec / grid)), len = sec / steps;
  const n = Math.max(0, Math.min(steps - 1, Math.floor((u - p.at) / len + 1e-6)));
  const next = p.end >= c.loop.to - 0.02 ? phraseAt(c, c.loop.from) : c.phrases[c.phrases.indexOf(p) + 1] ?? p;
  const last = n === steps - 1;
  return {
    phrase: p, n, at: t - (u - (p.at + n * len)), end: t - (u - (p.at + (n + 1) * len)),
    line: Math.round((p.from + (p.to - p.from) * way(p, (n + 1) / steps)) * 1000) / 1000,
    link: last ? 1 : p.at > 0 && n < 2 ? [0.65, 0.3][n] : n === steps - 2 ? 0.4 : 0,
    hush: last && next.arrive ? 1 : 0,
    since: (n + 1) * len, rest: sec - n * len, before: c.phrases[c.phrases.indexOf(p) - 1] ?? null, after: next,
  };
}

const HELD = new Set<Layer['role']>(['drone', 'pad', 'swell']);
/** Loudness moves least: this many dB from the bottom of the line to the top. */
const LOUD = 4;
/** How far under its level a part comes in. */
const ENTER = 9;
/** However few are playing, the music never falls much further than this under its fullest place (dB). A phrase grows by who plays and how much, not by volume. */
const DEPTH = 5.5;
const power = (list: Array<[Layer, number]>): number => 10 * Math.log10(list.reduce((s, [l, v]) => (l.role === 'bass' || l.role === 'air' ? s : s + Math.pow(10, v / 10)), 1e-9));
const two = (v: number): number => Math.round(v * 100) / 100;

/** The parts of a song at one place of its plan. */
export function follow(layers: Layer[], arc: Arc, p: Place): Layer[] {
  const H = arc.height, e = p.line, f = p.phrase, out: Layer[] = [];
  // somebody always stays: the part that comes in first
  const least = Math.min(...layers.filter((l) => l.role !== 'bass' && l.role !== 'air').map((l) => arc.parts[l.id]?.[0] ?? 0));
  for (const l of layers) {
    const own = arc.parts[l.id] ?? [0, 0, 0], full = own[1], from = l.role !== 'bass' && own[0] <= least ? 0 : own[0];
    const deep = l.role === 'bass';
    let level = l.level, sinks = 0;
    if (deep) {
      const on = f.low && p.since > f.late * (f.end - f.at);
      if (!on && f.soft) sinks = f.soft;
      else if (!on) { if (arc.floor === undefined) continue; sinks = arc.floor; }
      else {
        // it is heard coming: soft for its first bars. It is heard going too, and after a while it stops leading
        if (arc.led && !p.before?.low && !f.late) sinks = p.n === 0 ? 6 : p.n === 1 ? 2.5 : 0;
        if (arc.led && !p.after.low && !p.after.soft) sinks = Math.max(sinks, p.rest <= 9 ? 7 : p.rest <= 18 ? 3 : 0);
        if (arc.led) sinks = Math.max(sinks, 2.5 * smooth(clamp((p.since - 24) / 24)));
      }
    } else if (f.less.includes(l.id)) {
      // it steps aside, in three steps
      if (p.since > 20) continue;
      sinks = Math.min(14, p.since * 0.75);
    } else {
      const k = full > from ? clamp((e - from) / (full - from)) : 1;
      const isLink = l.id === arc.link && p.link > 0;
      if (from > 0 && e < from - 0.02 && !isLink) continue;
      sinks = (1 - smooth(isLink ? Math.max(k, 0.5 * p.link) : k)) * (from > 0 ? ENTER : ENTER * 0.45) * (0.4 + 0.6 * H);
    }
    level += (e - 0.6) * LOUD * H - sinks;
    if (HELD.has(l.role)) {
      // nobody holds the front for long: a held sound that has been there a while makes room for the notes
      if (f.aim !== 'build') level -= 3.5 * smooth(clamp((p.since - 16) / 16));
      // the connector swells into the turn and out of it
      if (l.id === arc.link) level += 3.2 * p.link;
      else if (p.hush) level -= 1.5 * H;
    } else if (p.hush && !deep) level -= 2 * H;
    const q: Layer = { ...l, level: two(level) };
    const w = 1 - H * (1 - e);
    // fewer notes, a lower top and a darker tone where little is going on
    // a steady pulse stays steady, or it stops carrying the listener: it only gets stronger. The others gain and lose notes
    if (l.role === 'pulse' || l.role === 'run') {
      q.level = two(q.level - 2.5 * H * (1 - e));
      if (arc.time) { q.step = Math.max(1, Math.round(l.step / arc.time[0])) * arc.time[0]; q.bar = Math.round(barOf(arc) / q.step); }
    }
    if (l.role === 'chords' || l.role === 'line') { q.busy = two(clamp(l.busy * (0.42 + 0.65 * w))); if (l.hi - l.lo > 9) q.hi = Math.round(l.lo + (l.hi - l.lo) * (0.55 + 0.45 * w)); }
    // the top of what is held climbs with the line too: a high note that is there from the start never arrives, and never stops
    if (arc.led && HELD.has(l.role) && l.hi >= 79 && l.hi - l.lo > 9) q.hi = Math.round(l.lo + Math.max(9, (l.hi - l.lo) * (0.5 + 0.5 * w)));
    if (l.role === 'hand' || l.breaths) { q.press = two(w); if (arc.led && l.hand) q.hand = { ...l.hand, even: true }; if (arc.time && arc.time[0] < 1 && l.hand) q.hand = { ...q.hand!, steady: true, every: l.hand.slots * inTime(l.hand.every / l.hand.slots, arc.time[0]) }; }
    if (deep) delete q.budget; // the plan has already shared it out
    else q.cut = Math.round(l.cut * Math.pow(2, -0.9 * H * (1 - e)));
    out.push(q);
  }
  // what is left makes up for most of what is missing
  const fallen = power(out.map((l) => [l, l.level])) - power(layers.map((l) => [l, l.level]));
  const lift = fallen < 0 ? Math.min(8, -DEPTH * Math.tanh(-fallen / DEPTH) - fallen) : 0;
  return lift > 0.05 ? out.map((l) => (l.role === 'air' ? l : { ...l, level: two(l.level + (l.role === 'bass' ? lift * 0.5 : lift)) })) : out;
}
