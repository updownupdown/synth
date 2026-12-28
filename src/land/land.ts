/** The whole land of an evening: its hills, what stands on them and whose country it is, at any moment. */
import { Score, type EveningChord } from './score';
import { Players, type Play } from './players';
import { NUDGE, settle, sow, type Thing } from './sow';

const STEP = 0.25, BEFORE = 120;
/** A place the music goes to: when it is reached and left, how long the way there takes, and what decides its look. */
export interface Part { group: string; seed: number; at: number; leave: number; cross: number }
export interface Seen { thing: Thing; alpha: number }

export class Land {
  readonly score: Score;
  /** Each settles on its hill when it first comes into view, since only then its hill is worked out. */
  private readonly things: Thing[];
  private readonly settled = new Map<Thing, Thing>();
  private readonly near = new Map<number, number[]>();
  readonly players: Players;
  /** `play` is the music as it is written: which instruments play at a time, and how loud. */
  constructor(parts: Part[], private readonly country: (t: number) => number[], play: Play | null, chords: EveningChord[], like?: Land) {
    this.score = new Score(chords);
    this.players = like ? like.players : new Players(play!);
    if (like) { this.things = like.things; this.settled = like.settled; return; }
    this.things = parts.flatMap((p, i) => {
      const next = parts[i + 1], from = p.at - p.cross / 2 - (i ? 0 : 60), to = next ? next.at - next.cross / 2 : p.leave + 150;
      return sow(p.group, p.seed, from, to, (t) => this.biome(t));
    }).sort((a, b) => a.t - b.t);
  }
  /** The same land over other harmonies: everything stays where it stands. */
  over(chords: EveningChord[]): Land { return new Land([], this.country, null, chords, this); }
  /** Whose country it is at a time, to the nearest two seconds. */
  biome(t: number): number[] {
    const k = Math.round(t / 2);
    let b = this.near.get(k);
    if (!b) { b = this.country(k * 2); this.near.set(k, b); }
    return b;
  }
  /** The height of a hill, 34 at the bottom of the picture and 72 at the horizon. Rounded a little, so no slope ends in a corner. */
  pitch = (v: number, t: number): number => {
    const q = Math.max(0, (t + BEFORE) / STEP), i = Math.floor(q), f = q - i;
    return this.height(v, i) * (1 - f) + this.height(v, i + 1) * f;
  };
  private readonly heights = [0, 1, 2, 3].map(() => new Map<number, number>());
  private height(v: number, i: number): number {
    let h = this.heights[v].get(i);
    if (h === undefined) {
      const t = i * STEP - BEFORE, p = (d: number) => this.players.height(v, t + d);
      h = (p(-1.6) + 2 * p(-0.8) + 3 * p(0) + 2 * p(0.8) + p(1.6)) / 9;
      this.heights[v].set(i, h);
    }
    return h;
  }
  between(a: number, b: number): Thing[] {
    let lo = 0, hi = this.things.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.things[m].t < a - NUDGE) lo = m + 1; else hi = m; }
    const out: Thing[] = [];
    for (; lo < this.things.length && this.things[lo].t <= b + NUDGE; lo++) {
      const q = this.things[lo];
      let s = this.settled.get(q);
      if (!s) this.settled.set(q, s = settle(q, this.pitch));
      if (s.t >= a && s.t <= b) out.push(s);
    }
    return out;
  }
}

const mixed = (a: number[], b: number[], k: number): number[] => a.map((v, i) => v + (b[i] - v) * k);

/** A land on its way to becoming another. `moved` is how much later the same spot lies in the new one. */
export class Morph {
  constructor(readonly from: Land, readonly to: Land, readonly moved: number, readonly k: number) {}
  pitch = (v: number, t: number): number => this.from.pitch(v, t - this.moved) * (1 - this.k) + this.to.pitch(v, t) * this.k;
  biome = (t: number): number[] => mixed(this.from.biome(t - this.moved), this.to.biome(t), this.k);
  seen(a: number, b: number): Seen[] {
    const now = this.to.between(a, b), was = this.from.between(a - this.moved, b - this.moved);
    const same = (p: Thing, q: Thing, d: number) => p.kind === q.kind && Math.abs(p.t - q.t - d) < 0.5;
    const old = new Map(was.map((q) => [q.key, q])), next = new Map(now.map((q) => [q.key, q]));
    return [
      ...now.map((thing) => { const o = old.get(thing.key); return { thing, alpha: o && same(thing, o, this.moved) ? 1 : this.k }; }),
      ...was.filter((o) => { const q = next.get(o.key); return !(q && same(q, o, this.moved)); }).map((o) => ({ thing: { ...o, t: o.t + this.moved }, alpha: 1 - this.k })),
    ];
  }
}

/** Two stretches of the same land with the long way between them left out, joined by a gentle slope at `mid`. `moved` is how much later the first one lies here. */
export class Cut {
  constructor(private readonly land: Land, private readonly moved: number, private readonly mid: number, private readonly ahead: boolean) {}
  private side(t: number): number { const u = Math.max(0, Math.min(1, (t - this.mid) / 9 + 0.5)), k = u * u * (3 - 2 * u); return this.ahead ? k : 1 - k; }
  pitch = (v: number, t: number): number => { const k = this.side(t); return (k < 1 ? this.land.pitch(v, t - this.moved) * (1 - k) : 0) + (k > 0 ? this.land.pitch(v, t) * k : 0); };
  biome = (t: number): number[] => { const k = this.side(t); return k <= 0 ? this.land.biome(t - this.moved) : k >= 1 ? this.land.biome(t) : mixed(this.land.biome(t - this.moved), this.land.biome(t), k); };
  seen(a: number, b: number): Seen[] {
    const there = (t: number) => (t > this.mid) === this.ahead;
    return [
      ...this.land.between(a - this.moved, b - this.moved).map((q) => ({ thing: { ...q, t: q.t + this.moved }, alpha: 1 })).filter((q) => !there(q.thing.t)),
      ...this.land.between(a, b).filter((q) => there(q.t)).map((thing) => ({ thing, alpha: 1 })),
    ];
  }
}
export const still = (l: Land): Pick<Morph, 'pitch' | 'biome' | 'seen'> => ({ pitch: l.pitch, biome: (t) => l.biome(t), seen: (a, b) => l.between(a, b).map((thing) => ({ thing, alpha: 1 })) });
