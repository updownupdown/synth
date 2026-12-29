/**
 * Translates between a moment and the sliders. A slider shows how loud its instruments are in
 * the music right now; moving it changes the music by exactly that difference.
 */
import type { Moment } from './core/conductor';
import { FAMILY, HELD, type Layer } from './core/model';
import type { ReverbSpace, SynthParams, VoiceKey } from './types';

export const VOICE_KEYS: VoiceKey[] = ['droneMix', 'pianoMix', 'malletMix', 'xyloMix', 'bellMix', 'choirMix', 'clarinetMix', 'pluckMix', 'subMix', 'percMix'];

/** Layers above -38 dB of the loudest are worth a slider. */
const SPAN = 48;
const FULL = 0.8;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const toDb = (v: number): number => (v - FULL) * SPAN;
const isAir = (l: Layer): boolean => l.inst === 'air' && l.role === 'air';

const top = (m: Moment): number => Math.max(-60, ...m.layers.filter((l) => !isAir(l)).map((l) => l.level));

/** What joins the music when a slider that was at zero is raised. */
const JOIN: Record<VoiceKey, Partial<Layer> & Pick<Layer, 'inst' | 'role' | 'lo' | 'hi'>> = {
  droneMix: { inst: 'strings', role: 'drone', lo: 45, hi: 72, voices: 4, every: 12 },
  pianoMix: { inst: 'piano', role: 'line', lo: 55, hi: 79, every: 4, step: 1.1, busy: 0.6 },
  malletMix: { inst: 'pan', role: 'pulse', lo: 52, hi: 74, voices: 4, step: 0.25, busy: 0.5 },
  xyloMix: { inst: 'wood', role: 'pulse', lo: 60, hi: 84, voices: 4, step: 0.32, busy: 0.3 },
  bellMix: { inst: 'bar', role: 'line', lo: 64, hi: 88, every: 5, step: 0.9 },
  choirMix: { inst: 'choir', role: 'pad', lo: 55, hi: 76, voices: 4, every: 10, attack: 1.6, release: 5 },
  clarinetMix: { inst: 'clarinet', role: 'pad', lo: 55, hi: 76, voices: 2, every: 9, attack: 1.4, release: 4 },
  pluckMix: { inst: 'guitar', role: 'line', lo: 52, hi: 76, every: 4, step: 0.7 },
  subMix: { inst: 'organ', role: 'drone', lo: 41, hi: 65, voices: 3, every: 12 },
  percMix: { inst: 'drum', role: 'hits', lo: 31, hi: 31, every: 5, step: 1.2, busy: 0.4 },
};

function joining(key: VoiceKey, level: number): Layer {
  const held = HELD.has(JOIN[key].inst);
  return {
    id: `added-${key}`, level, voices: 1, every: 8, step: 0, busy: JOIN[key].role === 'drone' ? 1 : 0.4, follow: true, attack: held ? 3 : 0.002, release: held ? 4 : 3, cut: 2600, open: 0.8,
    waver: 0.25, depth: 0.15, grit: 0.05, width: 0.7, room: 0.6, echo: 0.1, drive: 0, colour: 0.4, ...JOIN[key],
  };
}

const SPACES: Array<[ReverbSpace, number, number, number]> = [['room', 0, 1.4, 0.6], ['hall', 2.4, 3.6, 0.9], ['cathedral', 5, 7, 1.15], ['infinite', 10, 14, 1.4]];
const spaceOf = (decay: number): ReverbSpace => SPACES.reduce((a, b) => (decay >= b[1] ? b : a))[0];

const weighted = (m: Moment, pick: (l: Layer) => number | null): number | null => {
  let s = 0;
  let w = 0;
  for (const l of m.layers) {
    const v = pick(l);
    if (v === null) continue;
    const g = Math.pow(10, l.level / 20);
    s += g * v; w += g;
  }
  return w > 0 ? s / w : null;
};
const holdOf = (m: Moment): number => Math.sqrt(m.harmony.hold[0] * m.harmony.hold[1]);

/** Slider positions that describe a moment as it is. */
export function paramsOf(m: Moment, keep: SynthParams): SynthParams {
  const t = top(m);
  const mix = {} as Record<VoiceKey, number>;
  for (const k of VOICE_KEYS) {
    const mine = m.layers.filter((l) => FAMILY[l.inst] === k && !isAir(l)).map((l) => l.level);
    const v = mine.length ? FULL + (Math.max(...mine) - t) / SPAN : 0;
    mix[k] = v < 0.06 ? 0 : clamp(Math.round(v * 100) / 100);
  }
  const airs = m.layers.filter(isAir).map((l) => l.level);
  const r2 = (v: number) => Math.round(clamp(v) * 100) / 100;
  return {
    ...keep, ...mix,
    airMix: airs.length ? r2(FULL + (Math.max(...airs) - t) / SPAN) : 0,
    brightness: r2(0.5 + (weighted(m, (l) => (isAir(l) || l.inst === 'sub' ? null : Math.log2(l.cut / 2000))) ?? 0) / 8),
    attack: clamp(weighted(m, (l) => (HELD.has(l.inst) ? l.attack : null)) ?? 2, 0.05, 10), release: clamp(weighted(m, (l) => (HELD.has(l.inst) ? l.release : null)) ?? 3, 0.6, 14),
    reverbSpace: spaceOf(m.space.decay), reverbMix: r2(0.6 + m.space.level / 40), shimmer: r2(m.space.shimmer / 0.7),
    tapeWow: r2(m.tape.wow), warmth: r2(m.tape.drive / 0.6), echoMix: r2(weighted(m, (l) => l.echo) ?? 0),
    felt: 0.5, motion: 0.5, pace: Math.round(clamp(holdOf(m), 3.2, 18) * 10) / 10,
  };
}

export type Touched = Partial<SynthParams>;

/** Applies what the listener changed to a moment. */
export function reshape(m: Moment, natural: SynthParams, t: Touched): Moment {
  const keys = Object.keys(t) as Array<keyof SynthParams>;
  if (!keys.length) return m;
  const diff = (k: keyof SynthParams): number => (typeof t[k] === 'number' ? (t[k] as number) - (natural[k] as number) : 0);
  const loud = top(m);
  let layers = m.layers.map((l) => ({ ...l }));
  for (const k of VOICE_KEYS) {
    const v = t[k];
    if (v === undefined) continue;
    if (v < 0.02) layers = layers.filter((l) => FAMILY[l.inst] !== k || isAir(l));
    else if (natural[k] > 0) layers.forEach((l) => { if (FAMILY[l.inst] === k && !isAir(l)) l.level += toDb(v) - toDb(natural[k]); });
    else layers.push(joining(k, loud + toDb(v)));
  }
  if (t.airMix !== undefined) {
    if (t.airMix < 0.02) layers = layers.filter((l) => !isAir(l));
    else layers.forEach((l) => { if (isAir(l)) l.level += diff('airMix') * SPAN; });
  }
  const open = Math.pow(2, diff('brightness') * 6);
  const slow = t.pace !== undefined ? t.pace / natural.pace : 1;
  for (const l of layers) {
    if (l.inst !== 'sub') l.cut = clamp(l.cut * open, 90, 16000);
    if (l.inst === 'piano') l.cut = clamp(l.cut * Math.pow(2, diff('felt') * -4), 90, 16000);
    if (HELD.has(l.inst)) {
      if (t.attack !== undefined) l.attack = clamp((l.attack * t.attack) / natural.attack, 0.005, 14);
      if (t.release !== undefined) l.release = clamp((l.release * t.release) / natural.release, 0.05, 18);
    }
    if (l.role === 'drone') l.every *= slow;
    l.echo = clamp(l.echo + diff('echoMix'), 0, 1);
    l.depth = clamp(l.depth * (1 + diff('motion') * 2), 0, 1);
  }
  const chosen = t.reverbSpace !== undefined && t.reverbSpace !== natural.reverbSpace ? SPACES.find((s) => s[0] === t.reverbSpace) : undefined;
  return {
    harmony: { ...m.harmony, hold: [m.harmony.hold[0] * slow, m.harmony.hold[1] * slow], chords: slow === 1 ? m.harmony.chords : m.harmony.chords.map((c) => (c.sec ? { ...c, sec: c.sec * slow } : c)) },
    layers,
    space: {
      ...m.space, ...(chosen ? { decay: chosen[2], size: chosen[3] } : {}), level: m.space.level + diff('reverbMix') * 40,
      shimmer: clamp(m.space.shimmer + diff('shimmer') * 0.7, 0, 0.7),
    },
    tape: { ...m.tape, wow: clamp(m.tape.wow + diff('tapeWow')), drive: clamp(m.tape.drive + diff('warmth') * 0.6, 0, 0.6) },
    ...(m.breath ? { breath: { ...m.breath, every: m.breath.every * slow } } : {}),
  };
}

const mod = (a: number): number => ((a % 12) + 12) % 12;
/** Moves a harmony to another key or mode. Notes outside the new scale go to the nearest inside it. */
export function rekey(m: Moment, key: { tonic?: number; scale?: number[] }): Moment {
  const h = m.harmony;
  const scale = key.scale ?? h.scale;
  const degree = (n: number): number => {
    const k = mod(n);
    if (!key.scale || key.scale.join() === h.scale.join()) return k; // only moved, not recast
    const at = h.scale.indexOf(k);
    if (at >= 0 && h.scale.length === scale.length) return scale[at];
    return scale.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a));
  };
  return {
    ...m,
    harmony: {
      ...h, tonic: key.tonic ?? h.tonic, scale, home: h.home.map(degree),
      chords: h.chords.map((c) => ({ ...c, bass: degree(c.bass), notes: [...new Set(c.notes.map(degree))] })),
    },
  };
}

/** The mode each mood leans on. */
export const MOOD_SCALE: Record<string, number[] | undefined> = {
  melancholic: [0, 2, 3, 5, 7, 8, 10], bittersweet: [0, 2, 3, 5, 7, 9, 10], weightless: [0, 2, 4, 6, 7, 9, 11], shadowed: [0, 1, 3, 5, 7, 8, 10], nostalgic: [0, 2, 4, 5, 7, 9, 11],
};
