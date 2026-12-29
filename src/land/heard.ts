/**
 * How loud every hill's instruments really are, second by second, before a note sounds.
 * The same conductor that plays the evening writes its notes here once, silently, and their loudness is
 * added up the way the sound engine would: strength, level, attack, ringing, breathing and the room's echo.
 * A minute of music takes about a millisecond.
 */
import { Conductor, type Moment } from '../audio/core/conductor';
import type { Layer, Phrase } from '../audio/core/model';
import { writeEvening } from '../audio/evening';
import { Route, type RouteStop } from '../audio/route';
import { written } from '../audio/shape';

/** Seconds per step of the curve. */
const BIN = 0.5, HOP = 4;
/** Longest echo or ringing worth following. */
const RING = 14;

export interface Heard { loud: (hill: number, t: number) => number }

const gain = (db: number): number => 10 ** (db / 20);
const STRIKES = new Set<Layer['inst']>(['piano', 'pan', 'marimba', 'wood', 'bar', 'glock', 'chime', 'guitar', 'harp', 'log', 'drum']);
const DRY = new Set<Layer['inst']>(['marimba', 'wood', 'log', 'drum']);
/** Seconds until a struck note has lost two thirds of its strength: low strings ring long, wood hardly at all. */
const ringOf = (inst: Layer['inst'], midi: number): number => (DRY.has(inst) ? 0.25 : Math.max(0.6, 3.4 - (midi - 40) * 0.05));

/** One stop, written from its arrival on and carried further only when somebody looks there. It counts from its arrival and
 * leaves out who came before, so it stays as it is when the evening around it changes. */
class Stretch {
  private readonly con: Conductor;
  private done: number;
  private now: Moment;
  /** Power of each hill per step: what is played, and what the room still holds. */
  private readonly dry: Float32Array[];
  private phrases: Phrase[] = [];
  private readonly level = new Map<number, { from: number; to: number; at: number; sec: number; layer: Layer }>();
  constructor(private readonly from: number, private readonly to: number, private readonly origin: number, seed: number, private readonly music: (t: number) => Moment, private readonly plan: (t: number) => Parameters<Conductor['follow']>[0], private readonly hillOf: (l: Layer) => number) {
    this.con = new Conductor(seed);
    this.done = from;
    const size = Math.ceil((Math.min(to, from + 36000) - from + RING + HOP) / BIN) + 2;
    this.dry = [0, 1, 2, 3].map(() => new Float32Array(size));
    this.now = music(from);
    this.con.aim(this.now, from, 0.01);
    this.con.follow(plan(from), origin, from);
  }
  private readonly wet = [0, 0, 0, 0];
  private readonly out: number[][] = [[], [], [], []];

  /** Power of a hill at a time. */
  at(hill: number, t: number): number {
    if (t < this.from || t > this.to + RING) return 0;
    const i = Math.floor((t - this.from) / BIN);
    while (this.out[hill].length <= i + 1 && this.out[hill].length < this.dry[0].length) this.write();
    return this.out[hill][i] ?? 0;
  }

  private write(): void {
    const t = this.done, end = t + HOP;
    if (t < this.to) {
      const m = this.music(t);
      if (m !== this.now) { this.now = m; this.con.aim(m, t, HOP); }
      if (Math.floor(t / 600) !== Math.floor((t - HOP) / 600)) this.con.follow(this.plan(t), this.origin, t);
      for (const c of this.con.advance(Math.min(end, this.to))) {
        if (c.k === 'layer') { const was = this.level.get(c.slot); this.level.set(c.slot, { from: was && was.layer.id === c.layer.id ? this.levelAt(c.slot, t) : c.layer.level, to: c.layer.level, at: t, sec: c.sec, layer: c.layer }); }
        else if (c.k === 'phrases') this.phrases = [...this.phrases.filter((q) => q.t < c.phrases[0].t - 1e-3 && q.t + q.len > t - 30), ...c.phrases];
        else if (c.k === 'notes') for (const n of c.notes) this.add(n);
      }
    }
    // what the notes leave in the room
    const { decay, level } = this.now.space, keep = Math.exp((-13.8 * BIN) / Math.max(0.3, decay)), room = gain(level) ** 2;
    for (let i = Math.round((t - this.from) / BIN), stop = i + HOP / BIN; i < stop; i++) for (let k = 0; k < 4; k++) {
      const d = this.dry[k][i] ?? 0;
      this.wet[k] = this.wet[k] * keep + d * (1 - keep);
      this.out[k].push(d + this.wet[k] * room * 0.35);
    }
    this.done = end;
  }
  private levelAt(slot: number, t: number): number { const l = this.level.get(slot)!, p = l.sec > 0 ? Math.max(0, Math.min(1, (t - l.at) / l.sec)) : 1; return l.from + (l.to - l.from) * p; }
  /** How much the shared breathing holds a sound back at a time, dB. */
  private ebb(t: number, midi: number): number {
    const q = this.phrases.find((p) => t >= p.t && t < p.t + p.len);
    if (!q || q.depth <= 0.5) return 0;
    const u = (t - q.t) / q.len, crest = q.rise + 0.22 * (1 - q.rise), x = u < q.rise ? 1 - u / q.rise : u < crest ? 0 : (u - crest) / (1 - crest);
    return q.depth * (0.5 - 0.5 * Math.cos(Math.PI * x)) * q.share[Math.max(0, Math.min(3, Math.round((midi - 45) / 13)))];
  }
  private add(n: { t: number; slot: number; midi: number; vel: number; dur: number; attack?: number; release?: number }): void {
    const l = this.level.get(n.slot)?.layer;
    if (!l || l.role === 'air') return;
    const to = this.dry[this.hillOf(l)], struck = STRIKES.has(l.inst), ring = ringOf(l.inst, n.midi), rise = Math.max(0.01, n.attack ?? l.attack), fall = Math.max(0.05, n.release ?? l.release);
    const loud = n.vel ** 1.4, last = Math.min(n.dur + fall, struck ? ring * 3.5 : 1e9);
    for (let i = Math.max(0, Math.floor((n.t - this.from) / BIN)); i < to.length; i++) {
      const mid = this.from + (i + 0.5) * BIN, u = mid - n.t;
      if (u > last) break;
      const share = Math.max(0, Math.min(1, u / BIN + 0.5)), e = Math.min(1, Math.max(0, u) / rise), up = struck ? 1 : e * e * (3 - 2 * e), down = u > n.dur ? Math.exp((-4.6 * (u - n.dur)) / fall) : 1;
      const a = loud * up * down * (struck ? Math.exp(-Math.max(0, u) / ring) : 1) * gain(this.levelAt(n.slot, mid) - this.ebb(mid, n.midi));
      to[i] += a * a * share;
    }
  }
}

/** Loudness in dB below which a hill lies flat, and the level that lifts it all the way. */
const FULL = -2;

/** `music` is what plays at a time (musicOf in players.ts). It gives the same object for as long as nothing changes. */
export function hear(stops: RouteStop[], music: (t: number) => Moment, hillOf: (l: Layer) => number): Heard {
  const route = new Route(stops);
  const asked = written(stops); // a world of the listener's own may ask for other chords
  let reach = 1200, plan = writeEvening(route, asked, reach);
  const chords = (t: number) => { while (t + 700 > plan[plan.length - 1].t + plan[plan.length - 1].dur && reach < 60000) { reach *= 3; plan = writeEvening(route, asked, reach); } return plan; };
  const parts = stops.map((_, i) => {
    const s = route.span(i), zero = s.arrive, next = i + 1 < stops.length ? route.span(i + 1) : null, from = zero - s.cross / 2, to = next ? next.arrive - next.cross / 2 : from + 36000;
    let made: Stretch | null = null, full = 0;
    const get = () => (made ??= new Stretch(from - zero, to - zero, -zero, route.seedOf(i), (t) => music(Math.max(0, t) + zero + 0.01), (t) => chords(t + zero), hillOf));
    /** The loudest this place gets, leaving out its rarest moments. */
    const top = () => {
      if (full) return full;
      const q = get(), all: number[] = [];
      for (let t = 0; t < Math.min(to - zero, 420); t += 2) all.push([0, 1, 2, 3].reduce((a, k) => a + q.at(k, t), 0));
      all.sort((a, b) => a - b);
      return (full = 10 * Math.log10((all[Math.floor(all.length * 0.92)] ?? 0) + 1e-9));
    };
    return { zero, from, to, get, top };
  });
  const loud = (hill: number, t: number): number => {
    let i = 0;
    while (i < parts.length - 1 && t >= parts[i].to) i++;
    const p = parts[i], q = Math.max(t, p.from);
    let sum = p.get().at(hill, q - p.zero);
    if (i && t - p.from < RING) sum += parts[i - 1].get().at(hill, q - parts[i - 1].zero);
    if (sum < 1e-7) return 0;
    // twice as loud to the ear is ten decibels; half against the place's own strength, half against all places
    return Math.min(1.15, 2 ** ((10 * Math.log10(sum) - (p.top() + FULL) / 2) / 10));
  };
  return { loud };
}
