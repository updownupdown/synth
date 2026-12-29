/**
 * How alike two songs sound, as one number everything uses: the map lies by it (tools/map/layout.ts), and the
 * music goes by it when it looks for a place to wander to. It is worked out from what a song plays here,
 * so it changes when a song is tuned.
 */
import { momentOf } from '../audio/core/conductor';
import type { Instrument, Song } from '../audio/core/model';

/** Instruments that sound related. The first five are held, the next five struck or plucked. */
export const KIN = ['bowed', 'blown', 'pipes', 'voices', 'ringing', 'piano', 'pan', 'wood', 'metal', 'plucked', 'drums'] as const;
export type Kin = (typeof KIN)[number];
const KIN_OF: Partial<Record<Instrument, Kin>> = {
  strings: 'bowed', violins: 'bowed', horn: 'blown', clarinet: 'blown', organ: 'pipes', reed: 'pipes', choir: 'voices', saw: 'voices', hollow: 'voices', warm: 'voices', synth: 'voices',
  glass: 'ringing', bowed: 'ringing', piano: 'piano', pan: 'pan', marimba: 'wood', wood: 'wood', log: 'wood', bar: 'metal', glock: 'metal', chime: 'metal', guitar: 'plucked', harp: 'plucked', drum: 'drums',
};
/** How near two kinds are, 1 = the same. What isn't named here is a stranger. */
const NEAR: Array<[Kin, Kin, number]> = [
  ['bowed', 'voices', 0.6], ['bowed', 'blown', 0.5], ['bowed', 'pipes', 0.5], ['bowed', 'ringing', 0.35], ['blown', 'pipes', 0.6], ['blown', 'voices', 0.5], ['pipes', 'voices', 0.6], ['pipes', 'ringing', 0.35], ['voices', 'ringing', 0.5],
  ['piano', 'plucked', 0.6], ['piano', 'metal', 0.3], ['pan', 'metal', 0.6], ['pan', 'wood', 0.5], ['wood', 'metal', 0.45], ['wood', 'plucked', 0.3], ['wood', 'drums', 0.35], ['ringing', 'metal', 0.35], ['pan', 'plucked', 0.3],
];
const KERNEL = KIN.map((a) => KIN.map((b) => (a === b ? 1 : NEAR.find(([p, q]) => (p === a && q === b) || (p === b && q === a))?.[2] ?? 0)));

export interface Traits {
  /** How much of each kind of instrument is heard. */
  kin: number[];
  /** Where the sound lies, in octaves; how open it is, in octaves; how big and long the room, in doublings; how much of it is heard, dB. */
  high: number; bright: number; long: number; wet: number;
  /** Strikes a second and seconds a chord stays, in doublings. */
  busy: number; slow: number;
  /** Place on the circle of fifths of the major key with the same notes. */
  key: number;
}
const known = new WeakMap<Song, Traits>();
export function traitsOf(song: Song): Traits {
  const have = known.get(song);
  if (have) return have;
  const all = song.scenes.reduce((a, s) => a + s.dur, 0), kin = KIN.map(() => 0);
  let power = 0, high = 0, bright = 0, busy = 0, hold = 0;
  song.scenes.forEach((s, i) => {
    const m = momentOf(song, i), share = s.dur / all;
    let strikes = 0, top = 1e-9;
    for (const l of m.layers) if (l.role !== 'air') top = Math.max(top, 10 ** (l.level / 10));
    for (const l of m.layers) {
      if (l.role === 'air') continue;
      const p = 10 ** (l.level / 10), k = KIN_OF[l.inst];
      if (k) kin[KIN.indexOf(k)] += share * p;
      power += share * p; high += (share * p * (l.lo + l.hi)) / 24; bright += share * p * Math.log2(Math.max(200, l.cut));
      if (p < top * 0.01) continue;
      if (l.step > 0) strikes = Math.max(strikes, l.busy / l.step); else if (l.role === 'chords' || l.role === 'line' || l.role === 'hand' || l.role === 'hits' || l.role === 'run') strikes = Math.max(strikes, l.voices / Math.max(1, l.every));
    }
    busy += share * Math.log2(strikes + 0.12);
    const c = m.harmony.chords, w = c.map((q) => q.weight ?? 1), long = c.reduce((a, q, j) => a + w[j] * (q.sec ?? (m.harmony.hold[0] + m.harmony.hold[1]) / 2), 0) / w.reduce((a, b) => a + b, 0);
    hold += share * Math.log2(Math.max(2, Math.min(40, long)));
  });
  // the ear hears a quiet instrument as a good part of a loud one, not as a hundredth
  const heard = kin.map((v) => (v / power) ** 0.3 * (v / power > 0.002 ? 1 : 0)), size = Math.sqrt(heard.reduce((a, x, i) => a + heard.reduce((b, y, j) => b + x * y * KERNEL[i][j], 0), 0)) || 1;
  const { tonic, scale } = song.harmony;
  const t: Traits = {
    kin: heard.map((v) => v / size), high: high / power, bright: bright / power, long: Math.log2(song.space.decay * song.space.size), wet: song.space.level,
    busy, slow: hold, key: (((tonic + (scale.includes(4) ? 0 : 3)) * 7) % 12 + 12) % 12,
  };
  known.set(song, t);
  return t;
}
const cap = (v: number, most = 1): number => Math.min(most, Math.abs(v));
/** Each side of the difference between two songs, 0 = the same, 1 = nothing in common. */
export function differences(a: Song, b: Song): { instruments: number; tone: number; room: number; pace: number; key: number } {
  const p = traitsOf(a), q = traitsOf(b), d = Math.abs(p.key - q.key);
  let same = 0;
  for (let i = 0; i < KIN.length; i++) for (let j = 0; j < KIN.length; j++) same += p.kin[i] * q.kin[j] * KERNEL[i][j];
  return {
    instruments: Math.sqrt(Math.max(0, 1 - same)), tone: cap((p.high - q.high) / 1.8) * 0.5 + cap((p.bright - q.bright) / 2) * 0.5,
    room: cap((p.long - q.long) / 2.4) * 0.6 + cap((p.wet - q.wet) / 12) * 0.4, pace: cap((p.busy - q.busy) / 5) * 0.65 + cap((p.slow - q.slow) / 3) * 0.35, key: Math.min(d, 12 - d) / 6,
  };
}
/** 0 = they could be one piece, 1 = strangers. Instruments count most, then pace. */
export function apartIn(a: Song, b: Song): number {
  if (a === b) return 0;
  const d = differences(a, b);
  return 0.46 * d.instruments + 0.2 * d.pace + 0.14 * d.room + 0.1 * d.tone + 0.1 * d.key;
}
