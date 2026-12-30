/**
 * Writes the music. Given a moment (layers, harmony, room), it plans harmonies ahead of time
 * and lets every layer play at its own pace over them. The output is a stream of notes and
 * strip changes, so the live app and the offline renderer perform identically.
 */
import { Hand } from './hand';
import type { Round } from './tune';
import { UNDER, type Job, type Lead } from './harmonist';
import { dbToGain, mulberry, type Breath, type Chord, type Harmony, type Layer, type Note, type Phrase, type Song, type Space, type Tape } from './model';

/** Everything that sounds at one place between the songs. */
export interface Moment {
  harmony: Harmony;
  layers: Layer[];
  space: Space;
  tape: Tape;
  breath?: Breath;
}

export interface PlannedChord {
  id: number;
  t: number;
  dur: number;
  tonic: number;
  scale: number[];
  /** Bass pitch class and the pitch classes above it, 0 = C. */
  bass: number;
  notes: number[];
  home: number[];
  /** Lasting name of a harmony that was written beforehand. */
  tag?: string;
  /** Every pitch class that sounds while this harmony lasts, fixed layers included. */
  sounding: number[];
  /** Where harmonies always come in the same order: all of them, a seed for what is made up over them, and which one this is. */
  round?: Round & { seed: number };
  pick?: number;
  /** Seconds the deep bass may sound here, 0 = it rests. Left out where nothing limits it. */
  deep?: number;
  /** The bass goes round these under the held notes. */
  figure?: Array<{ bass: number; sec: number }>;
  /** Written by core/harmonist.ts, between songs: what the chord does, the parts whose tune is written, who has it here, and its notes. */
  job?: Job;
  singers?: string[];
  lead?: string | null;
  line?: Lead[];
  /** The bass steps on to this note so many seconds before the harmony ends. */
  into?: { bass: number; sec: number };
}

export type Command =
  | { k: 'layer'; slot: number; layer: Layer; sec: number }
  | { k: 'trim'; slot: number; gain: number; sec: number }
  | { k: 'clear'; slot: number }
  | { k: 'space'; space: Space; sec: number }
  | { k: 'tape'; tape: Tape; sec: number }
  | { k: 'phrases'; phrases: Phrase[] }
  | { k: 'notes'; notes: Note[] }
  | { k: 'cut'; sec: number };

/** What the conductor needs from whatever plays it. SynthCore satisfies it. */
export interface Player {
  setLayer(slot: number, layer: Layer, sec?: number): void;
  setTrim(slot: number, gain: number, sec: number): void;
  clearLayer(slot: number): void;
  setSpace(p: Space, sec?: number): void;
  setTape(p: Tape, sec?: number): void;
  /** Phrases to come; any known one that starts at or after the first of these is replaced. */
  setPhrases(p: Phrase[]): void;
  play(notes: Note[]): void;
  forget(slot?: number): void;
  release(slot: number, sec: number): void;
}

export function perform(p: Player, commands: Command[]): void {
  for (const c of commands) {
    switch (c.k) {
      case 'layer': p.setLayer(c.slot, c.layer, c.sec); break;
      case 'trim': p.setTrim(c.slot, c.gain, c.sec); break;
      case 'clear': p.clearLayer(c.slot); break;
      case 'space': p.setSpace(c.space, c.sec); break;
      case 'tape': p.setTape(c.tape, c.sec); break;
      case 'phrases': p.setPhrases(c.phrases); break;
      case 'notes': p.play(c.notes); break;
      case 'cut': p.forget(); p.release(-1, c.sec); break;
    }
  }
}

interface Part {
  slot: number;
  layer: Layer;
  /** Its chance, drawn from `luck`, which starts anew with every harmony of a written evening (`mark`). */
  rnd: () => number;
  luck: () => number;
  mark: number;
  next: number;
  /** Held voices: current pitch and when each is due to move. */
  held: number[];
  due: number[];
  count: number;
  cycles: number[];
  offsets: number[];
  walk: number;
  left: number;
  gone: number;
  hand?: Hand;
}

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
};
const TAU = Math.PI * 2;
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Every note of the given pitch classes between two pitches. */
export function spread(classes: number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  const set = new Set(classes.map((c) => mod(c, 12)));
  for (let m = Math.ceil(lo); m <= hi; m++) if (set.has(m % 12)) out.push(m);
  return out;
}

/** What a harmony is made of. How often each chord comes and how long it stays may drift freely. */
const gist = (h: Harmony): string => JSON.stringify([h.tonic, h.scale, h.home, h.chords.map((c) => [c.bass, c.notes])]);

/** The pitch classes the audible layers of a moment can actually play over a harmony. */
export function heardIn(m: Moment, c: Pick<PlannedChord, 'bass' | 'notes' | 'home' | 'figure'>): number[] {
  const layers = m.layers.filter((l) => l.role !== 'hits' && l.role !== 'air' && l.role !== 'roll');
  const loud = Math.max(...layers.map((l) => l.level));
  const out = new Set<number>();
  for (const l of layers) {
    if (l.level < loud - 26) continue;
    if (l.role === 'bass') { out.add(l.follow ? c.bass : c.home[0]); if (l.follow) for (const q of c.figure ?? []) out.add(q.bass); continue; }
    if (l.role === 'chords' || l.role === 'hand') out.add(c.bass);
    for (const n of spread(l.follow ? [c.bass, ...c.notes] : c.home, l.lo + (l.role === 'chords' ? 9 : 0), l.hi)) out.add(n % 12);
  }
  if (!out.size) for (const n of [c.bass, ...c.notes]) out.add(n);
  return [...out];
}

/** The moving bass of a chord, in sounding pitch classes. */
export const figureOf = (c: Chord, tonic: number): Pick<PlannedChord, 'figure'> => (c.figure ? { figure: c.figure.map((q) => ({ bass: mod(q.bass + tonic, 12), sec: q.sec })) } : {});

/** A round is a list of harmonies that always follow one another in that order and close on the last. */
export const isRound = (h: Harmony): boolean => !!h.loop && h.chords.length > 1 && h.chords.every((c, i) => (c.to?.[(i + 1) % h.chords.length] ?? 0) > 0.99);
const rounds = new WeakMap<Harmony, Round & { seed: number }>();
/** The round a harmony belongs to, in sounding pitch classes. */
export function roundOf(h: Harmony, seed: number): (Round & { seed: number }) | undefined {
  if (!isRound(h)) return undefined;
  const have = rounds.get(h);
  if (have && have.seed === seed) return have;
  const up = (n: number) => mod(n + h.tonic, 12);
  const made = { seed, scale: h.scale.map(up), chords: h.chords.map((c) => ({ bass: up(c.bass), notes: c.notes.map(up), sec: c.sec ?? 6 })) };
  rounds.set(h, made);
  return made;
}

/** Chooses what follows harmony `last` (-1 = nothing yet): the song's usual order where it has one, else by weight. */
export function pickChord(chords: Chord[], last: number, rnd: () => number): number {
  if (chords.length < 2) return 0;
  const usual = chords[last]?.to;
  const w = chords.map((c, i) => (i === last ? 0 : usual ? usual[i] ?? 0 : c.weight ?? 1));
  let sum = w.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) { chords.forEach((c, i) => { w[i] = i === last ? 0 : c.weight ?? 1; }); sum = w.reduce((a, b) => a + b, 0); }
  let r = rnd() * sum;
  let pick = 0;
  while (pick < w.length - 1 && (w[pick] === 0 || (r -= w[pick]) > 0)) pick++;
  return pick === last ? (pick + 1) % chords.length : pick;
}
/** How long it stays. A pulse makes it a whole number of bars. */
export function holdOf(m: Moment, pick: number, rnd: () => number): number {
  const h = m.harmony;
  const c = h.chords[pick];
  const dur = c?.sec ? c.sec * (h.loop ? 0.985 + 0.03 * rnd() : 0.92 + 0.16 * rnd()) : h.hold[0] + (h.hold[1] - h.hold[0]) * rnd();
  const beat = m.layers.find((l) => l.role === 'pulse' && l.step > 0);
  if (beat && beat.step >= 1) return Math.max(2, Math.round(dur / beat.step)) * beat.step; // slow broken chords: a harmony is one figure, of any length
  return Math.max(0.8, beat ? Math.max(4, Math.round(dur / beat.step / 4) * 4) * beat.step : dur);
}

/** Smallest interval that still sounds clear at a pitch. */
const room = (m: number): number => (m < 43 ? 12 : m < 52 ? 7 : m < 60 ? 3 : 2);

/**
 * Decides where the deep bass plays. It comes with a harmony, stays a while and leaves, so that it is
 * something that happens and not a floor of hum.
 */
export function rests(rnd: () => number): (m: Moment, dur: number) => number | undefined {
  let on = false, left = -1;
  return (m, dur) => {
    const l = m.layers.reduce<Layer | null>((x, q) => (q.role === 'bass' && (!x || q.level > x.level) ? q : x), null), b = l?.budget;
    if (!b || b.share >= 0.97) return undefined;
    const stay = () => b.stay * (0.6 + 0.4 * rnd()), away = () => (b.stay * 0.8 * (1 - b.share)) / b.share * (0.75 + 0.5 * rnd());
    if (left < 0) { on = rnd() < b.share * 0.6; left = (on ? stay() : away()) * (0.4 + 0.6 * rnd()); }
    else if (left < Math.min(1.5, dur * 0.3)) { on = !on; left = on ? stay() : away(); }
    const now = on ? Math.min(dur, Math.max(left, Math.min(dur, 3))) : 0;
    left = on && dur > left + 1.5 ? 0 : left - dur;
    if (left <= 0) left = 0;
    return now;
  };
}

/** The sixteen beats of a bar, strongest first. */
const WEIGHT = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];

export class Conductor {
  private readonly parts = new Map<string, Part>();
  private readonly free: number[] = [];
  private moment: Moment | null = null;
  private rnd: () => number;
  private low = rests(mulberry(7));
  private chordId = 0;
  private lastPick = -1;
  /** Harmonies already decided, oldest first. */
  plan: PlannedChord[] = [];
  private out: Command[] = [];
  private notes: Note[] = [];
  /** The swells to come, laid over the harmonies. */
  private phrases: Phrase[] = [];
  /** The plan was written beforehand, so nothing here may change it. */
  private written = false;
  /** The part being written plays under a harmony from core/harmonist.ts. */
  private led = false;
  /** What the strands are holding, so that they can keep out of each other's way. */
  private held: Array<{ slot: number; midi: number; until: number; level: number }> = [];

  constructor(private seed = 1, slots = 24) {
    this.rnd = mulberry(seed);
    this.low = rests(mulberry(seed ^ 0x5bd1));
    for (let i = slots - 1; i >= 0; i--) this.free.push(i);
  }

  /** Moves to a new moment over `sec` seconds. Layers present in both glide, others fade. */
  aim(m: Moment, now: number, sec: number): void {
    const first = this.moment === null;
    if (!first && !this.written && gist(m.harmony) !== gist(this.moment!.harmony)) this.rethink(now + 1);
    if (!first && breathOf(m) !== breathOf(this.moment!)) this.phrases = this.phrases.filter((q) => q.t <= now + 0.5);
    this.moment = m;
    // what is already planned will be played by these layers, so its names follow them
    if (!this.written) this.plan = this.plan.map((c) => (c.t > now ? { ...c, sounding: heardIn(m, c) } : c));
    const seen = new Set<string>();
    for (const layer of m.layers) {
      seen.add(layer.id);
      let p = this.parts.get(layer.id);
      if (p) {
        if (p.gone < Infinity) { p.gone = Infinity; this.out.push({ k: 'trim', slot: p.slot, gain: 1, sec }); }
        p.layer = layer;
        this.out.push({ k: 'layer', slot: p.slot, layer, sec });
        continue;
      }
      const slot = this.free.pop();
      if (slot === undefined) continue;
      const own: Part = {
        slot, layer, rnd: () => own.luck(), luck: mulberry(hash(layer.id) ^ Math.imul(this.seed, 2654435761)), mark: NaN, next: now, held: [], due: [], count: 0,
        cycles: [], offsets: [], walk: -1, left: 0, gone: Infinity,
      };
      p = own;
      this.parts.set(layer.id, p);
      this.out.push({ k: 'layer', slot, layer, sec: 0.02 }, { k: 'trim', slot, gain: first ? 1 : 0, sec: 0 });
      if (!first) this.out.push({ k: 'trim', slot, gain: 1, sec });
    }
    for (const [id, p] of this.parts) {
      if (!seen.has(id) && p.gone === Infinity) {
        p.gone = now + sec;
        this.out.push({ k: 'trim', slot: p.slot, gain: 0, sec });
      }
    }
    this.out.push({ k: 'space', space: m.space, sec }, { k: 'tape', tape: m.tape, sec });
  }

  /**
   * Plays harmonies that were written beforehand, `origin` being the time of their zero.
   * Null goes back to making them up. When this changes what should sound right now, the
   * old notes are let go instead of hanging over the new harmony.
   */
  follow(list: PlannedChord[] | null, origin: number, now: number): void {
    const was = this.written || this.plan.length ? this.chordAt(now) : null;
    this.written = list !== null;
    if (!list) { this.rethink(now + 1); return; }
    this.plan = list.filter((c) => c.t + c.dur + origin > now - 1).map((c) => ({ ...c, t: c.t + origin }));
    const is = this.chordAt(now);
    if (!was || !is || (was.bass === is.bass && was.tonic === is.tonic && was.notes.join() === is.notes.join())) return;
    this.held = [];
    this.phrases = [];
    this.out.push({ k: 'cut', sec: 0.6 });
    for (const p of this.parts.values()) { p.next = now; p.due = []; }
  }

  /** Throws away harmonies that start after `t`, so a new moment is heard soon. */
  rethink(t: number): void {
    this.plan = this.plan.filter((c) => c.t <= t);
    this.phrases = this.phrases.filter((q) => q.t <= t);
  }

  /** Jumps to a harmony that is already planned. */
  skipTo(id: number, t: number): void {
    const i = this.plan.findIndex((c) => c.id === id);
    if (i < 0) return;
    const by = t - this.plan[i].t;
    this.plan = this.plan.slice(i).map((c) => ({ ...c, t: c.t + by }));
    this.phrases = [];
    this.out.push({ k: 'cut', sec: 0.5 });
    for (const p of this.parts.values()) { p.next = t; p.due = []; }
  }

  /** Stops what is sounding and starts afresh at `t`. */
  restart(t: number, fade = 0.6): void {
    this.plan = [];
    this.phrases = [];
    this.notes = [];
    this.held = [];
    this.out.push({ k: 'cut', sec: fade });
    for (const p of this.parts.values()) { p.next = t; p.held = []; p.due = []; p.left = 0; p.count = 0; }
  }

  reseed(seed: number): void {
    this.seed = seed;
    this.rnd = mulberry(seed);
    for (const [id, p] of this.parts) { p.luck = mulberry(hash(id) ^ Math.imul(seed, 2654435761)); p.mark = NaN; p.cycles = []; }
  }

  /** Chance at a time of a written evening: it hangs on the harmony there, which keeps its name wherever its place lies in the evening. */
  private luckAt(t: number): number {
    const c = this.chordAt(t + 0.02);
    return c ? hash(`${c.tag ?? c.id}`) + Math.round((t - c.t) * 2) : 0;
  }

  chordAt(t: number): PlannedChord | null {
    let c: PlannedChord | null = this.plan[0] ?? null;
    for (const p of this.plan) { if (p.t <= t) c = p; else break; }
    return c;
  }

  /** Plans at least `count` harmonies past `t`. */
  ahead(t: number, count: number): PlannedChord[] {
    while (this.plan.filter((c) => c.t > t).length < count) this.compose(t);
    return this.plan;
  }

  private compose(from: number): void {
    const h = this.moment!.harmony;
    const last = this.plan[this.plan.length - 1];
    const t = last ? last.t + last.dur : from;
    const list = h.chords;
    let pick = pickChord(list, this.lastPick, this.rnd);
    if (last && last.tonic !== h.tonic && list.length > 1) {
      // a new key is entered through the harmony that shares most notes with the last one
      const old = [last.bass, ...last.notes];
      const shared = list.map((c) => [c.bass, ...c.notes].filter((n) => old.includes(mod(n + h.tonic, 12))).length / (c.notes.length + 1));
      pick = shared.indexOf(Math.max(...shared));
    }
    this.lastPick = pick;
    const dur = holdOf(this.moment!, pick, this.rnd);
    const c = list[pick] ?? { bass: 0, notes: [0, 7] };
    const next = {
      id: ++this.chordId, t, dur, tonic: h.tonic, scale: h.scale.map((s) => mod(s + h.tonic, 12)),
      bass: mod(c.bass + h.tonic, 12), notes: c.notes.map((n) => mod(n + h.tonic, 12)), home: h.home.map((n) => mod(n + h.tonic, 12)),
      round: roundOf(h, this.seed), pick, deep: this.low(this.moment!, dur), ...figureOf(c, h.tonic),
    };
    this.plan.push({ ...next, sounding: heardIn(this.moment!, next) });
  }

  /** Level of the loudest layer, noise left out. */
  loudest(): number { return Math.max(-60, ...(this.moment?.layers ?? []).filter((l) => l.role !== 'air').map((l) => l.level)); }

  /** The layer playing on a strip. */
  layerOn(slot: number): Layer | null {
    for (const p of this.parts.values()) if (p.slot === slot) return p.layer;
    return null;
  }

  /** Writes everything that starts before `until` and returns it. */
  advance(until: number): Command[] {
    if (!this.moment) return this.take();
    const t0 = Math.min(...[...this.parts.values()].map((p) => p.next), until);
    while (this.plan.length === 0 || this.plan[this.plan.length - 1].t + this.plan[this.plan.length - 1].dur < until + 40) this.compose(t0);
    while (this.plan.length > 2 && this.plan[1].t < until - 60) this.plan.shift();
    this.breathe(t0, until + 1);
    this.held = this.held.filter((n) => n.until > t0);
    for (const [id, p] of this.parts) {
      if (p.gone < until) {
        this.out.push({ k: 'clear', slot: p.slot });
        this.free.push(p.slot);
        this.parts.delete(id);
        continue;
      }
      if (!this.written) { this.write(p, until); continue; }
      // harmony by harmony, each with luck of its own: whoever joins the evening late still hears the same notes
      for (let guard = 0; guard < 64 && p.next < until; guard++) {
        const c = this.chordAt(p.next + 0.02)!, mark = this.luckAt(c.t);
        if (p.mark !== mark) { p.mark = mark; p.luck = mulberry(hash(p.layer.id) ^ Math.imul(mark | 1, 2654435761)); }
        const was = p.next;
        this.write(p, Math.min(until, Math.max(was + 0.01, c.t + c.dur - 0.02)));
        if (p.next <= was) break;
      }
    }
    if (this.notes.length) { this.notes.sort((a, b) => a.t - b.t); this.out.push({ k: 'notes', notes: this.notes }); this.notes = []; }
    return this.take();
  }

  /**
   * Lays phrases over the harmonies: a phrase begins with a harmony wherever one changes near
   * the right moment, so that the music breathes in on the new chord.
   */
  private breathe(from: number, until: number): void {
    const b = this.moment!.breath;
    while (this.phrases.length > 1 && this.phrases[0].t + this.phrases[0].len < from - 4) this.phrases.shift();
    if (!b || b.depth < 1) { if (this.phrases.length) { this.phrases = []; this.out.push({ k: 'phrases', phrases: [{ t: from, len: 1e9, depth: 0, rise: 0.5, share: [1, 1, 1, 1] }] }); } return; }
    const fresh: Phrase[] = [];
    for (;;) {
      const last = this.phrases[this.phrases.length - 1];
      const c0 = this.chordAt(from)!;
      const t = last ? last.t + last.len : c0.t + Math.floor(Math.max(0, from - c0.t) / b.every) * b.every;
      if (t > until) break;
      // the same moment of the same evening always breathes the same way
      const r = mulberry(this.written ? this.luckAt(t) : Math.round(t * 50) ^ this.seed);
      let len = b.every * Math.exp((r() - 0.5) * 1.1 * b.loose);
      let miss = 0.28 * b.every;
      for (const c of this.plan) {
        for (const e of [c.t, c.t + c.dur]) {
          const d = Math.abs(e - t - len);
          if (d < miss && e - t > 0.45 * b.every) { miss = d; len = e - t; }
        }
      }
      const q = { t, len, depth: b.depth * (1 + (r() - 0.5) * 0.9 * b.loose), rise: Math.max(0.08, Math.min(0.8, b.rise * (1 + (r() - 0.5) * 0.6 * b.loose))), share: b.share };
      this.phrases.push(q);
      fresh.push(q);
    }
    if (fresh.length) this.out.push({ k: 'phrases', phrases: fresh });
  }
  private phraseAt(t: number): Phrase | null {
    for (const q of this.phrases) if (t < q.t + q.len - 0.05) return q;
    return null;
  }

  private take(): Command[] { const o = this.out; this.out = []; return o; }

  private put(p: Part, t: number, midi: number, vel: number, dur: number, attack?: number, release?: number): void {
    if (!Number.isFinite(midi + t + dur + vel)) return; // never let a broken number reach the sound
    this.notes.push({ t, slot: p.slot, midi, vel: Math.max(0.05, Math.min(1, vel)), dur: Math.max(0.02, dur), attack, release });
    if (p.layer.role !== 'air' && p.layer.role !== 'hits' && p.layer.role !== 'roll') this.held.push({ slot: p.slot, midi, until: t + dur, level: LASTING.has(p.layer.role) ? p.layer.level : -99 });
  }

  private pool(l: Layer, c: PlannedChord): number[] {
    const v = this.clear(spread(l.follow ? [c.bass, ...c.notes] : c.home, l.lo, l.hi), c);
    return v.length ? v : this.clear(spread(c.scale, l.lo, Math.max(l.hi, l.lo + 11)), c);
  }
  /**
   * Keeps the bottom clean: close intervals down there beat against each other and turn to mud.
   * The lowest octaves hold the bass note alone, the next few notes at most a fifth above it.
   */
  private clear(pool: number[], c: PlannedChord): number[] {
    const low = this.root(c);
    const v = pool.filter((m) => m >= 53 || m % 12 === low || (m >= 45 && (m - low + 144) % 12 === 7));
    return v.length ? v : pool.filter((m) => m >= 45);
  }

  /** The note the bottom of the music rests on: the pedal where there is one, otherwise the chord's bass. */
  private root(c: PlannedChord): number {
    const b = this.moment!.layers.reduce<Layer | null>((x, l) => (l.role === 'bass' && (!x || l.level > x.level) ? l : x), null);
    return b && !b.follow ? c.home[0] : c.bass;
  }

  /**
   * The notes that can be held at `t` without lying a semitone or a minor ninth against another held note. Struck notes
   * may rub, because they fade. Two held ones grate for as long as they last. Below the staff the ear forgives nothing
   * else either (`clear`), and what is far quieter does not count.
   */
  private smooth(pool: number[], l: Layer, t: number, own: number[] = []): number[] {
    if (l.rub) return pool;
    const rubs = (m: number, o: number): boolean => { const d = Math.abs(m - o); return d === 1 || (d === 13 && Math.min(m, o) >= 48); };
    const near = this.held.filter((o) => o.level > l.level - 12 && o.until > t + 0.8);
    return pool.filter((m) => m < 48 || !(own.some((o) => rubs(m, o)) || near.some((o) => rubs(m, o.midi))));
  }
  /** Where the bass stays on one note under several harmonies, the held voices above leave that note to it. Doubled at the top it would never stop either. */
  private above(pool: number[], l: Layer, c: PlannedChord): number[] {
    const i = this.plan.indexOf(c);
    if (l.rub || l.lo < 55 || (this.plan[i - 1]?.bass !== c.bass && this.plan[i + 1]?.bass !== c.bass)) return pool;
    const rest = pool.filter((m) => m % 12 !== c.bass);
    return new Set(rest.map((m) => m % 12)).size > 1 ? rest : pool;
  }
  /** When a high steady tone may sound: one breath in a long harmony, every other short one. A tone like that is a colour, and without rests it is a whine. */
  private glint(l: Layer, t: number): { from: number; to: number } | null {
    if (!GLINT.has(l.inst) || l.lo + l.hi < 150 || !LASTING.has(l.role)) return null;
    const c = this.chordAt(t + 0.02)!, luck = mulberry(hash(l.id) ^ Math.imul(this.luckAt(c.t) | 1, 1597334677)), a = luck(), b = luck();
    if (c.dur < 18) return a < 0.5 ? { from: c.t, to: c.t + Math.min(c.dur, 12) } : { from: c.t + c.dur, to: c.t + c.dur };
    const len = Math.min(8 + 6 * b, c.dur * 0.5), every = Math.max(26, len * 2.4), n = Math.max(1, Math.round(c.dur / every)), step = c.dur / n, first = c.t + a * Math.max(0, step - len);
    for (let k = 0; k < n; k++) if (t < first + k * step + len - 1.5) return { from: first + k * step, to: first + k * step + len };
    return { from: c.t + c.dur, to: c.t + c.dur };
  }

  /** A pitch near `near` that leaves the other voices space. */
  private choose(p: Part, pool: number[], near: number, others: number[], fresh: number[] = []): number {
    let best = pool[0];
    let score = Infinity;
    for (const m of pool) {
      let s = Math.abs(m - near) * (this.led ? 0.9 : 0.5) + p.rnd() * (this.led ? 2 : 5); // where harmonies are written, every voice goes to its nearest note
      for (const o of others) { const d = Math.abs(o - m); if (d < room(Math.min(o, m))) s += d === 0 ? 40 : 14; }
      // other strands count too: a semitone rubs anywhere, a whole tone low down
      for (const o of this.held) {
        if (o.slot === p.slot) continue;
        const d = Math.abs(o.midi - m);
        if (d === 1) s += 24; else if ((d === 2 && m < 60) || (d === 13 && m < 72)) s += 9;
      }
      if (m === near) s += 1.5;
      if (fresh.includes(m % 12) && !others.some((o) => o % 12 === m % 12)) s -= 5;
      if (s < score) { score = s; best = m; }
    }
    return best;
  }

  /** What the harmony at `t` brings that the one before did not have. Somebody should say it, or the change is only on paper. */
  private fresh(t: number): number[] {
    const i = this.plan.findIndex((c) => c.t <= t + 0.3 && c.t + c.dur > t + 0.3), c = this.plan[i], b = this.plan[i - 1];
    if (!c || !b || t - c.t > 3) return [];
    const old = [b.bass, ...b.notes];
    return [c.bass, ...c.notes].filter((n) => !old.includes(n));
  }

  private voicing(p: Part, pool: number[], n: number, t?: number): number[] {
    const { lo, hi } = p.layer;
    const got: number[] = [];
    for (let i = 0; i < n; i++) {
      const near = p.held[i] ?? lo + ((hi - lo) * (i + 0.5)) / n;
      const fit = t === undefined ? pool : this.smooth(pool, p.layer, t, got);
      if (fit.length) got.push(this.choose(p, fit, near, got));
    }
    return got;
  }

  /** Plays what is written of the tune for this part between two times. */
  private sing(p: Part, c: PlannedChord, from: number, until: number, touch: 'breath' | 'key' | 'own'): void {
    const l = p.layer, r = p.rnd, mine = (c.line ?? []).filter((n) => n.by === l.id);
    mine.forEach((n, i) => {
      const t = c.t + n.at;
      if (t < from - 1e-4 || t >= Math.min(until, c.t + c.dur) - 1e-4) return;
      if (touch === 'key') { this.put(p, t + 0.012, n.midi, n.loud * 0.78, Math.max(n.dur, 1)); return; } // struck over its own figure it is heard at once: no louder than it needs
      const long = n.dur > 1.6, on = mine[i + 1];
      if (touch === 'own') { this.put(p, t + 0.02 * r(), n.midi, n.loud, n.dur + (on ? 0.1 : 0)); return; }
      this.put(p, t + 0.03 * r(), n.midi, n.loud * (0.96 + 0.08 * r()), n.dur + (on && on.at - n.at - n.dur < 0.05 ? 0.12 : 0), long ? Math.min(0.9, l.attack) : 0.28, long ? 1.8 : 0.5);
    });
  }

  private write(p: Part, until: number): void {
    const l = p.layer;
    const r = p.rnd;
    this.led = !!this.chordAt(p.next + 0.02)?.job;
    switch (l.role) {
      case 'drone': {
        const n = Math.max(1, Math.round(l.voices));
        for (let i = 0; i < n; i++) {
          if (p.due[i] === undefined) p.due[i] = p.next + r() * Math.min(1.5, l.attack * 0.5);
          let guard = 0;
          while (p.due[i] < until && guard++ < 64) {
            const t = p.due[i];
            const breath = this.glint(l, t);
            if (breath && t < breath.from - 0.01) { p.due[i] = breath.from + r() * 0.8; continue; }
            const c = this.chordAt(t)!;
            const others = p.held.filter((_, k) => k !== i && k < n);
            const pool = this.above(this.smooth(this.pool(l, c), l, t), l, c);
            if (!pool.length) { p.due[i] = t + Math.max(0.3, Math.min(2 + 2 * r(), c.t + c.dur - t)); continue; } // nothing it could hold would lie well: it waits
            const near = p.held[i] ?? l.lo + ((l.hi - l.lo) * (i + 0.5)) / n;
            let dur = Math.max(1, l.every * (0.65 + 0.7 * r()));
            if (breath) dur = Math.max(1.5, Math.min(dur, breath.to - t));
            // how long a note stays right: one that the next harmony shares is worth more than one it will push out
            const lasts = (q0: number): number => {
              if (!l.follow) return dur;
              for (const q of this.plan) {
                if (q.t <= t + 0.5) continue;
                if (q.t > t + dur) break;
                if (q.bass !== q0 % 12 && !q.notes.includes(q0 % 12)) return q.t - t;
              }
              return dur;
            };
            const longest = Math.max(...pool.map(lasts));
            const stays = pool.filter((q) => lasts(q) >= Math.min(longest, 2.5) && Math.abs(q - near) <= 7);
            const m = this.choose(p, stays.length ? stays : pool, near, others, this.fresh(t));
            p.held[i] = m;
            const cut = lasts(m) < dur;
            // one voice after another moves to the new chord, each under the end of its old note, so the sound never sinks in between
            if (cut) dur = lasts(m) + r() * 0.5 * Math.min(1, l.attack);
            const rise = Math.min(l.attack, Math.max(0.4, dur * 0.4));
            if (r() < l.busy) this.put(p, t, m, 0.72 + 0.28 * r(), dur, rise, cut ? Math.min(2.2, Math.max(l.release, rise * 1.2)) : l.legato ? Math.max(l.release, Math.min(3.5, rise * 1.2)) : undefined); // it lets go as slowly as the next note comes
            p.due[i] = t + dur;
          }
        }
        p.due.length = n; p.held.length = Math.min(p.held.length, n);
        p.next = Math.min(...p.due);
        break;
      }
      case 'pad': {
        const n = Math.max(1, Math.round(l.voices));
        for (let i = 0; i < n; i++) p.due[i] ??= p.next;
        for (let guard = 0; guard < 400; guard++) {
          let i = 0;
          for (let k = 1; k < n; k++) if (p.due[k] < p.due[i]) i = k;
          const t = p.due[i];
          if (t >= until) break;
          const c = this.chordAt(t + 0.02)!;
          const pool = this.smooth(this.pool(l, c), l, t);
          if (!pool.length) { p.due[i] = t + Math.max(0.3, Math.min(2.5, c.t + c.dur - t)); continue; }
          const holding = p.held.filter((_, k) => k !== i && k < n && p.due[k] > t + 0.05);
          // the nearest note of the chord that nobody holds yet, notes still missing first
          const near = p.held[i] ?? l.lo + ((l.hi - l.lo) * (i + 0.5)) / n;
          let m = -1;
          let least = Infinity;
          for (const q of pool) {
            let s = Math.abs(q - near);
            if (holding.includes(q)) s += 60;
            else if (holding.some((o) => o % 12 === q % 12)) s += 8;
            for (const o of holding) if (Math.abs(o - q) < room(Math.min(o, q))) s += 7;
            if (s < least) { least = s; m = q; }
          }
          // it stays for as long as the harmonies to come contain it
          let end = l.every > 0 ? t + l.every * 4 : Infinity;
          for (const q of this.plan) {
            if (q.t <= t + 0.02) continue;
            if (q.t >= end) break;
            const tones = l.follow ? [q.bass, ...q.notes] : q.home;
            if (!tones.includes(m % 12) || !this.clear([m], q).length) { end = q.t; break; }
          }
          // a note that every known harmony shares is taken up again now and then, one voice at a time
          const last = this.plan[this.plan.length - 1];
          end = Math.min(end, Math.max(t + 8, last.t + last.dur - 5 - 6.1 * i));
          p.held[i] = m;
          if (least < 60) this.put(p, t, m, 0.8 + 0.12 * r(), Math.max(0.3, end - t));
          // there is no note left for this voice: it holds nothing, so it must not keep one from the others, and it asks again at the next harmony
          else if (c.job) { delete p.held[i]; end = Math.min(end, c.t + c.dur); }
          p.due[i] = Math.max(t + 0.3, end);
        }
        p.due.length = n; p.held.length = Math.min(p.held.length, n);
        p.next = Math.min(...p.due);
        break;
      }
      case 'swell':
        while (l.breaths && p.next < until && this.chordAt(p.next + 0.02)?.singers?.includes(l.id)) {
          // the tune is written: this player has it where the voice leads, and is silent everywhere else
          const c = this.chordAt(p.next + 0.02)!;
          this.sing(p, c, p.next, until, 'breath');
          p.next = Math.min(until, c.t + c.dur);
        }
        while (l.breaths && p.next < until) {
          // one player with one pair of lungs: a phrase that rises and falls through the harmony, then silence
          const push = l.press ?? 0.6;
          if (p.left <= 0) {
            p.offsets = [Math.max(1, Math.round(l.breaths.notes * (0.35 + 0.5 * push + 0.55 * r())))];
            p.left = p.offsets[0];
            p.walk = r() < 0.65 ? 1 : -1;
          }
          const n = p.offsets[0] ?? 1, k = n - p.left, t = p.next, last = p.left === 1, c = this.chordAt(t + 0.05)!;
          const pool = this.smooth(this.pool(l, c), l, t);
          let len = (last ? 3.6 + 2.6 * r() : 1.5 + 1.9 * r()) * (n === 1 ? 1.25 : 1);
          const was = p.held[0], turn = k * 2 >= n ? -p.walk : p.walk, fresh = this.fresh(t);
          let best = -1, least = Infinity;
          for (const m of pool) {
            // it begins somewhere in the middle, on a note the harmony has just brought where there is one, and moves on by small steps
            let s = r() * 2.5;
            if (k === 0 || was === undefined) s += Math.abs(m - (l.lo * 0.55 + l.hi * 0.45)) * 0.35 - (fresh.includes(m % 12) ? 3 : 0) + (m === was ? 3 : 0);
            else { const d = (m - was) * turn; s += d === 0 ? 7 : d > 0 ? Math.abs(d - 3) : 3 + Math.abs(d + 2); }
            for (const q of this.plan) if (q.t > t + 0.4 && q.t < t + len * 0.6 && q.bass !== m % 12 && !q.notes.includes(m % 12)) { s += 5; break; }
            if (s < least) { least = s; best = m; }
          }
          if (best >= 0) {
            for (const q of this.plan) if (q.t > t + 0.8 && q.t < t + len && q.bass !== best % 12 && !q.notes.includes(best % 12)) { len = q.t - t; break; }
            const loud = (0.62 + 0.16 * Math.sin((Math.PI * (k + 0.6)) / n) + 0.14 * push) * (0.92 + 0.12 * r());
            this.put(p, t, best, loud, len + (last ? 0 : 0.15), k ? 0.35 + 0.25 * r() : Math.min(l.attack, len * 0.4) * (0.8 + 0.4 * r()), last ? Math.min(l.release, 2.6) : 0.7);
            // now and then a second player joins under the last note
            const under = last && l.voices > 1 && len > 2.8 && r() < 0.35 ? pool.filter((m) => best - m >= 3 && best - m <= 9) : [];
            if (under.length) this.put(p, t + 0.4 + 0.5 * r(), under[Math.floor(r() * under.length)], loud * 0.7, len - 0.9, 1.1, 2.4);
            p.held = [best];
          }
          p.left--;
          p.next = t + len;
          if (last || best < 0) {
            p.left = 0;
            // it rests, and comes back with a new harmony where one is near
            let on = p.next + l.breaths.rest * (1.5 - 0.7 * push) * (0.65 + 0.7 * r()) * (r() < 0.2 ? 1.8 : 1);
            for (const q of this.plan) if (Math.abs(q.t - on) < 4 && q.t > p.next + 4) { on = q.t + 0.3 + 0.9 * r(); break; }
            p.next = on;
          }
        }
        while (p.next < until && (this.moment!.breath?.depth ?? 0) >= 5) {
          // bowed together: every phrase is one stroke
          const q = this.phraseAt(p.next);
          if (!q) break;
          const at = Math.max(q.t, p.next);
          const len = q.t + q.len - at;
          const c = this.chordAt(at + Math.min(1, len * 0.2))!;
          const v = this.voicing(p, this.pool(l, c), Math.max(1, Math.round(l.voices)));
          v.forEach((m) => this.put(p, at + r() * 0.06 * len, m, 0.85 + 0.15 * r(), len * 0.96, Math.min(l.attack, len * 0.3), Math.min(l.release, len * 0.5)));
          p.held = v;
          p.next = q.t + q.len;
        }
        if (l.legato && p.next < until) {
          // every player has a bow of their own: strokes keep their tuned length, last across the changes of
          // harmony their note belongs to, and the next one has begun before the last is gone
          const n = Math.max(1, Math.round(l.voices));
          for (let i = 0; i < n; i++) p.due[i] ??= p.next + (i * l.every * 0.6) / n;
          for (let guard = 0; guard < 400; guard++) {
            let i = 0;
            for (let k = 1; k < n; k++) if (p.due[k] < p.due[i]) i = k;
            const t = p.due[i];
            if (t >= until) break;
            const c = this.chordAt(t + 0.05)!;
            const want = Math.max(1.5, l.every * (0.86 + 0.28 * r()));
            // how long each note stays right, up to one stroke
            const lasts = (m: number): number => {
              if (!l.follow) return want;
              for (const q of this.plan) {
                if (q.t <= t + 0.05) continue;
                if (q.t >= t + want) break;
                if (q.bass !== m % 12 && !q.notes.includes(m % 12)) return q.t - t;
              }
              return want;
            };
            const near = p.held[i] ?? l.lo + ((l.hi - l.lo) * (i + 0.5)) / n;
            const others = p.held.filter((_, k) => k !== i && k < n && p.due[k] > t + 0.3);
            const pool = this.smooth(this.pool(l, c), l, t);
            if (!pool.length) { p.due[i] = t + Math.max(0.3, Math.min(2.5, c.t + c.dur - t)); continue; }
            const longest = Math.max(...pool.map(lasts));
            if (longest < Math.min(1.6, want * 0.3)) {
              // the harmony is about to move on: the last bow is still fading, so this one waits for the new chord instead of a stub of a note
              p.due[i] = Math.max(t + 0.05, t + longest + 0.25 * r());
              continue;
            }
            const m = this.choose(p, pool.filter((q) => lasts(q) >= Math.min(longest, want * 0.4) - 0.01), near, others, this.fresh(t));
            p.held[i] = m;
            let len = Math.min(want, lasts(m));
            for (const q of this.plan) { const d = q.t - t; if (d > want * 0.7 && d < want * 1.25 && lasts(m) >= Math.min(d, want) - 0.01) { len = d; break; } } // it turns with the harmony where one is near
            const rise = Math.min(Math.max(l.attack, len * 0.28), 5, len * 0.45);
            const fall = Math.min(Math.max(l.release, rise * 1.3), lasts(m) < want ? 2.2 : 7); // a note the new chord doesn't hold is gone within two seconds
            // together they still swell, in long waves that never come at quite the same distance
            const u = t + len * 0.3;
            const wave = 0.5 + 0.3 * Math.sin((TAU * u) / (l.every * 1.45) + p.slot) + 0.2 * Math.sin((TAU * u) / (l.every * 2.6) + 1.7 * p.slot);
            const loud = (1 - 0.2 * l.busy * r()) * (0.6 + 0.4 * Math.max(0, wave));
            this.put(p, t, m, loud * (0.85 + 0.15 * r()), len, rise, fall);
            p.due[i] = t + Math.max(1, len - rise * 0.35); // the bows overlap
          }
          p.due.length = n; p.held.length = Math.min(p.held.length, n);
          p.next = Math.min(...p.due);
        }
        while (!l.legato && p.next < until) {
          // a stroke belongs to one harmony: it starts with it and is over before the next one is heard
          const c = this.chordAt(p.next + 0.05)!;
          const left = l.follow ? c.t + c.dur - p.next : l.every * (0.88 + 0.24 * r());
          const len = Math.max(0.8, left / Math.max(1, Math.round(left / l.every)));
          const v = this.voicing(p, this.pool(l, c), Math.max(1, Math.round(l.voices)));
          const loud = 1 - l.busy * 0.6 * r();
          v.forEach((m) => this.put(p, p.next + r() * 0.05 * Math.min(4, len), m, loud * (0.85 + 0.15 * r()), len * (0.95 - 0.3 * l.busy), Math.min(l.attack, len * 0.45), Math.min(l.release, len * 0.6)));
          p.held = v;
          p.next += len;
        }
        break;
      case 'bass':
        while (p.next < until) {
          const c = this.chordAt(p.next + 0.01)!;
          const into = p.next - c.t;
          if (l.budget && c.deep !== undefined && into > c.deep - 0.3) { p.next = c.t + c.dur; continue; } // it rests
          if (c.figure && l.follow) {
            // one step of its figure, tied to the next
            const whole = c.figure.reduce((s, q) => s + q.sec, 0);
            let at = into % whole, i = 0;
            if (whole - at < 0.02) at = 0;
            while (i < c.figure.length - 1 && at >= c.figure[i].sec - 0.02) at -= c.figure[i++].sec;
            const len = Math.max(0.2, Math.min(c.figure[i].sec - at, c.t + c.dur - p.next));
            this.put(p, p.next, spread([c.figure[i].bass], l.lo, l.lo + 11)[0] ?? l.lo, i ? 0.82 + 0.08 * r() : 0.92 + 0.08 * r(), len + 0.1, Math.min(l.attack, 0.35), Math.min(l.release, 1.2));
            p.next += len;
            continue;
          }
          const cls = l.follow ? c.bass : c.home[0];
          let low = spread([cls], l.lo, l.lo + 11)[0] ?? l.lo;
          if (c.job && l.follow) {
            // a written bass walks: the octave nearest to where it was, unless that is out of its reach
            if (p.walk > 0 && low + 12 <= Math.min(l.hi, l.lo + 15) && Math.abs(low + 12 - p.walk) < Math.abs(low - p.walk)) low += 12;
            p.walk = low;
            const at = c.t + c.dur - (c.into?.sec ?? 0);
            if (c.into && p.next >= at - 0.05) {
              const on = [-12, 0, 12].map((o) => (spread([c.into!.bass], l.lo, l.lo + 11)[0] ?? low) + o).filter((m) => m >= l.lo - 2 && m <= l.hi + 2).reduce((a, b) => (Math.abs(b - low) < Math.abs(a - low) ? b : a), low);
              if (on !== low) this.put(p, p.next, on, 0.74 + 0.06 * r(), c.t + c.dur - p.next + 0.1, Math.min(l.attack, 0.3), Math.min(l.release, 1));
              p.walk = on;
              p.next = c.t + c.dur;
              continue;
            }
          }
          let end = l.follow || !(l.every > 0) ? c.t + c.dur : p.next + l.every;
          const lying = l.step <= 0 && l.attack >= 0.25; // held rather than struck
          // a deep note that the next harmony also stands on simply lies on under the change, unless the bass has a figure to play there
          if (lying && l.follow && !(l.every > 0)) for (const q of this.plan) { if (q.t < end - 0.05) continue; if (q.t > end + 0.05 || q.bass !== c.bass || q.figure || q.t + q.dur - p.next > 60 || q.deep !== undefined && q.deep < q.dur) break; end = q.t + q.dur - (q.into?.sec ?? 0); if (q.into) break; }
          if (c.into && l.follow && l.step <= 0 && !(l.every > 0)) end = Math.min(end, c.t + c.dur - c.into.sec);
          if (l.budget && c.deep !== undefined) end = Math.min(end, Math.max(c.t + c.deep, end > c.t + c.dur + 0.1 ? end : 0));
          const len = l.step > 0 ? l.step : Math.max(0.4, Math.min(end - p.next, l.every > 0 ? l.every * (0.9 + 0.2 * r()) : 1e9));
          const beat = l.step > 0 ? p.count % 4 : 0, soon = !!c.into && Math.abs(end - (c.t + c.dur - c.into.sec)) < 0.01;
          this.put(p, p.next, low, beat ? 0.62 + 0.2 * r() : 0.9 + 0.1 * r(), lying ? len + 0.25 : len * (l.step > 0 ? 0.6 : 0.96), undefined, soon ? Math.min(l.release, 1) : undefined);
          if (r() < l.busy && low + 12 <= l.hi) this.put(p, p.next + (l.step > 0 ? 0 : r() * 0.02), low + (r() < 0.75 || !c.sounding.includes((low + 7) % 12) ? 12 : 7), 0.7, len * 0.9);
          p.count++;
          p.next += len;
        }
        break;
      case 'pulse': {
        const step = Math.max(0.05, l.step);
        while (p.next < until) {
          const c = this.chordAt(p.next)!;
          const pool = l.follow || !this.moment!.harmony.loop ? this.pool(l, c) : spread(c.home, l.lo, l.hi); // fixed notes stay whatever the bass does
          const n = Math.max(1, Math.round(l.voices));
          const loose = !this.moment!.harmony.loop && l.colour <= 0.5; // each pitch on its own cycle, for songs without a loop
          if (loose) {
            if (p.cycles.length !== n || p.count % 192 === 191) {
              // each pitch keeps its own cycle, so the pattern shifts against itself
              p.cycles = []; p.offsets = [];
              for (let i = 0; i < n; i++) {
                const want = n / Math.max(0.05, l.busy);
                const opts = [2, 3, 4, 6, 8, 12, 16, 24];
                const q = opts.filter((o) => o >= want * 0.6 && o <= want * 1.8);
                p.cycles.push((q.length ? q : [opts[opts.length - 1]])[(r() * Math.max(1, q.length)) | 0]);
                p.offsets.push((r() * p.cycles[i]) | 0);
              }
            }
          } else if (p.cycles.length !== n * 34) {
            // for every pitch: how strongly it takes each of sixteen beats, and how slowly that changes
            p.cycles = Array.from({ length: n * 34 }, () => r());
          }
          const notes = n >= pool.length ? pool : Array.from({ length: n }, (_, i) => pool[Math.floor(((i + 0.5) * pool.length) / n)]);
          if (l.colour > 0.5) {
            const breathe = 0.82 + 0.18 * Math.sin(p.next * 0.23 + p.slot);
            const span = Math.max(1, notes.length * 2 - 2);
            const at = p.count % span;
            const i = at < notes.length ? at : span - at;
            if (r() < l.busy) this.put(p, p.next + (r() - 0.5) * 0.012, notes[i], (p.count % span === 0 ? 0.9 : 0.55 + 0.25 * r()) * breathe, step * 1.6);
          } else if (loose) {
            const breathe = 0.82 + 0.18 * Math.sin(p.next * 0.23 + p.slot);
            for (let i = 0; i < notes.length; i++) {
              if (p.count % p.cycles[i] === p.offsets[i]) {
                this.put(p, p.next + (r() - 0.5) * 0.006, notes[i], (0.68 + 0.28 * r()) * breathe, step * 1.4);
              }
            }
          } else {
            // the beat never stops, but who carries it and where it leans is always on the move
            const beat = p.count % 16;
            const c0 = this.chordAt(p.next)!;
            const into = Math.min(1, (p.next - c0.t) / Math.max(1, c0.dur));
            const wave = 0.86 + 0.14 * Math.sin(TAU * (p.next / 97 + p.cycles[1])) - 0.05 + 0.1 * into;
            const now = notes.map((m, i) => {
              const q = i * 34;
              const part = 0.5 + 0.5 * Math.sin(TAU * (p.next / (52 + 61 * p.cycles[q]) + p.cycles[q + 1]));
              const lean = 0.5 + 0.5 * Math.sin(TAU * (p.next / (26 + 40 * p.cycles[q + 2 + beat]) + p.cycles[q + 18 + beat]));
              return { m, strong: (beat % 4 === 0 ? 0.1 : beat % 2 === 0 ? 0.04 : 0) + 0.2 + 0.62 * lean * (0.4 + 0.6 * part) };
            }).sort((x, y) => y.strong - x.strong);
            // one note carries each beat, a second joins where both lean on it. A thin part leaves out the same weak beats in every bar:
            // a beat that is there one time and gone the next breaks the pull
            const carried = WEIGHT.indexOf(beat) < Math.ceil(16 * Math.min(1, 0.3 + 0.75 * l.busy));
            now[0].strong = Math.max(0.34, now[0].strong);
            now.slice(0, 2).forEach((x, k) => {
              if (k ? x.strong < 0.52 : !carried) return;
              this.put(p, p.next + (r() - 0.5) * 0.008, x.m, x.strong * wave * (k ? 0.85 : 1) * (0.94 + 0.12 * r()), step * 1.4);
            });
          }
          p.count++;
          p.next += step;
        }
        break;
      }
      case 'chords':
        while (p.next < until) {
          let len = l.every * (0.985 + 0.03 * r());
          const wave = this.moment!.breath;
          if (wave && wave.depth >= 9 && l.every > wave.every * 0.6 && l.every < wave.every * 1.6) {
            // struck where the swell arrives, once in each
            const q = this.phrases.find((k) => k.t + k.rise * k.len >= p.next - 0.05);
            if (!q || q.t + q.rise * q.len >= until) break;
            p.next = q.t + q.rise * q.len;
            len = q.len * (1 - q.rise) + 0.2;
          }
          else if (l.follow && l.every >= 1) {
            // a new harmony and the chord that states it are one event: strike with the change, not a moment before or after it
            const near = l.every * 0.55;
            const q = this.plan.find((k) => k.t > p.next - 0.02 && k.t - p.next < near);
            if (q) p.next = Math.max(p.next, q.t);
            if (p.next >= until) break;
            const then = this.plan.find((k) => k.t > p.next + near && k.t - p.next < len + near);
            if (then) len = then.t - p.next;
          }
          const strike = (at: number, vel: number, n: number, low: boolean) => {
            const c = this.chordAt(at + 0.05)!;
            const b = spread([l.lo < 48 ? this.root(c) : c.bass], l.lo, l.lo + 11)[0];
            if (low && b !== undefined) this.put(p, at, b, vel * (b < 48 ? 0.62 : 0.85), len);
            const top = c.singers && c.lead ? Math.max(l.lo + 16, c.lead === l.id ? UNDER : UNDER - 2) : l.hi;
            const pool = this.pool(l, c).filter((m) => m >= l.lo + 9 && m <= top);
            if (!pool.length) return;
            const v = this.voicing(p, pool, n);
            p.held = v;
            v.forEach((m, i) => this.put(p, at + 0.012 + i * (0.008 + 0.03 * r()), m, vel * (0.7 + 0.3 * r()), len));
          };
          const n = Math.max(1, Math.round(l.voices) - 1);
          strike(p.next, 0.72 + 0.28 * r(), n, true);
          if (l.step > 0 && r() < l.busy) strike(p.next + l.step, 0.45 + 0.25 * r(), Math.max(1, n - 1), false);
          if (l.step > 0) {
            for (let s = 2; s * l.step < len - l.step * 0.5; s++) {
              if (r() < l.busy * 0.35) {
                const pool = this.pool(l, this.chordAt(p.next + s * l.step)!).filter((m) => m >= l.lo + 9);
                if (pool.length) this.put(p, p.next + s * l.step + (r() - 0.5) * 0.04, pool[(r() * pool.length) | 0], 0.3 + 0.35 * r(), len);
              }
            }
          }
          for (const c of this.plan) if (c.singers?.includes(l.id) && c.t < p.next + len && c.t + c.dur > p.next) this.sing(p, c, p.next, p.next + len, 'key');
          p.next += len;
        }
        break;
      case 'hand': {
        const h0 = l.hand!;
        p.hand ??= new Hand(r);
        while (p.next < until) {
          const c = this.chordAt(p.next + 0.02)!, sings = !!c.singers?.includes(l.id), under = !!c.singers && !!c.lead && c.lead !== l.id;
          // where the tune is written the hand makes up none, and under somebody else's tune it stays low and does less
          const h = c.singers ? { ...h0, tune: undefined } : h0, top = under ? UNDER - 2 : sings && c.lead === l.id ? UNDER : l.hi;
          const l1 = top < l.hi ? { ...l, hi: Math.max(top, l.lo + 8), ...(under && l.press !== undefined ? { press: l.press * 0.7 } : {}) } : l;
          const sec = Hand.round(h, c);
          const k = Math.max(0, Math.floor((p.next - c.t + 0.03) / sec));
          const t0 = c.t + k * sec;
          p.hand.write(h, l1, c, t0, sec, p.next, (t, midi, vel, dur) => this.put(p, t, c.singers && midi > l1.hi ? midi - 12 : midi, vel, dur));
          if (sings) this.sing(p, c, p.next, t0 + sec, 'key');
          p.next = Math.min(t0 + sec, c.t + c.dur);
        }
        break;
      }
      case 'line': {
        const step = Math.max(0.12, l.step || 0.6);
        while (p.next < until) {
          const said = this.chordAt(p.next + 0.02)!;
          if (said.singers) {
            // somebody has the tune already, or this part has it and it is written
            if (said.singers.includes(l.id)) this.sing(p, said, p.next, until, 'own');
            p.next = Math.min(until, said.t + said.dur);
            continue;
          }
          const c = this.chordAt(p.next)!;
          if (p.left <= 0) {
            p.left = 2 + ((r() * 5 * (0.4 + l.busy)) | 0);
            p.next += l.every * (0.5 + r());
            continue;
          }
          const strong = p.left % 2 === 0;
          const pool = strong ? this.pool({ ...l, follow: true }, c) : spread(c.scale, l.lo, l.hi);
          if (p.walk < 0) p.walk = l.lo + (l.hi - l.lo) * (0.3 + 0.4 * r());
          const near = p.walk + (r() - 0.5) * 9;
          let m = pool[0] ?? Math.round(near);
          for (const q of pool) if (Math.abs(q - near) < Math.abs(m - near) || m === p.walk) m = q;
          p.walk = m;
          const len = step * (1 + ((r() * r() * 4) | 0));
          this.put(p, p.next + (r() - 0.5) * 0.05, m, 0.5 + 0.4 * r(), len * 1.5);
          p.left--;
          p.next += len;
        }
        break;
      }
      case 'run': {
        // a figure of quick quiet notes, repeated and slowly reshaped, always fitted to the harmony of the moment
        const step = Math.max(0.05, l.step || 0.2);
        const n = Math.max(3, Math.min(32, Math.round((l.every || step * 8) / step)));
        while (p.next < until) {
          const c = this.chordAt(p.next)!;
          const pool = this.pool(l, c);
          const span = Math.max(1, pool.length - 1);
          const at = p.count % n;
          if (p.cycles.length !== n) {
            p.cycles = []; p.offsets = [];
            let w = r() * span;
            let way = r() < 0.5 ? 1 : -1;
            for (let i = 0; i < n; i++) {
              p.cycles.push(w);
              p.offsets.push(r());
              if (r() < 0.3) way = -way;
              w += way * (r() < 0.75 ? 1 : 2);
              if (w > span) { w = span - 1; way = -1; }
              if (w < 0) { w = 1; way = 1; }
            }
          } else if (at === 0 && r() < 0.6) {
            const i = (r() * n) | 0;
            p.cycles[i] = Math.max(0, Math.min(span, p.cycles[i] + (r() < 0.5 ? 1 : -1)));
            p.offsets[(r() * n) | 0] = r();
          }
          const arc = 0.5 - 0.5 * Math.cos((TAU * (p.next % 11.3)) / 11.3);
          if (p.offsets[at] < l.busy * (0.88 + 0.16 * arc) && pool.length) {
            const m = pool[Math.max(0, Math.min(pool.length - 1, Math.round(p.cycles[at])))];
            const vel = (at === 0 ? 0.62 : 0.36 + 0.2 * r()) + 0.12 * arc;
            this.put(p, p.next + (r() - 0.5) * 0.012, m, vel, step * 1.5);
            if (l.voices > 1.5 && at % 4 === 0 && r() < 0.6) {
              const o = pool.find((q) => q > m + 4);
              if (o !== undefined) this.put(p, p.next + r() * 0.015, o, vel * 0.8, step * 1.5);
            }
          }
          p.count++;
          p.next += step;
        }
        break;
      }
      case 'roll':
        while (p.next < until) {
          const step = Math.max(0.08, l.step || 0.33);
          const n = Math.max(3, Math.round(l.voices * (0.75 + 0.5 * r())));
          const from = l.lo + (l.hi - l.lo) * r();
          for (let i = 0; i < n; i++) {
            const u = i / n;
            const loud = Math.min(1, 0.35 + u * 1.5) * (u > 0.6 ? Math.max(0.12, 1 - (u - 0.6) * 2.3) : 1);
            this.put(p, p.next + step * (i + (r() - 0.5) * 0.08), from + 2.4 * u * l.colour, 0.25 + 0.7 * loud, 1.2);
          }
          p.next += Math.max(n * step + 2, l.every * (0.7 + 0.6 * r()));
        }
        break;
      case 'hits':
        while (l.voices > 1 && p.next < until) {
          // a hand drummer with one figure: the bar's first beat, an answer at its half, a soft stroke leading
          // back in. The figure stays for eight bars, and only the soft strokes change with the next eight.
          const beats = Math.round(l.voices);
          const beat = p.count % beats, bar = Math.floor(p.count / beats);
          if (p.cycles.length !== 2 || (beat === 0 && bar % 8 === 0)) p.cycles = [Math.round(beats * (r() < 0.5 ? 0.75 : 0.875)), l.busy > 0.3 && r() < 0.7 ? Math.round(beats * 0.375) : -1];
          const vel = beat === 0 ? 0.86 : beat === Math.round(beats / 2) ? 0.6 : beat === p.cycles[0] ? 0.4 : beat === p.cycles[1] && bar % 2 ? 0.34 : 0;
          if (vel) this.put(p, p.next + (r() - 0.5) * 0.008, beat === 0 ? l.lo : l.hi - (beat === p.cycles[1] ? 2 : 0), vel * (0.96 + 0.08 * r()), l.release * 2);
          p.count++;
          p.next += Math.max(0.1, l.every / beats);
        }
        while (p.next < until) {
          const len = Math.max(0.25, l.every);
          this.put(p, p.next + (r() - 0.5) * 0.01, l.lo + ((r() * Math.max(0, l.hi - l.lo + 1)) | 0) * (l.hi - l.lo > 11 ? 0 : 1), 0.8 + 0.2 * r(), l.release * 2);
          if (l.step > 0 && r() < l.busy) this.put(p, p.next + l.step, l.lo, 0.45 + 0.3 * r(), l.release * 2);
          p.next += len;
        }
        break;
      case 'air':
        while (p.next < until && l.busy <= 0) {
          // a still bed: the same air all along, renewed without a seam
          this.put(p, p.next, (l.lo + l.hi) / 2, 0.8, 56, 6, 3);
          p.next += 56;
        }
        while (p.next < until) {
          const len = Math.max(0.6, l.every * (0.75 + 0.5 * r()));
          const m = l.lo + (l.hi - l.lo) * r();
          this.put(p, p.next, m, 0.6 + 0.4 * r(), len * 0.7, l.attack, l.release);
          p.next += len;
        }
        break;
    }
  }
}

/** Roles that hold a note for as long as the harmony lets them. */
const LASTING = new Set<Layer['role']>(['drone', 'pad', 'swell']);
/** Instruments with a bare, unmoving tone. */
const GLINT = new Set<Layer['inst']>(['glass', 'saw', 'synth', 'organ', 'reed']);

const mixLog = (v: number[], w: number[]): number => Math.exp(v.reduce((s, x, i) => s + w[i] * Math.log(Math.max(1e-4, x)), 0));
const mixLin = (v: number[], w: number[]): number => v.reduce((s, x, i) => s + w[i] * x, 0);

/** Tones meet half-way partial by partial, missing ones counting as silent. */
function mixTone(group: Array<{ l: Layer }>, w: number[]): number[] {
  const n = Math.max(...group.map((g) => g.l.tone?.length ?? 0));
  return Array.from({ length: n }, (_, i) => Math.round(mixLin(group.map((g) => g.l.tone?.[i] ?? -80), w) * 2) / 2);
}

const breathOf = (m: Moment): string => { const b = m.breath; return b ? [b.every.toFixed(1), b.depth.toFixed(0), b.loose.toFixed(1)].join() : ''; };

/** Between songs the music is written from theory (core/harmonist.ts), by one band. Off: the songs' own chords, shuffled, and all their players at once, as up to build 107. */
export const BETWEEN = { theory: true };

/** Some songs swell by 24 dB, which is theirs. Between songs the music never falls back further than this. */
const CALMER = 7;
/** How far a tune may stand above the loudest held part between songs, in dB. */
const ABOVE = 4;
const PATTERN = new Set<Layer['role']>(['pulse', 'run']);
/**
 * Players of several songs become one band: one pianist, at most two patterns running at once unless the leading song
 * itself has more, and one clock for all of them.
 */
export function band(layers: Layer[], lead: Layer[]): Layer[] {
  const strong = (l: Layer) => Math.pow(10, l.level / 10), out = new Set(layers);
  // two hands can strike chords or a figure and a low note under it, and no more
  const same = (l: Layer) => lead.some((q) => q.id === l.id), worth = (l: Layer) => l.level + (l.role === 'hand' ? 4 : l.role === 'line' ? -6 : 0) + (same(l) ? 3 : 0);
  const keys = layers.filter((l) => l.inst === 'piano' && l.role !== 'bass').sort((a, b) => worth(b) - worth(a)), [one, ...others] = keys;
  if (one && others.length && !(keys.every(same) && lead.filter((q) => q.inst === 'piano').length >= keys.length)) {
    others.forEach((l) => out.delete(l));
    if (one.role === 'hand') layers.filter((l) => l.inst === 'piano' && l.role === 'bass').forEach((l) => out.delete(l));
    out.delete(one);
    out.add({ ...one, level: Math.min(one.level + 4, 10 * Math.log10(keys.reduce((s, l) => s + strong(l), 0))) });
  }
  const runs = [...out].filter((l) => PATTERN.has(l.role)).sort((a, b) => b.level - a.level), most = Math.max(2, lead.filter((l) => PATTERN.has(l.role)).length);
  const kept: Layer[] = [];
  for (const l of runs) { if (kept.length < most && !kept.some((q) => q.inst === l.inst)) kept.push(l); else out.delete(l); }
  // everybody's step is a simple share of the leading one
  const base = kept.find((l) => lead.some((q) => q.id === l.id)) ?? kept[0];
  // a tune that rests between its phrases must not take the music with it: it stands a little above the held parts, and those come up to it
  const tune = [...out].find((l) => l.role === 'line' && l.inst !== 'piano'), rest = Math.max(-60, ...[...out].filter((l) => LASTING.has(l.role)).map((l) => l.level));
  if (tune && rest > -60 && tune.level > rest + ABOVE) {
    const sum = (q: number) => [...out].reduce((x, l) => x + (l === tune ? Math.pow(10, q / 10) : strong(l)), 0), up = 10 * Math.log10(sum(tune.level) / sum(rest + ABOVE));
    const all = [...out].map((l) => ({ ...l, level: (l === tune ? rest + ABOVE : l.level) + up }));
    out.clear(); all.forEach((l) => out.add(l));
  }
  return [...out].map((l) => {
    if (!base || l === base || !kept.includes(l) || !(l.step > 0)) return l;
    const fit = [0.5, 1, 1.5, 2, 3, 4].reduce((a, b) => (Math.abs(Math.log((l.step / base.step) / b)) < Math.abs(Math.log((l.step / base.step) / a)) ? b : a));
    return { ...l, step: base.step * fit };
  });
}

/**
 * A place between songs. Layers with the same instrument and role become one layer with
 * settings in between; the rest fade. The strongest song sets the key and scale, and the
 * others lend their harmonies in that key.
 */
export function blend(moments: Moment[], weights: number[], key?: { tonic: number }): Moment {
  const keep = moments.map((m, i) => ({ m, w: weights[i] })).filter((x) => x.w > 0.02);
  if (keep.length === 1) return key ? { ...keep[0].m, harmony: { ...keep[0].m.harmony, ...key } } : keep[0].m;
  const sum = keep.reduce((s, x) => s + x.w, 0);
  keep.forEach((x) => { x.w /= sum; });
  const lead = keep.reduce((a, b) => (b.w > a.w ? b : a));
  const w = keep.map((x) => x.w);
  const scale = lead.m.harmony.scale;
  // the leading song keeps its harmonies as they are; the others lend theirs where these belong to its key as they stand and
  // last long enough to be heard as a place: a harmony bent into another key, or gone in two seconds, only sounds like a mistake
  const known = new Set([...scale, ...lead.m.harmony.chords.flatMap((c) => [c.bass, ...c.notes])]);
  const home = new Set(lead.m.harmony.chords.flatMap((c) => [c.bass, ...c.notes].map((n) => mod(n, 12))));
  const lent = (x: { m: Moment }): Chord[] => (x === lead ? x.m.harmony.chords : lead.m.harmony.loop ? [] : x.m.harmony.chords.filter((c) => {
    const v = [...new Set([c.bass, ...c.notes].map((n) => mod(n, 12)))];
    return (c.sec ?? 6) >= 4 && v.every((n) => known.has(n)) && v.filter((n) => home.has(n)).length >= Math.min(2, v.length);
  }).map(({ to: _, ...c }) => c));
  const lending = new Map(keep.map((x) => [x, lent(x)]));
  const count = [...lending.values()].reduce((n, x) => n + x.length, 0);
  let offset = 0;
  const chords = keep.flatMap((x) => {
    const own = lending.get(x)!;
    const total = own.reduce((s, c) => s + (c.weight ?? 1), 0);
    const from = offset;
    offset += own.length;
    return own.map((c): Chord => {
      return { bass: c.bass, notes: c.notes, ...(c.figure ? { figure: c.figure } : {}), weight: ((c.weight ?? 1) / total) * x.w * (x === lead ? 1 : 0.8), ...(c.sec ? { sec: c.sec } : {}), ...(c.to ? { to: Array.from({ length: count }, (_, i) => (i >= from && i < from + own.length ? c.to![i - from] ?? 0 : -1)) } : {}) };
    });
  });
  // now and then the music steps over into another song's harmonies, as often as that song weighs
  chords.forEach((c, i) => {
    if (!c.to) return;
    const mine = c.to.map((v) => v >= 0);
    const other = chords.reduce((s, q, k) => s + (mine[k] ? 0 : q.weight ?? 0), 0);
    const stay = chords.reduce((s, q, k) => s + (mine[k] ? q.weight ?? 0 : 0), 0);
    chords[i] = { ...c, to: c.to.map((v, k) => (mine[k] ? v * stay : (chords[k].weight ?? 0) * Math.min(1, other / (stay + other) + 0.1))) };
  });
  const byId = new Map<string, Array<{ l: Layer; w: number }>>();
  for (const x of keep) for (const l of x.m.layers) byId.set(l.id, [...(byId.get(l.id) ?? []), { l, w: x.w }]);
  const layers: Layer[] = [];
  for (const group of byId.values()) {
    const top = group.reduce((a, b) => (b.w > a.w ? b : a)).l;
    const tot = group.reduce((s, g) => s + g.w, 0);
    const gw = group.map((g) => g.w / tot);
    const lin = (f: (l: Layer) => number) => mixLin(group.map((g) => f(g.l)), gw);
    const log = (f: (l: Layer) => number) => mixLog(group.map((g) => f(g.l)), gw);
    const power = group.reduce((s, g) => s + Math.pow(g.w, 1.6) * Math.pow(dbToGain(g.l.level), 2), 0);
    layers.push({
      ...top, level: 10 * Math.log10(power + 1e-12), lo: Math.round(lin((l) => l.lo)), hi: Math.round(lin((l) => l.hi)), voices: Math.round(lin((l) => l.voices)),
      every: top.every ? log((l) => l.every || top.every) : 0, busy: lin((l) => l.busy), attack: log((l) => l.attack), release: log((l) => l.release),
      ...(group.some((x) => x.l.bow) ? { bow: lin((l) => l.bow ?? 0) } : {}), ...(top.tone ? { tone: mixTone(group, gw), beat: lin((l) => l.beat ?? 0) } : {}), cut: log((l) => l.cut), open: lin((l) => l.open), waver: log((l) => l.waver || 0.1), depth: lin((l) => l.depth), grit: lin((l) => l.grit), width: lin((l) => l.width),
      room: lin((l) => l.room), echo: lin((l) => l.echo), drive: lin((l) => l.drive), colour: top.role === 'pulse' ? top.colour : lin((l) => l.colour),
    });
  }
  const sp = (k: keyof Space, lg = false) => (lg ? mixLog : mixLin)(keep.map((x) => x.m.space[k]), w);
  const tp = (k: 'wow' | 'drive' | 'hiss' | 'side') => mixLin(keep.map((x) => x.m.tape[k]), w);
  const deep = keep.map((x) => x.m.breath?.depth ?? 0);
  const bw = w.map((v, i) => (deep[i] > 0 ? v : 0));
  const bs = bw.reduce((s, v) => s + v, 0);
  const bn = bw.map((v) => v / (bs || 1));
  const br = (f: (b: Breath) => number, lg = false) => (lg ? mixLog : mixLin)(keep.map((x) => (x.m.breath ? f(x.m.breath) : 1)), bn);
  return {
    ...(bs > 0 ? { breath: { every: br((b) => b.every, true), depth: BETWEEN.theory ? Math.min(CALMER, mixLin(deep, w)) : mixLin(deep, w), rise: br((b) => b.rise), loose: br((b) => b.loose), share: [0, 1, 2, 3].map((i) => br((b) => b.share[i] ?? 1)) } } : {}),
    harmony: { ...lead.m.harmony, chords, hold: [mixLog(keep.map((x) => x.m.harmony.hold[0]), w), mixLog(keep.map((x) => x.m.harmony.hold[1]), w)], ...key },
    layers: (BETWEEN.theory ? band(layers, lead.m.layers) : layers).sort((a, b) => b.level - a.level).slice(0, 20),
    space: {
      decay: sp('decay', true), size: sp('size', true), damp: sp('damp', true), low: sp('low', true), level: sp('level'),
      width: sp('width'), shimmer: sp('shimmer'), echoTime: lead.m.space.echoTime, echoBack: sp('echoBack'),
    },
    tape: { eq: [0, 1, 2, 3, 4, 5].map((i) => mixLin(keep.map((x) => x.m.tape.eq[i] ?? 0), w)), sides: [0, 1, 2, 3].map((i) => mixLin(keep.map((x) => x.m.tape.sides?.[i] ?? 0), w)), side: tp('side'), wow: tp('wow'), drive: tp('drive'), hiss: tp('hiss') },
  };
}

/** One scene of a song as a moment: the layers that sound there, at their level there. */
export function momentOf(song: Song, scene: number): Moment {
  const s = song.scenes[Math.max(0, Math.min(song.scenes.length - 1, scene))];
  return {
    harmony: { ...song.harmony, ...s?.harmony },
    layers: song.layers.filter((l) => !s || (s.on[l.id] ?? -99) > -60).map((l) => ({ ...l, level: l.level + (s?.on[l.id] ?? 0) })),
    space: song.space,
    tape: s?.eq ? { ...song.tape, eq: song.tape.eq.map((v, i) => v + (s.eq![i] ?? 0)) } : song.tape,
    ...(song.breath ? { breath: song.breath } : {}),
  };
}
