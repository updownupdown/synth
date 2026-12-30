/**
 * One player at one keyboard: bass, a repeating figure, and now and then a tune over it.
 *
 * The three used to be separate layers, each with its own clock and its own dice, and that is what
 * made them sound random. Here they share one clock, one harmony and one idea:
 * - the figure is invented once and then kept; a new chord moves its notes to the nearest ones,
 *   it does not make a new figure, and a chord always begins on the figure's first beat;
 * - the tune is one short idea: said, answered, said again a little changed, and then it rests while
 *   the figure goes on;
 * - near the end of a phrase both hands take a little time.
 */
import type { HandSpec } from './model';
import { tuneFor, type Round, type Sung } from './tune';

/** `round` and `pick` are there when the harmonies always come in the same order: the whole round, and which one of it this is. */
export interface Under { t: number; dur: number; bass: number; notes: number[]; scale: number[]; round?: Round & { seed: number }; pick?: number }
export type Put = (t: number, midi: number, vel: number, dur: number) => void;
/** `press`, where the song has a plan: how much is going on, 0..1. */
export interface Reach { lo: number; hi: number; press?: number }

interface Finger { slot: number; band: number; at: number; bass: boolean; vel: number; twin: boolean; since?: number }
/** A tune is stored as gaps (in units) and moves (in steps of the scale), never as pitches. */
export interface Idea { gaps: number[]; moves: number[]; lean: number }
interface Said { gap: number; move: number; to: 'near' | 'lean' | 'open' | 'home'; loud: number; first: number | null; last: boolean }

const mod = (a: number, n = 12): number => ((a % n) + n) % n;
const near = (list: number[], x: number): number => list.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), list[0]);
const ladder = (classes: number[], lo: number, hi: number): number[] => {
  const set = new Set(classes.map((c) => mod(c)));
  const out: number[] = [];
  for (let m = Math.ceil(lo); m <= hi; m++) if (set.has(m % 12)) out.push(m);
  return out;
};

/**
 * One scale at a time: where the harmony holds a note from outside the scale, that note takes the place of its neighbour.
 * Both together would let the tune crawl along in semitones.
 */
export const fitted = (scale: number[], tones: number[]): number[] => {
  const t = new Set(tones.map((x) => mod(x)));
  const out = [...t].filter((x) => !scale.some((y) => mod(y) === x));
  return [...scale.map((x) => mod(x)).filter((x) => t.has(x) || !out.some((y) => mod(x - y) === 1 || mod(y - x) === 1)), ...out];
};

/**
 * Habits of a pianist's right hand, counted over many phrases of slow piano music: after a move of
 * -4..4 steps of the scale, how often each next move follows. A step up is mostly carried on or taken
 * back, a step down turns, and a leap comes back to where it left from.
 */
const FIRST = [8, 5, 5, 16, 32, 21, 6, 6, 1];
const AFTER = [
  [1, 3, 1, 6, 30, 18, 8, 6, 28], [3, 1, 3, 8, 12, 5, 17, 49, 3], [0, 2, 4, 10, 24, 18, 40, 0, 2], [3, 5, 8, 18, 21, 36, 4, 3, 3], [3, 4, 6, 15, 51, 13, 5, 1, 3],
  [1, 3, 6, 26, 17, 38, 8, 0, 1], [7, 4, 19, 19, 33, 7, 7, 4, 0], [4, 24, 4, 7, 41, 4, 7, 4, 7], [45, 4, 1, 22, 22, 1, 1, 4, 1],
];
/** The same for lengths: one, two or three units. */
const LENGTH = [[70, 22, 7], [55, 35, 11], [46, 28, 26]];
const draw = (w: number[], u: number): number => { let x = u * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (x -= w[i]) > 0) i++; return i; };

/** How well a made-up idea holds together as something a hand would play and an ear would keep. */
export function sense(idea: Idea): number {
  const p = [0];
  for (const m of idea.moves) p.push(p[p.length - 1] + m);
  const n = p.length, top = Math.max(...p), low = Math.min(...p), at = p.indexOf(top) / (n - 1);
  let s = 0, like = 0;
  idea.moves.forEach((m, i) => { const row = i ? AFTER[idea.moves[i - 1] + 4] : FIRST; like += Math.log((row[m + 4] + 1) / 100); });
  s += 1.1 * (like / idea.moves.length + 1.6); // a likely hand
  s -= Math.abs(top - low - 4) * 0.7 + (Math.abs(idea.moves[0]) >= 3 ? 1 : 0); // from the lowest to the highest about a fifth or sixth
  s -= Math.max(0, p.filter((q) => q === top).length - 2) * 0.8; // one summit
  s -= Math.abs(at - 0.4) * 2; // and it comes a little before the middle
  const same = idea.moves.filter((m) => m === 0).length / idea.moves.length;
  s -= Math.abs(same - 0.25) * 3;
  const far = idea.moves.filter((m) => Math.abs(m) >= 3).length;
  s -= Math.max(0, far - 1) * 1.6 + far * 0.5 + (Math.abs(idea.moves[idea.moves.length - 1]) >= 3 ? 1 : 0); // steps carry it, one leap at most stands out
  s += p[n - 1] <= p[0] ? 0.6 : -0.4; // it comes down in the end
  const kinds = new Set(idea.gaps.slice(0, -1)).size;
  s += kinds === 2 ? 1 : kinds === 1 ? -0.4 : 0; // two lengths make a rhythm
  const inner = idea.gaps.slice(0, -1), quick = inner.filter((g) => g === 1).length / inner.length;
  s -= Math.abs(quick - 0.68) * 3 + Math.max(0, inner.filter((g) => g > 2).length - 1); // mostly quick, once or twice held
  // a small figure inside it that comes twice is what makes it stick
  for (let i = 0; i + 3 < idea.moves.length; i++) if (idea.moves[i] === idea.moves[i + 2] && idea.moves[i + 1] === idea.moves[i + 3] && idea.moves[i] !== idea.moves[i + 1]) { s += 0.7; break; }
  return s;
}
export function invent(rnd: () => number, len: number): Idea {
  let best: Idea | null = null, most = -Infinity;
  for (let k = 0; k < 80; k++) {
    const gaps: number[] = [], moves: number[] = [];
    let g = rnd() < 0.6 ? 0 : 1, m = 4;
    for (let i = 0; i < len; i++) { gaps.push(g + 1); g = draw(LENGTH[g], rnd()); }
    gaps[len - 1] = 4;
    for (let i = 0; i < len - 1; i++) { m = draw(i ? AFTER[m] : FIRST, rnd()); moves.push(m - 4); }
    const idea = { gaps, moves, lean: rnd() < 0.55 ? 1 + ((rnd() * (len - 2)) | 0) : -1 }, s = sense(idea) + rnd() * 0.8;
    if (s > most) { most = s; best = idea; }
  }
  return best!;
}

export class Hand {
  private fingers: Finger[] | null = null;
  /** The figure as it was first played. What sounds later is always some of it. */
  private idea0: Finger[] = [];
  /** Notes the figure gains when it is driven on: between the others, always in the same order. */
  private more: Finger[] = [];
  /** Rounds of its own small walk so far. */
  private walk = 0;
  /** How much was going on the last time round. */
  private drive = -1;
  /** Notes struck one slot after another without a gap. */
  private row = 0;
  private idea: Idea | null = null;
  private told = 0;
  private queue: Array<{ at: number; s: Said }> = [];
  /** Units written so far, and when the tune speaks next. */
  private now = 0;
  private next = -1;
  private line: number | null = null;
  private from: number | null = null;
  private start: number | null = null;
  private turn = 0;
  private swing: number;
  private slots = 0;
  /** How often the round has begun under this hand, and the harmony it was last counted on. */
  private rounds = -1;
  private counted = -1;
  constructor(private readonly rnd: () => number) { this.swing = rnd() * 6.28; }

  /**
   * Seconds of one round of the figure under this chord. Whole rounds fill the chord where that changes the pace by
   * less than a third. Otherwise the hand keeps its pace: a short chord gets the first part of the figure, never a hurried one.
   */
  static round(h: HandSpec, c: { dur: number }): number {
    if (h.steady) return h.every;
    const sec = c.dur / Math.max(1, Math.round(c.dur / h.every)), pace = sec / h.every;
    return pace > 0.77 && pace < 1.31 ? sec : h.every * (pace < 1 ? 0.92 : 1.06);
  }

  private figure(h: HandSpec, reach: Reach): Finger[] {
    if (h.alone) return []; // nothing under the tune
    if (h.set) return h.set.map(([slot, band, at, since]) => ({ slot, band, at, bass: band === 0, vel: band === 0 ? 0.56 : slot % 4 === 0 ? 0.5 : 0.43, twin: false, since }));
    const r = this.rnd, out: Finger[] = [], octaves = reach.hi - reach.lo >= 19 && r() < 0.5;
    let way = r() < 0.5 ? 1 : -1, at = 0.2 + 0.3 * r(), lows = 0;
    for (let slot = 0; slot < h.slots; slot++) {
      const fill = h.fill[slot % h.fill.length];
      if (slot === 0) out.push({ slot, band: 0, at: 0, bass: true, vel: 0.62, twin: false });
      else if (r() < fill[0]) out.push({ slot, band: 0, at: lows++ % 3 === 2 ? 0 : r() < 0.7 ? 0.5 : 1, bass: false, vel: 0.44, twin: false }); // the low notes rock between the root, the fifth and the octave
      for (const band of [1, 2]) {
        if (r() >= fill[band]) continue;
        // the inner notes walk up and down, as a broken chord does
        at += way * (0.22 + 0.2 * r());
        if (at > 1) { at = 0.9 - 0.2 * r(); way = -1; }
        if (at < 0) { at = 0.1 + 0.2 * r(); way = 1; }
        out.push({ slot, band, at, bass: false, vel: slot === 0 ? 0.52 : 0.4 + 0.08 * r(), twin: octaves && band === 1 && r() < 0.6 });
      }
    }
    if (out.length < 3) out.push({ slot: h.slots >> 1, band: 1, at: 0.5, bass: false, vel: 0.44, twin: false }, { slot: 0, band: 1, at: 0.8, bass: false, vel: 0.46, twin: false });
    return out;
  }

  /**
   * A pattern is alive when one thing about it changes at a time: a note a little higher, one beat later, left out or back again.
   * At least two thirds of it stay as they were first heard, and when the harmonies come home it comes home too, nearly.
   */
  private vary(h: HandSpec, home: boolean): void {
    const r = this.rnd;

    let now = [...this.fingers!];
    const same = (f: Finger) => this.idea0.includes(f), lost = () => this.idea0.filter((f) => !now.includes(f));
    if (home) now = [...this.idea0];
    for (let n = home ? 1 : r() < 0.7 ? 1 : 0; n > 0; n--) {
      const free = now.filter((f) => !f.bass);
      if (!free.length) break;
      const f = free[(r() * free.length) | 0], i = now.indexOf(f), way = r();
      const taken = (slot: number) => now.some((q) => q.slot === slot && q.band === f.band);
      if (way < 0.4) now[i] = { ...f, at: Math.max(0, Math.min(1, f.at + (r() < 0.5 ? -1 : 1) * (0.18 + 0.2 * r()))) };
      else if (way < 0.65) { const slot = f.slot + (r() < 0.5 ? -1 : 1); if (slot > 0 && slot < h.slots && !taken(slot)) now[i] = { ...f, slot }; }
      else if (way < 0.85) { if (now.length > 0.7 * this.idea0.length && now.length > 3) now.splice(i, 1); }
      else { const back = lost(); if (back.length) now.push(back[(r() * back.length) | 0]); }
    }
    while (lost().length > this.idea0.length / 3) {
      // too far from the idea: something of it returns, in the place of what had replaced it
      const back = lost()[(r() * lost().length) | 0], odd = now.findIndex((f) => !same(f) && f.band === back.band);
      if (odd >= 0) now.splice(odd, 1);
      now.push(back);
    }
    this.fingers = now.sort((a, b) => a.slot - b.slot);
  }

  /** Statement, answer, statement again a little further on, answer that comes home; then a rest. */
  private speak(h: HandSpec, unit: number): void {
    const r = this.rnd, tune = h.tune!;
    if (!this.idea || this.told >= 3) { this.start = null; this.idea = invent(r, tune.notes[0] + ((r() * (tune.notes[1] - tune.notes[0] + 1)) | 0)); this.told = 0; }
    else if (this.told > 0 && r() < 0.6) {
      // the same idea, one thing about it changed
      const i = { gaps: [...this.idea.gaps], moves: [...this.idea.moves], lean: this.idea.lean }, k = (r() * (i.moves.length - 1)) | 0;
      if (r() < 0.5) i.moves[k] = i.moves[k] === 0 ? 1 : i.moves[k] - Math.sign(i.moves[k]); else i.gaps[k] = i.gaps[k] === 1 ? 2 : 1;
      if (sense(i) > sense(this.idea) - 2) this.idea = i;
    }
    const idea = this.idea;
    let at = this.next;
    const phrase = (shift: number, home: boolean, cut: number) => {
      const n = idea.moves.length + 1 - cut;
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        let move = i ? idea.moves[i - 1] : 0;
        if (home && i >= n - 2 && move >= 0) move = -1; // the answer turns down where the statement went on
        this.queue.push({ at, s: { gap: idea.gaps[i], move, to: last ? (home ? 'home' : 'open') : i === idea.lean ? 'lean' : 'near', loud: 1 - 0.16 * (i / n) + 0.05 * Math.min(2, Math.abs(move)), first: i ? null : shift, last } });
        at += last ? 0 : idea.gaps[i];
      }
      return idea.gaps.slice(0, n - 1).reduce((a, b) => a + b, 0) + 2;
    };
    const breath = (said: number, k: number) => { at += Math.max(3, Math.round((said * (1 - tune.share) * k) / tune.share)); };
    const rise = r() < 0.5 ? 1 : 2;
    let said = phrase(0, false, 0); breath(said, 0.55);
    said = phrase(0, true, 0); breath(said, 1.2);
    if (r() < 0.65) { said = phrase(rise, false, 0); breath(said, 0.55); if (r() < 0.5 && idea.moves.length > 3) { said = phrase(rise, false, 2); breath(said, 0.4); } said = phrase(0, true, 0); }
    breath(said, 1.6);
    this.next = at + Math.round(((r() * 6) / unit) * 0.5);
    this.told++;
  }

  /**
   * With a plan, the plan moves the figure: more notes and a wider reach on the way up, fewer on the way down. Only where the
   * line stands still does the figure take a small walk of its own, along one track: one note goes up a little each time round,
   * arrives, stays for a round, and is back where it was. Then another note may.
   */
  private climb(still: boolean): void {
    const free = this.idea0.filter((f) => !f.bass && f.at < 0.75);
    if (!still || !free.length) { this.fingers = this.idea0; this.walk = 0; return; }
    const n = this.walk++ % 6, f = free[Math.floor((this.walk - 1) / 6) % free.length], up = [0, 0.2, 0.4, 0.6, 0.6, 0][n];
    this.fingers = up ? this.idea0.map((q) => (q === f ? { ...q, at: Math.min(1, q.at + up) } : q)) : this.idea0;
  }

  /**
   * What is played of the figure at a given drive: the bass and the strong beats first, then the rest one by one, then the notes
   * between them. The order never changes, so a build adds and a release takes away, and nothing comes and goes by chance.
   */
  private driven(h: HandSpec, drive: number): Finger[] {
    const mine = this.fingers!;
    if (h.set || !h.even) {
      // in a fixed order, so a build adds and a release takes away, and nothing comes and goes by chance
      const rank = (f: Finger) => (f.bass ? -2 : f.slot === 0 ? -1 : f.slot % 4 === 0 ? 0 : f.slot % 2 === 0 ? 1 : 2) + f.slot / 100 + (f.band === 2 ? 0.5 : 0);
      const order = [...mine].sort((a, b) => rank(a) - rank(b)), least = h.set ? 0.6 : 0.42, share = least + (1 - least) * Math.min(1, drive / 0.6), extra = h.set ? 0 : Math.round(this.more.length * Math.max(0, (drive - 0.6) / 0.4));
      const now = [...order.slice(0, Math.max(2, Math.ceil(order.length * share))), ...this.more.filter((f) => !mine.some((q) => q.slot === f.slot && q.band === f.band)).slice(0, extra)];
      return now.sort((a, b) => a.slot - b.slot);
    }
    // the beat is never dropped: where it is quiet every second slot is struck, and the ones between fill in, spread evenly over the round, as it builds
    const wide = h.slots >= 8 ? 2 : 1, turn = (slot: number) => { let v = 0, d = 0.5; for (let n = Math.floor(slot / wide); n > 0; n >>= 1, d /= 2) v += (n & 1) * d; return v; };
    const now: Finger[] = [], thick = Math.min(1, Math.max(0, (drive - 0.4) / 0.4));
    for (let slot = 0; slot < h.slots; slot++) {
      const here = mine.filter((f) => f.slot === slot), on = slot % wide === 0 || turn(slot) < Math.max(0, (drive - 0.25) / 0.5);
      if (!on) { now.push(...here.filter((f) => f.bass)); continue; }
      const spare = this.more.filter((f) => f.slot === slot);
      const some = here.length ? here : spare.slice(0, 1), low = some.find((f) => f.bass);
      // one note a beat, two where the music is full
      now.push(...(low ? [low] : []), ...some.filter((f) => f !== low).slice(0, thick > turn(slot + wide) ? 3 : 1));
      if (thick > 0.4 + 0.6 * turn(slot) && here.length < 2) now.push(...spare.filter((f) => !here.some((q) => q.band === f.band) && !now.includes(f)).slice(0, 1));
    }
    return now;
  }

  /** Writes one round of the figure under a chord. `from` leaves out what is already past. */
  write(h: HandSpec, reach: Reach, c: Under, t0: number, sec: number, from: number, put: Put): void {
    const r = this.rnd;
    if (c.round && c.t !== this.counted) { if (c.pick === 0 || this.rounds < 0) this.rounds++; this.counted = c.t; }
    const drive = reach.press, going = drive === undefined ? undefined : this.drive < 0 ? 0 : drive - this.drive;
    if (!this.fingers || this.slots !== h.slots) {
      this.fingers = this.figure(h, reach); this.idea0 = this.fingers; this.slots = h.slots; this.row = 0;
      const bare = Array.from({ length: h.slots }, (_, i) => i).filter((i) => i > 0 && !this.fingers!.some((f) => f.slot === i));
const add = [...bare.filter((i) => i % 2 === 0).map((slot) => [slot, 1]), ...bare.filter((i) => i % 2).map((slot) => [slot, 1]), ...Array.from({ length: h.slots }, (_, i) => i).filter((i) => i % 2 === 0 && !this.fingers!.some((f) => f.slot === i && f.band === 2)).map((slot) => [slot, 2])];
      this.more = drive === undefined || h.set || h.alone ? [] : add.map(([slot, band]) => ({ slot, band, at: 0.25 + 0.55 * r(), bass: false, vel: 0.4, twin: false }));
    } else if (!h.set && !h.alone && !(t0 < from - 0.02)) { if (going === undefined) this.vary(h, c.pick === 0 && t0 - c.t < 0.05); else this.climb(Math.abs(going) < 0.012); }
    if (drive !== undefined) this.drive = drive;
    const playing = drive === undefined || h.alone ? this.fingers : this.driven(h, drive);
    // a wider reach and a firmer touch
    const wide = drive === undefined || h.set ? 1 : 0.72 + 0.4 * drive, touch = drive === undefined ? 1 : 0.64 + 0.44 * drive;
    const slot = sec / h.slots, sub = h.tune ? Math.max(1, Math.round(slot / 0.3)) : 1, units = h.slots * sub, unit = sec / units;
    const speaking: Array<{ u: number; s: Said }> = [];
    const sung = h.tune?.round && c.round && c.pick !== undefined ? this.sing(h, c) : null;
    if (h.tune && !sung) {
      if (this.next < 0) this.next = this.now + units * (1 + ((r() * 2) | 0));
      while (this.next < this.now + units) this.speak(h, unit);
      while (this.queue.length && this.queue[0].at < this.now + units) { const q = this.queue.shift()!; speaking.push({ u: q.at - this.now, s: q.s }); }
    }
    // time: even, but both hands linger where a phrase ends
    const w = Array.from({ length: units }, () => 1);
    for (const q of speaking) if (q.s.last) { w[Math.max(0, q.u - 1)] *= 1 + 0.12 * h.free; w[q.u] *= 1 + 0.27 * h.free; }
    if (sung?.length && c.pick === c.round!.chords.length - 1 && t0 - c.t < 0.05) { w[0] *= 1 + 0.3 * h.free; if (units > 1) w[1] *= 1 + 0.15 * h.free; }
    for (let i = 0; i < units; i++) w[i] *= 1 + 0.035 * h.free * Math.sin(this.swing + (this.now + i) * 0.7);
    const sum = w.reduce((a, b) => a + b, 0), when = [0];
    for (const x of w) when.push(when[when.length - 1] + (x * sec) / sum);

    const end = c.t + c.dur, tones = [c.bass, ...c.notes], third = (reach.hi - reach.lo) / 3;
    const close = reach.hi - reach.lo <= 16; // a small figure stays under one hand
    const bands: Array<[number, number]> = close ? [[reach.lo, reach.lo + 11], [reach.lo + 3, reach.hi], [reach.lo + 6, reach.hi]] : [[reach.lo, reach.lo + Math.max(11, third)], [reach.lo + Math.max(8, third * 0.9), reach.lo + Math.max(19, third * 2)], [reach.lo + Math.max(14, third * 1.8), Math.max(reach.hi, reach.lo + 24)]];
    const arc = 0.9 + 0.1 * Math.sin(this.swing + this.turn * 0.9), quiet = speaking.length > 0 || !!sung?.length, struck = new Map<number, number[]>();
    const thin = !quiet && !h.set && this.turn % 5 === 4 && r() < 0.5; // now and then only the first half is played
    // a figure that is written out keeps its shape: every height in it gets a note of its own
    const own = new Map<string, number>();
    if (h.set) for (const band of [1, 2]) {
      const lo = Math.max(48, bands[band][0]), hi = bands[band][1], pool = ladder(tones, lo, hi);
      for (const at of [...new Set(this.fingers.filter((f) => f.band === band).map((f) => f.at))].sort((a, b) => a - b)) {
        const left = pool.filter((q) => ![...own].some(([k, v]) => k.startsWith(`${band}:`) && v >= q));
        if (left.length) own.set(`${band}:${at}`, near(left, lo + at * (hi - lo)));
      }
    }
    const heard = new Map<number, number>();
    const scrap = !h.steady && end - t0 < 0.4 * sec && t0 - c.t > 0.05; // too little is left for another round: the last one rings
    for (const f of playing) {
      if (scrap || t0 + when[f.slot * sub] > end - 0.09) continue;
      if (f.since && f.since > Math.max(0, this.rounds)) continue; // the figure grows by a note when the round comes back
      if (h.breathe && f.slot > 0 && c.round && c.pick === c.round.chords.length - 1 && t0 + sec > end - 0.1 && t0 - c.t > 0.05) continue; // home: the last turn is left to ring
      if (h.alone && t0 - c.t > 0.05) continue; // only where the harmony turns
      if (!f.bass && (drive !== undefined && h.even ? quiet && f.band === 2 && f.slot % 2 === 1 : r() > (drive === undefined ? h.keep : 1) - (quiet && f.band === 2 ? 0.45 : 0))) continue;
      if (thin && drive === undefined && f.slot >= h.slots / 2) continue;
      if (!h.set && !struck.has(f.slot)) {
        // a hand that never lifts turns into a clock: after a row of even notes it leaves one out
        this.row = f.slot > 0 && !struck.has(f.slot - 1) ? 0 : this.row + 1;
        if (this.row > 6 && !f.bass && r() < 0.6) { this.row = 0; continue; }
      }
      const [lo, top] = bands[f.band], hi = f.band ? Math.max(lo + 5, Math.round(reach.lo + (top - reach.lo) * wide)) : top;
      let m: number;
      if (f.band === 0) {
        const root = ladder([c.bass], reach.lo, reach.lo + 11)[0];
        const fifth = root + (tones.some((n) => mod(n - c.bass) === 7) ? 7 : 12);
        m = f.at === 0 ? root : f.at < 1 ? fifth : root + 12;
      } else {
        const have = struck.get(f.slot) ?? [], mine = own.get(`${f.band}:${f.at}`);
        const pool = ladder(tones, Math.max(48, lo), hi).filter((q) => have.every((o) => Math.abs(o - q) > 2 && Math.abs(o - q) !== 13));
        if (!pool.length) continue;
        // every note of the chord gets its turn before one comes back, or a plain chord may never show whether it is major or minor
        const aim = Math.max(48, lo) + f.at * (hi - Math.max(48, lo)), cost = (q: number) => Math.abs(q - aim) + 3.5 * (heard.get(mod(q)) ?? 0);
        m = mine ?? pool.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      }
      const t = t0 + when[f.slot * sub] + (f.bass ? 0 : 0.008 + 0.014 * r());
      struck.set(f.slot, [...(struck.get(f.slot) ?? []), m]);
      heard.set(mod(m), (heard.get(mod(m)) ?? 0) + (f.band === 0 ? 0.5 : 1));
      if (t < from - 0.02) continue;
      const vel = f.vel * arc * touch * (quiet ? 0.86 : 1) * (0.92 + 0.16 * r()), dur = Math.max(0.3, Math.min(end - t, f.band === 0 ? sec * 1.05 : sec));
      put(t, m, m < 50 && h.soft ? vel * Math.pow(10, -h.soft / 28) : vel, dur);
      if (f.twin && m + 12 <= reach.hi + 5 && !struck.get(f.slot)!.includes(m + 12)) put(t + 0.012, m + 12, vel * 0.8, dur);
    }
    if (h.tune && sung) this.voice(h, c, sung, t0, sec, when, from, put);
    else if (h.tune) {
      const { lo, hi } = h.tune, all = ladder(fitted(c.scale, tones), lo - 3, hi + 3), chord = ladder(tones, lo - 3, hi + 3), rest = ladder([c.bass, ...c.notes.filter((n) => [3, 4, 7].includes(mod(n - c.bass)))], lo - 3, hi + 3);
      speaking.forEach((q, i) => {
        const s = q.s;
        let m: number;
        if (s.first !== null) {
          // a phrase starts where the last one started, or a step or two along from there
          if (this.start === null) {
            // the whole idea lies in the middle of the tune's range, wherever it begins
            const p = [0];
            for (const v of this.idea!.moves) p.push(p[p.length - 1] + v);
            const mid = all.indexOf(near(all, (lo + hi) / 2)) - Math.round((Math.max(...p) + Math.min(...p)) / 2);
            this.start = near(chord, all[Math.max(0, Math.min(all.length - 1, mid))]);
          }
          m = near(chord, all[Math.max(0, Math.min(all.length - 1, all.indexOf(near(all, this.start)) + s.first))]);
        } else {
          const k = all.indexOf(near(all, this.line ?? (lo + hi) / 2));
          let j = k + s.move;
          if (j < 0 || j >= all.length) j = k - s.move;
          m = all[Math.max(0, Math.min(all.length - 1, j))];
          if (s.to === 'home') { const r1 = near(rest.length ? rest : chord, m); m = Math.abs(r1 - m) <= 3 ? r1 : near(chord, m); } // it arrives
          else if (s.to === 'open') m = near(chord, m); // it stops, but not at the root
          else if (s.to === 'lean') { const goal = near(chord, m), up = all[Math.min(all.length - 1, all.indexOf(goal) + 1)]; m = up; } // it leans on the chord from above and the next note lets go
          else if (s.move !== 0 && s.gap > 1) { const c1 = near(chord, m); if (c1 !== this.line && Math.abs(c1 - m) <= 2) m = c1; } // where it stays longer it belongs to the chord
        }
        // two semitones on end the same way sound like a slide, not like a tune: the second one goes on to the next note
        if (this.line !== null && this.from !== null && s.first === null && Math.abs(m - this.line) === 1 && m - this.line === this.line - this.from) {
          const on = all[all.indexOf(near(all, m)) + (m > this.line ? 1 : -1)];
          if (on !== undefined) m = on;
        }
        this.from = s.first === null ? this.line : null;
        this.line = m;
        const t = t0 + when[q.u] + 0.012 + 0.014 * r();
        if (t < from - 0.02) return;
        const after = speaking[i + 1], len = s.last ? Math.min(3.2, Math.max(1.2, sec * 0.8)) : Math.max(0.25, (after ? t0 + when[after.u] - t : unit * s.gap) * 1.12);
        put(t, m, (0.74 + 0.012 * (m - (lo + hi) / 2)) * s.loud * (0.95 + 0.1 * r()), len);
      });
    }
    this.now += units;
    this.turn++;
  }

  /** The part of the round's tune that lies over this harmony. The tune comes back with the round and only what is around it changes. */
  private sing(h: HandSpec, c: Under): Sung[] {
    const round = c.round!, pick = c.pick!;
    const plan = h.tune!.round!, turn = this.rounds % plan.length;
    if (plan[turn] === 0) return [];
    const line = tuneFor(round, round.seed + 7919 * Math.floor(this.rounds / (plan.length * 2)), h.tune!, h.tune!.bar ?? 4, h.alone);
    return line.filter((n) => n.of === pick && (plan[turn] !== 1 || n.rank === 0));
  }

  private voice(h: HandSpec, c: Under, line: Sung[], t0: number, sec: number, when: number[], from: number, put: Put): void {
    const r = this.rnd, { lo, hi } = h.tune!, units = when.length - 1, level = h.tune!.round![this.rounds % h.tune!.round!.length];
    const under = ladder([c.bass, ...c.notes], lo - 14, hi);
    for (const n of line) {
      const u = ((n.at * c.dur - (t0 - c.t)) / sec) * units;
      if (u < -0.01 || u >= units - 0.01) continue; // another turn of the figure plays it
      const i = Math.max(0, Math.floor(u + 0.01)), t = t0 + when[i] + (when[i + 1] - when[i]) * Math.max(0, u - i) + 0.012 + 0.012 * r();
      if (t < from - 0.02) continue;
      // the pedal: a note of the chord rings on under the ones that follow, a passing one is let go
      const belongs = [c.bass, ...c.notes].some((q) => mod(n.midi - q) === 0), left = c.t + c.dur - t;
      const dur = Math.max(0.35, belongs ? Math.min(left, h.alone ? 9 : Math.max(n.len * c.dur, 2.4)) : n.len * c.dur), vel = (0.72 + 0.012 * (n.midi - (lo + hi) / 2)) * n.loud * (0.96 + 0.08 * r());
      put(t, n.midi, vel, dur);
      // the third time of saying, the arrivals get a second voice a third or a sixth below
      if ((level >= 3 || (h.alone && r() < 0.65)) && n.rank === 0) { const m = under.filter((q) => n.midi - q >= 3 && n.midi - q <= 9 && n.midi - q !== 6).pop(); if (m) put(t + 0.01, m, vel * 0.72, dur); }
    }
  }
}
