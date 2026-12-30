/**
 * A journey through places between the songs: stops, how long each lasts, and the crossings.
 * It is written out ahead as a list of cues, which the audio thread follows by its own clock,
 * so a session keeps travelling with the screen off. Pure and repeatable.
 */
import { BETWEEN, blend, isRound, momentOf, type Moment } from './core/conductor';
import { chainOf, follow, placeAt, type Arc, type Chain, type Phrase, type Place } from './core/arc';
import type { Harmony, Layer, Scene } from './core/model';
import { compose, floors, type Habits, type Singer, type Span, type Written } from './core/harmonist';
import HABITS from './habits.json';
import ARCS from './arcs.json';
import { currentMix, songById } from './studies';
import { paramsOf, reshape, type Touched } from './shape';
import type { SynthParams } from './types';

/** Song ids and how much of each, any scale. */
export type Mix = Record<string, number>;

export interface RouteStop {
  mix: Mix;
  /** Time spent here, crossings not included. The last stop goes on until something changes. */
  minutes: number;
  /** Seconds the crossing from the previous stop takes (default 22). Unused on the first stop. */
  cross?: number;
  /** Decides the harmonies here. The same seed gives the same ones every time. */
  seed?: number;
  /** True for a stroll from the stop before, or back to it: the music there is played in the key of the stay it belongs to. */
  near?: boolean;
  /** Sliders that differ here only. */
  with?: Partial<SynthParams>;
}

export interface RoutePlace {
  /** The stop we are at or leaving. */
  stop: number;
  /** Seconds since arriving there. */
  sec: number;
  /** 0 at the stop, rising to 1 on arrival at the next one. */
  crossing: number;
  /** Seconds since the start of the route. */
  time: number;
  /** What sounds now: the songs and their weights, adding up to 1. */
  mix: Mix;
}

export interface Cue { at: number; sec: number; moment: Moment }
export interface CueSheet {
  /** The music at the very beginning. */
  first: Moment;
  cues: Cue[];
  /** After `to`, continue as at `from`. */
  loop: { from: number; to: number };
}

export const TURN = 80;
const CROSS = 22;
const MOST = 5;

/** Weights adding up to 1, unknown songs and crumbs left out. */
export function tidyMix(mix: Mix): Mix {
  const out: Mix = {};
  for (const [k, v] of Object.entries(currentMix(mix))) {
    const id = k.replace(/^study-/, '');
    songById(id);
    if (v > 0) out[id] = (out[id] ?? 0) + v;
  }
  const list = Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, MOST);
  const sum = list.reduce((s, x) => s + x[1], 0);
  if (!(sum > 0)) throw new Error('a place needs at least one song');
  const kept = list.filter((x) => x[1] / sum > 0.02);
  const total = kept.reduce((s, x) => s + x[1], 0);
  return Object.fromEntries(kept.map(([id, v]) => [id, v / total]));
}

/** Songs with a plan at their steady balance, made once. */
const steady = new Map<string, Moment>();
const sceneSec = (s: Scene): number => (s.exact ? Math.max(20, s.dur) : Math.max(40, Math.min(150, s.dur)));
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const ease = (p: number): number => p * p * (3 - 2 * p);

/** The plan of a song, where its recording has given one. */
const arcs = ARCS as unknown as Record<string, Arc>;
export const arcOf = (id: string): Arc | undefined => arcs[id];

/** Harmonic habits of every song. A place between songs has its harmonies written out of them, not looked up. */
const habits = HABITS as unknown as Record<string, Habits>;
/** Seconds of a bar where nobody has a clock of their own. */
const BAR = 2.8;
/** Between songs the line of the plan never falls to the very bottom: that would be heard as somebody turning the volume down. */
const LOWEST = 0.28;
/** The phrases of a place whose leading song has no plan: the harmonies go through them, the parts stay as they are. */
const CALM: Arc = { kind: 'steady', height: 0.4, parts: {}, bass: [1, 999], steps: [{ aim: 'hold', sec: 56, to: 0.4, scene: 0 }, { aim: 'build', sec: 44, to: 0.7, scene: 0 }, { aim: 'hold', sec: 60, to: 0.6, scene: 0 }, { aim: 'release', sec: 46, to: 0.2, scene: 0 }] };

interface Cast { voice?: Singer; hand?: Singer; fixed: number[]; struck: boolean }
interface Leg { stop: RouteStop; mix: Mix; key: number; cross: number; arrive: number; leave: number; arc?: Arc; chain?: Chain; bar?: number; phrases?: Chain; written?: { until: number; by: string; list: Written[] }; cast?: Cast }
/** What a cue needs to know about a moment in the journey. */
interface Now { mix: Mix; scenes: Record<string, number>; here: Partial<SynthParams>; next: Partial<SynthParams> | null; p: number }

const WRITTEN = new Map<string, Written[]>();

export class Route {
  readonly stops: RouteStop[];
  private readonly legs: Leg[] = [];

  /** `scenes` says which part of a song to begin with, when it is already sounding. */
  constructor(stops: RouteStop[], readonly scenes: Record<string, number> = {}) {
    if (!stops.length) throw new Error('a route needs a stop');
    this.stops = stops.map((s) => ({ ...s, mix: tidyMix(s.mix) }));
    let t = 0;
    this.stops.forEach((stop, i) => {
      const cross = i ? Math.max(1, stop.cross ?? CROSS) : 0;
      const arrive = t + cross;
      const last = i === this.stops.length - 1;
      const leave = last ? Infinity : arrive + Math.max(0.1, stop.minutes) * 60;
      const lead = Object.entries(stop.mix).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      const key = i && stop.near ? this.legs[i - 1].key : songById(lead).harmony.tonic;
      const leg: Leg = { stop, mix: stop.mix, key, cross, arrive, leave };
      this.legs.push(leg);
      this.plan(i, leg, lead);
      t = leave;
    });
  }

  /** Writes the phrases of a stop. The strongest song gives their shape, and all parts of all songs follow its one line. */
  private plan(i: number, leg: Leg, lead: string): void {
    const own = arcOf(lead), next0 = Number.isFinite(leg.leave) ? leg.leave - leg.arrive : undefined;
    if (BETWEEN.theory && Object.keys(leg.mix).length > 1 && Object.keys(leg.mix).every((id) => habits[id])) leg.bar = barOf(blend(Object.keys(leg.mix).map((id) => momentOf(songById(id), Math.min(1, songById(id).scenes.length - 1))), Object.values(leg.mix)).layers, habits[lead].figure ? 2 : undefined);
    if (!own) {
      if (leg.bar) onBars(leg.phrases = chainOf(CALM, { seed: this.seedOf(i), round: () => 0, leave: next0 }), leg.bar * 2, next0);
      return;
    }
    const song = songById(lead), others = Object.keys(leg.mix).filter((id) => id !== lead);
    // between songs, their heights meet half-way and each part keeps the place on the line it has at home
    const height = Object.entries(leg.mix).reduce((s, [id, w]) => s + w * (arcOf(id)?.height ?? own.height), 0);
    leg.arc = others.length ? { ...own, height, parts: Object.assign({}, ...others.map((id) => arcOf(id)?.parts ?? {}), own.parts) } : own;
    const round = (scene: number | string): number => {
      const h = { ...song.harmony, ...(typeof scene === 'string' ? own.colors?.[scene] : song.scenes[scene]?.harmony) };
      return isRound(h) ? h.chords.reduce((s, c) => s + (c.sec ?? 0), 0) : 0;
    };
    const next = Number.isFinite(leg.leave) ? leg.leave - leg.arrive : undefined;
    leg.chain = chainOf(leg.arc, { seed: this.seedOf(i), round, leave: next, first: i === 0 ? this.scenes[lead] ?? 0 : 0, least: next !== undefined && next < 300 ? 0.4 : leg.bar ? LOWEST : 0 });
    if (leg.bar) onBars(leg.phrases = leg.chain, leg.bar * 2, next);
  }
  /**
   * The harmonies written for a stop between songs, from its arrival to `until` seconds after it. Null for a song by itself.
   * `as` is the harmony there as the listener wants it: its key, its mode, and how slow it is against the usual pace.
   */
  writtenAt(i: number, until: number, as: { harmony: Harmony; slow: number }): { list: Written[]; singers: string[] } | null {
    const leg = this.legs[i], bar = leg.bar, plan = leg.phrases;
    if (!bar || !plan) return null;
    const cast = this.castOf(i), singers = [cast.voice, cast.hand].flatMap((q) => (q ? [q.id] : [])), by = JSON.stringify([as.harmony.tonic, as.harmony.scale, as.slow]);
    if (leg.written && leg.written.until >= until && leg.written.by === by) return { list: leg.written.list, singers };
    const spans: Span[] = plan.phrases.map((p) => ({ ...p })), again = plan.phrases.filter((p) => p.at >= plan.loop.from - 0.01), sec = plan.loop.to - plan.loop.from;
    // two phrases more than are asked for, so that the last ones know where they lead
    for (let n = 1; spans[spans.length - 1].end < until && again.length && Number.isFinite(leg.leave) === false && n < 60; n++) {
      const from = spans[spans.length - 1].round + 1 - again[0].round;
      spans.push(...again.map((p) => ({ ...p, at: p.at + n * sec, end: p.end + n * sec, round: p.round + from })));
    }
    if (!Number.isFinite(leg.leave) && again.length) { const n = spans.length, a = spans[n - 1]; spans.push(...again.slice(0, 2).map((p) => ({ ...p, at: a.end + p.at - again[0].at, end: a.end + p.end - again[0].at, round: a.round + (p.step === 0 ? 1 : 0) }))); }
    const songs = Object.entries(leg.mix).map(([id, weight]) => ({ habits: habits[id], weight }));
    // the player and the land write the same evening, and most changes leave most stops as they were
    const task = { spans, scale: as.harmony.scale, tonic: as.harmony.tonic, bar, seed: this.seedOf(i), slow: as.slow, ...cast }, key = JSON.stringify([leg.mix, task]);
    const list = WRITTEN.get(key) ?? compose({ ...task, songs });
    WRITTEN.delete(key); WRITTEN.set(key, list); // the newest last
    if (WRITTEN.size > 48) WRITTEN.delete(WRITTEN.keys().next().value!);
    leg.written = { list, until: Math.min(until, spans[spans.length - 1].end), by };
    return { list, singers };
  }
  /** Who can have the tune at a stop, what is held there whatever the harmony, and whether a piano strikes the chords. */
  private castOf(i: number): Cast { return (this.legs[i].cast ??= this.chooseCast(i)); }
  private chooseCast(i: number): Cast {
    const leg = this.legs[i], m = this.home(i, leg.arrive), breath = m.layers.find((l) => l.breaths), asks = leg.stop.with?.clarinetMix ?? 0;
    const line = m.layers.filter((l) => l.role === 'line' && l.inst !== 'piano').sort((a, b) => b.level + (b.lo >= 70 ? 4 : 0) - a.level - (a.lo >= 70 ? 4 : 0))[0], keys = m.layers.find((l) => l.inst === 'piano' && (l.hand?.tune || l.role === 'line'));
    const voice: Singer | undefined = breath ? { id: breath.id, lo: 65, hi: 77 } : asks > 0.55 ? { id: 'added-clarinetMix', lo: 65, hi: 77 } : line ? { id: line.id, lo: Math.max(line.lo, line.hi - 13), hi: line.hi } : undefined;
    const fixed = [...new Set(m.layers.filter((l) => !l.follow && !['hits', 'air', 'roll'].includes(l.role)).flatMap(() => m.harmony.home))];
    return { ...(voice ? { voice } : {}), ...(keys ? { hand: { id: keys.id, lo: 67, hi: 79 } } : {}), fixed, struck: m.layers.some((l) => l.inst === 'piano' && l.role !== 'bass') };
  }
  /** Where a stop is in its plan. Null for a place without one. */
  planAt(i: number, t: number): Place | null {
    const leg = this.legs[i];
    return leg?.chain ? placeAt(leg.chain, Math.max(0, Math.min(t, leg.leave - 0.01) - leg.arrive)) : null;
  }
  planned(t: number): boolean { const i = this.legAt(t); return !!this.legs[i].chain || !!this.legs[i + 1]?.chain; }
  /** The step of the round a stop is in, `sec` after its arrival. */
  stepAt(i: number, sec: number): number { const c = this.legs[i]?.chain; return c ? placeAt(c, Math.max(0, sec)).phrase.step : -1; }
  /** The phrases of a stop, counted from its arrival. */
  phrases(i: number): Phrase[] { return this.legs[i]?.chain?.phrases ?? []; }

  /** Seconds from the start to a place in the route. */
  timeOf(stop: number, sec = 0): number {
    const leg = this.legs[Math.max(0, Math.min(this.legs.length - 1, stop))];
    return leg.arrive + Math.max(0, Math.min(sec, leg.leave - leg.arrive + (this.legs[stop + 1]?.cross ?? 0) - 0.01));
  }
  private legAt(t: number): number {
    let i = 0;
    while (i < this.legs.length - 1 && t >= this.legs[i + 1].arrive) i++;
    return i;
  }

  /** When a stop begins and ends. `end` is where its minutes run out, also for the last one, which goes on. */
  span(i: number): { arrive: number; cross: number; leave: number; end: number } {
    const { arrive, cross, leave, stop } = this.legs[i];
    return { arrive, cross, leave, end: arrive + stop.minutes * 60 };
  }
  seedOf(i: number): number {
    const s = this.stops[i];
    if (s.seed !== undefined) return s.seed;
    let h = 2166136261 ^ i;
    for (const ch of Object.keys(s.mix).sort().join()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  /** A stop's own music at a time, without its neighbours, crossings or not. */
  home(i: number, t: number): Moment {
    const parts = this.partsAt(i, t);
    const list = Object.entries(this.legs[i].mix);
    return blend(list.map(([id]) => this.colored(i, id, parts[id] ?? 0, t)), list.map((x) => x[1]), this.keyOf(i));
  }
  /** One song's music at a stop: a fixed part of it, or, with a plan, everybody who plays in it at one steady balance. */
  private colored(i: number, id: string, scene: number, t: number): Moment {
    const song = songById(id), arc = arcOf(id), leg = this.legs[i];
    if (!leg.chain || !arc) return momentOf(song, scene);
    const at = this.planAt(i, t)!.phrase.scene, color = arc === arcOf(Object.keys(leg.mix)[0]) && typeof at === 'string' ? arc.colors?.[at] : undefined;
    const key = `${id}:${color ? at : scene}`;
    let m = steady.get(key);
    if (!m) {
      const plain = momentOf(song, scene);
      m = { ...plain, ...(color ? { harmony: { ...song.harmony, ...color } } : {}), layers: song.layers.filter((l) => arc.parts[l.id]).map((l) => ({ ...l, level: l.level + arc.parts[l.id][2] })), tape: song.tape };
      steady.set(key, m);
    }
    return m;
  }
  /** Lets the parts follow the line of the plan. Comes last, after the listener's own sliders. */
  bend(m: Moment, t: number): Moment {
    const i = this.legAt(t), a = this.legs[i], b = this.legs[i + 1], p = b ? Math.max(0, Math.min(1, (t - a.leave) / b.cross)) : 0;
    const leg = p > 0.5 ? b! : a, k = p > 0.5 ? i + 1 : i;
    const at = this.planAt(k, t);
    if (!at || !leg.arc) return m;
    // whoever has the tune keeps its place free, and the whole breathes in bars where harmonies are written in them
    const own = leg.bar ? floors(m.layers, this.voiceOf(k)) : m.layers;
    return { ...m, layers: follow(own as Layer[], leg.arc, at), ...(leg.bar && m.breath ? { breath: { ...m.breath, every: Math.max(2, Math.round(m.breath.every / leg.bar)) * leg.bar, loose: Math.min(0.2, m.breath.loose) } } : {}) };
  }
  private readonly voices = new Map<number, string | undefined>();
  private voiceOf(i: number): string | undefined {
    if (!this.voices.has(i)) this.voices.set(i, this.castOf(i).voice?.id);
    return this.voices.get(i);
  }
  /** Set only on a stroll, where it differs from the key the place would have by itself. */
  private keyOf(i: number): { tonic: number } | undefined {
    const near = this.stops[i].near || this.stops[i + 1]?.near;
    return near ? { tonic: this.legs[i].key } : undefined;
  }
  sceneKey(i: number, t: number): string { const p = this.planAt(i, t); return p ? `${this.colorKey(i, t)}/${p.phrase.round}.${p.phrase.step}.${p.n}` : this.colorKey(i, t); }
  /** Changes only where the harmonies may. */
  colorKey(i: number, t: number): string { const p = this.planAt(i, t); return `${Object.values(this.partsAt(i, t)).join()}${typeof p?.phrase.scene === 'string' ? p.phrase.scene : ''}`; }

  place(t: number): RoutePlace {
    const i = this.legAt(t);
    const now = this.at(t);
    return { stop: i, sec: Math.max(0, t - this.legs[i].arrive), crossing: now.p, time: t, mix: now.mix };
  }

  /** Which part of each song sounds at a stop. One song plays through its parts, several take turns. */
  private partsAt(i: number, t: number): Record<string, number> {
    const leg = this.legs[i];
    const ids = Object.keys(leg.mix);
    const age = Math.max(0, t - leg.arrive);
    if (leg.chain) {
      // the leading song's plan says which harmonies a phrase has; the others go on to their next part with every phrase
      const { scene, round, step } = this.planAt(i, t)!.phrase, lead = ids[0];
      return Object.fromEntries(ids.map((id, k) => {
        const n = songById(id).scenes.length;
        return [id, id === lead ? (typeof scene === 'number' ? Math.min(scene, n - 1) : 0) : n > 1 ? 1 + ((round * leg.arc!.steps.length + step + k) % (n - 1)) : 0];
      }));
    }
    if (ids.length === 1) return { [ids[0]]: this.sceneOf(ids[0], Math.max(0, Math.min(t, leg.leave) - leg.arrive), i === 0 ? this.scenes[ids[0]] ?? 0 : 0) };
    const turn = Math.floor(age / TURN);
    return Object.fromEntries(ids.map((id, k) => {
      const n = songById(id).scenes.length;
      const first = i === 0 && this.scenes[id] ? this.scenes[id] - 1 : k;
      return [id, n > 1 ? 1 + ((turn + first) % (n - 1)) : 0];
    }));
  }
  /** In order from the opening, then round again without it. */
  private sceneOf(id: string, age: number, first: number): number {
    const s = songById(id).scenes;
    let k = first;
    for (let guard = 0; guard < 5000 && s.length > 1; guard++) {
      const d = sceneSec(s[k]);
      if (age < d) break;
      age -= d;
      k = k + 1 < s.length ? k + 1 : 1;
    }
    return k;
  }

  private at(t: number): Now {
    const i = this.legAt(t);
    const a = this.legs[i];
    const b = this.legs[i + 1];
    const p = b ? Math.max(0, Math.min(1, (t - a.leave) / b.cross)) : 0;
    const scenes = this.partsAt(i, t);
    if (p <= 0) return { mix: a.mix, scenes, here: a.stop.with ?? {}, next: null, p: 0 };
    const w = ease(p);
    const mix: Mix = {};
    for (const [id, v] of Object.entries(a.mix)) mix[id] = v * (1 - w);
    for (const [id, v] of Object.entries(b.mix)) mix[id] = (mix[id] ?? 0) + v * w;
    return { mix, scenes: { ...scenes, ...this.partsAt(i + 1, t) }, here: a.stop.with ?? {}, next: b.stop.with ?? {}, p };
  }

  /** The parts sounding now, for a new route that carries on from here. */
  scenesAt(t: number): Record<string, number> {
    const i = this.legAt(t), p = this.planAt(i, t);
    return p ? { ...this.at(t).scenes, [Object.keys(this.legs[i].mix)[0]]: p.phrase.step } : this.at(t).scenes;
  }

  /** The music at a time, before the listener's own sliders. */
  moment(t: number): Moment { return this.bend(this.base(t), t); }
  /** The same without its plan: all parts at their usual balance. This is what the sliders show and move. */
  base(t: number): Moment {
    const { mix, scenes, p } = this.at(t);
    const i = this.legAt(t);
    const list = Object.entries(mix).sort((x, y) => y[1] - x[1]).slice(0, 6);
    return blend(list.map(([id]) => this.colored(id in this.legs[i].mix ? i : i + 1, id, scenes[id] ?? 0, t)), list.map((x) => x[1]), this.keyOf(p > 0 && ease(p) > 0.5 ? i + 1 : i));
  }

  /** The sliders in force at a time. `all` holds everywhere, a stop's own win over it. */
  touched(t: number, all: Touched, natural: SynthParams): Touched {
    const { here, next, p } = this.at(t);
    const a: Touched = { ...all, ...here };
    if (!next) return a;
    const b: Touched = { ...all, ...next };
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SynthParams>) {
      const x = a[k] ?? natural[k];
      const y = b[k] ?? natural[k];
      out[k] = typeof x === 'number' && typeof y === 'number' ? x + (y - x) * ease(p) : p < 0.5 ? x : y;
    }
    return out as Touched;
  }

  /** Everything the audio thread has to do from `from` on. */
  sheet(from: number, finish: (m: Moment, t: number) => Moment): CueSheet {
    const cues: Cue[] = [];
    const add = (at: number, sec: number, look = at) => { if (at > from) cues.push({ at, sec, moment: finish(this.moment(look), look) }); };
    let loop = { from: 0, to: 0 };
    this.legs.forEach((leg, i) => {
      const next = this.legs[i + 1];
      if (next && next.arrive <= from) return;
      const ids = Object.keys(leg.mix);
      let end = leg.leave;
      if (leg.chain) {
        const { from: a, to: b } = leg.chain.loop;
        if (!next) {
          const base = leg.arrive + a + Math.max(0, Math.ceil((from - leg.arrive - a) / (b - a))) * (b - a);
          loop = { from: base, to: base + (b - a) };
          end = loop.to;
        }
        // the engine glides from one reading of the line to the next, so nothing ever jumps
        for (let t = leg.arrive, guard = 0; t < end - 0.01 && guard < 6000; guard++) {
          const p = this.planAt(i, t + 0.01)!, stop = leg.arrive + p.end;
          add(t, Math.min(stop, end) - t, t + 0.01);
          t = stop;
        }
        if (!next) add(end, 6, end + 0.01);
      } else if (ids.length === 1) {
        const s = songById(ids[0]).scenes;
        const first = i === 0 ? this.scenes[ids[0]] ?? 0 : 0;
        const round = s.length > 1 ? s.slice(1).reduce((n, c) => n + sceneSec(c), 0) : TURN;
        const lead = s.slice(first, Math.max(first, 1)).concat(first > 0 ? s.slice(first) : []).reduce((n, c) => n + sceneSec(c), 0);
        if (!next) {
          // far enough round that the pattern has settled, then once more
          const settled = leg.arrive + (s.length > 1 ? lead : TURN);
          const base = settled + Math.max(0, Math.ceil((from - settled) / round)) * round;
          loop = { from: base, to: base + round };
          end = loop.to;
        }
        let t = leg.arrive;
        let k = first;
        for (let guard = 0; guard < 5000 && s.length > 1; guard++) {
          t += sceneSec(s[k]);
          k = k + 1 < s.length ? k + 1 : 1;
          if (t > end + 0.01 || (next && t >= end)) break;
          add(t, 9); // from one part of the song to the next, too slowly to hear as a change of volume
        }
      } else {
        const start = leg.arrive;
        const round = TURN * ids.reduce((n, id) => { const c = Math.max(1, songById(id).scenes.length - 1); return (n * c) / gcd(n, c); }, 1);
        if (!next) {
          const settled = Math.max(leg.arrive, from);
          const base = start + Math.ceil((settled - start) / TURN) * TURN;
          loop = { from: base, to: base + round };
          end = loop.to;
        }
        for (let t = start + TURN; t < end || (!next && t <= end + 0.01); t += TURN) add(t, 4.5);
      }
      if (next) {
        const n = Math.max(2, Math.min(16, Math.round(next.cross / 1.5)));
        const step = next.cross / n;
        for (let j = 0; j < n; j++) add(leg.leave + j * step, step, leg.leave + (j + 1) * step);
      }
    });
    cues.sort((a, b) => a.at - b.at);
    return { cues, loop, first: finish(this.moment(0), 0) };
  }
}

/** The bar a band plays in: four or eight of its steps where a pattern runs, else the figure of the hand. */
export function barOf(layers: Layer[], usual?: number): number {
  const hand = layers.find((l) => l.hand)?.hand?.every, want = usual ? usual : hand ? (hand < 2 ? hand * 2 : hand > 4 ? hand / 2 : hand) : BAR;
  const beat = layers.filter((l) => l.role === 'pulse' && l.step > 0).sort((a, b) => b.level - a.level)[0]?.step;
  if (!beat) return want;
  return [1, 2, 4, 6, 8, 12, 16, 24].map((n) => n * beat).reduce((a, b) => (Math.abs(Math.log(b / want)) < Math.abs(Math.log(a / want)) ? b : a));
}
/** Gives every phrase a whole number of bars, so that harmonies, figures and tune share one clock from phrase to phrase. */
function onBars(c: Chain, step: number, leave?: number): void {
  let t = 0;
  const from = c.loop.from;
  c.phrases.forEach((p, k) => {
    const last = k === c.phrases.length - 1, sec = last && leave !== undefined ? Math.max(step, leave - t) : Math.max(1, Math.round((p.end - p.at) / step)) * step;
    if (Math.abs(p.at - from) < 0.01) c.loop.from = t;
    p.at = t; p.end = t + sec; t += sec;
  });
  c.loop.to = t;
}

/** The finished music at a time: the place, then the mood or key asked for, then the sliders. */
export function finishAt(route: Route, m: Moment, t: number, all: Touched, keep: SynthParams, recast: (m: Moment) => Moment): { moment: Moment; natural: SynthParams; touched: Touched } {
  const planned = route.planned(t), cast = recast(planned ? route.base(t) : m);
  const natural = paramsOf(cast, keep);
  const touched = route.touched(t, all, natural), done = reshape(cast, natural, touched);
  return { moment: planned ? route.bend(done, t) : done, natural, touched };
}
