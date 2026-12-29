/**
 * Turns short recordings into sounds that can be held for ever.
 *
 * A held note used to be a 1 to 2 second loop that restarted audibly. Here the spectrum of
 * the recording is kept and its phases are redrawn, which gives a loop with no seam and no
 * repeating shape: the same instrument, played by a section that never needs to breathe.
 * Struck recordings keep their attack and get a tail that rings past the end of the file.
 */
import { mulberry, type HeldInstrument, type Instrument, type StruckInstrument } from './model';
import {
  BOWED_VIBE_ZONES, CELLO_ZONES, CHIME_ZONES, CLARINET_ZONES, EGUITAR_ZONES, GLASS_ZONES, GLOCK_ZONES,
  HARMONIUM_ZONES, HARP_ZONES, HORN_ZONES, MARIMBA_ZONES, DAMPERS, PIANO_ZONES, REED_ZONES, type SampleZone,
  STEELPAN_ZONES, VIBE_ZONES, VIOLA_ZONES, VIOLIN_ZONES, XYLO_ZONES,
} from '../samples';

export const TABLE_BITS = 17;
export const TABLE_SIZE = 1 << TABLE_BITS;
const TAIL_SIZE = 1 << 15;

export interface HeldTable {
  kind: 'held';
  /** A real performance with its own movement, not a steady tone. */
  played?: boolean;
  midi: number;
  rate: number;
  data: Float32Array;
}

export interface StruckTable {
  kind: 'struck';
  midi: number;
  rate: number;
  left: Float32Array;
  right: Float32Array;
  /** Seamless continuation, its level where it takes over, and how fast it fades (per second, natural log). */
  tail: Float32Array | null;
  tailGain: number;
  tailFade: number;
}

export type SoundTable = HeldTable | StruckTable;

/** What the loader hands over: decoded audio for a file name. */
export interface Clip {
  rate: number;
  left: Float32Array;
  right: Float32Array;
}

const pick = (zones: SampleZone[], ...midis: number[]) => zones.filter((z) => midis.includes(z.midi));

export const HELD_ZONES: Partial<Record<HeldInstrument, SampleZone[]>> = {
  strings: [...pick(CELLO_ZONES, 36, 43, 50, 57), ...pick(VIOLA_ZONES, 62, 69), ...pick(VIOLIN_ZONES, 76, 83, 86)],
  violins: [...pick(VIOLA_ZONES, 48), ...VIOLIN_ZONES],
  horn: HORN_ZONES,
  organ: HARMONIUM_ZONES,
  reed: [...pick(HARMONIUM_ZONES, 42, 48, 54), ...REED_ZONES],
  clarinet: CLARINET_ZONES,
  glass: [...pick(BOWED_VIBE_ZONES, 57, 64), ...GLASS_ZONES],
  bowed: BOWED_VIBE_ZONES,
};

export const STRUCK_ZONES: Record<StruckInstrument, SampleZone[]> = {
  piano: PIANO_ZONES, pan: STEELPAN_ZONES, marimba: MARIMBA_ZONES, wood: XYLO_ZONES, bar: VIBE_ZONES,
  glock: GLOCK_ZONES, chime: CHIME_ZONES, guitar: EGUITAR_ZONES, harp: HARP_ZONES, log: [],
};

/** Instruments whose own movement matters more than an even tone. */
const PLAYED: ReadonlySet<Instrument> = new Set<Instrument>(['strings', 'violins', 'horn', 'clarinet']);
const MADE_HELD: HeldInstrument[] = ['choir', 'saw', 'hollow', 'warm'];
const MADE_NOTES = [24, 29, 34, 39, 44, 49, 54, 59, 64, 69, 74, 79, 84, 90];

/** Recordings an instrument needs before it can play. */
export function filesFor(inst: Instrument): string[] {
  const zones = (HELD_ZONES as Record<string, SampleZone[]>)[inst] ?? (STRUCK_ZONES as Record<string, SampleZone[]>)[inst];
  const files = zones ? zones.map((z) => z.file) : [];
  return inst === 'piano' ? [...files, ...DAMPERS] : files;
}

const TURNS = new Map<number, { cos: Float64Array; sin: Float64Array }>();

/** In-place radix-2 FFT. */
export function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  let turn = TURNS.get(n);
  if (!turn) {
    turn = { cos: Float64Array.from({ length: n >> 1 }, (_, i) => Math.cos((2 * Math.PI * i) / n)), sin: Float64Array.from({ length: n >> 1 }, (_, i) => Math.sin((2 * Math.PI * i) / n)) };
    TURNS.set(n, turn);
  }
  const { cos, sin } = turn;
  const sg = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, w = 0; k < h; k++, w += step) {
        const a = i + k;
        const b = a + h;
        const xr = re[b] * cos[w] - im[b] * sg * sin[w];
        const xi = re[b] * sg * sin[w] + im[b] * cos[w];
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** Builds a seamless loop whose spectrum has the given magnitudes. Level is set to a fixed RMS. */
function fromMagnitudes(mag: Float64Array, seed: number, rms = 0.12): Float32Array {
  const n = (mag.length - 1) * 2;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const rnd = mulberry(seed);
  for (let k = 1; k < mag.length - 1; k++) {
    const p = rnd() * 2 * Math.PI;
    re[k] = mag[k] * Math.cos(p); im[k] = mag[k] * Math.sin(p);
    re[n - k] = re[k]; im[n - k] = -im[k];
  }
  fft(re, im, true);
  let e = 0;
  for (let i = 0; i < n; i++) e += re[i] * re[i];
  const g = rms / Math.sqrt(e / n + 1e-20);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = re[i] * g;
  return out;
}

function magnitudes(x: Float32Array, from: number, size: number): Float64Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const len = Math.min(size, x.length - from);
  for (let i = 0; i < len; i++) re[i] = x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len));
  fft(re, im, false);
  const mag = new Float64Array(size / 2 + 1);
  for (let k = 0; k < mag.length; k++) mag[k] = Math.hypot(re[k], im[k]);
  return mag;
}

/** How far a recording is from its nominal pitch, in semitones, read from its first two partials. */
function offPitch(mag: Float64Array, binHz: number, midi: number): number {
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  let best = 0;
  let top = -1;
  for (let c = -70; c <= 70; c++) {
    const r = Math.pow(2, c / 1200);
    let s = 0;
    for (const h of [1, 2]) {
      const at = (f0 * h * r) / binHz;
      const half = Math.max(1, (at * 0.0035) | 0); // about 6 cents either way
      for (let k = Math.round(at) - half; k <= Math.round(at) + half; k++) s += (mag[k] ?? 0) ** 2 / (h * (2 * half + 1));
    }
    if (s > top) { top = s; best = c; }
  }
  return best / 100;
}

export function heldFromClip(clip: Clip, midi: number, seed: number): HeldTable {
  const from = Math.min(Math.floor(0.55 * clip.rate), Math.max(0, clip.left.length - TABLE_SIZE));
  const mag = magnitudes(clip.left, from, TABLE_SIZE);
  // Everything well below the note is rumble from the recording.
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  const cut = Math.floor((f0 * 0.55 * TABLE_SIZE) / clip.rate);
  for (let k = 0; k < cut; k++) mag[k] = 0;
  return { kind: 'held', midi: midi + offPitch(mag, clip.rate / TABLE_SIZE, midi), rate: clip.rate, data: fromMagnitudes(steady(mag), seed) };
}

/**
 * Gathers every overtone into one line. Measured in a recording, an overtone is a narrow band, and a band
 * given random phases is noise: it fades in and out by some 13 dB, about as often as it is wide in Hz.
 * A line holds still. What is left around it (`LIFE`) keeps the note from being a test tone.
 */
function steady(mag: Float64Array): Float64Array {
  const out = new Float64Array(mag.length), taken = new Uint8Array(mag.length);
  let top = 0;
  for (const v of mag) top = Math.max(top, v);
  const peaks: number[] = [];
  for (let k = 2; k < mag.length - 2; k++) if (mag[k] > top * 5e-4 && mag[k] >= mag[k - 1] && mag[k] > mag[k + 1]) peaks.push(k);
  peaks.sort((a, b) => mag[b] - mag[a]);
  for (const k of peaks) {
    if (taken[k]) continue;
    const half = Math.max(3, Math.ceil(k * 0.014)); // about 24 cents
    const near: number[] = [];
    for (let j = Math.max(1, k - 4 * half); j <= Math.min(mag.length - 2, k + 4 * half); j += Math.max(1, half >> 3)) near.push(mag[j]);
    near.sort((a, b) => a - b);
    if (mag[k] < 4 * near[near.length >> 1]) continue; // only noise
    let power = 0;
    for (let j = Math.max(1, k - half); j <= Math.min(mag.length - 2, k + half); j++) {
      if (taken[j]) continue;
      power += mag[j] * mag[j];
      out[j] += mag[j] * Math.sqrt(LIFE); taken[j] = 1;
    }
    out[k] = Math.sqrt(power * (1 - LIFE));
  }
  for (let k = 1; k < mag.length - 1; k++) if (!taken[k]) out[k] = mag[k] * 0.3; // the hiss between the overtones
  return out;
}
/** Share of an overtone's power that may move. */
const LIFE = 0.012;

/**
 * Bowed and blown notes keep what makes them real: the bow, the breath and the vibrato of the
 * recording itself. Long stretches of its steady part are laid end to end, each joined where the
 * waves line up, until they fill a loop that never lands on the same seam twice in a row.
 */
export function playedFromClip(clip: Clip, midi: number, seed: number): HeldTable {
  const r = clip.rate;
  const size = TABLE_SIZE * 2;
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  // rumble below the note out, both sides together
  const kh = Math.exp((-2 * Math.PI * Math.max(30, f0 * 0.5)) / r);
  const x = new Float32Array(clip.left.length);
  let y1 = 0, y2 = 0, x1 = 0, x2 = 0;
  for (let i = 0; i < x.length; i++) {
    const a = 0.7 * clip.left[i] + 0.3 * clip.right[i];
    const b = kh * (y1 + a - x1); x1 = a; y1 = b;
    const c = kh * (y2 + b - x2); x2 = b; y2 = c;
    x[i] = c;
  }
  // level with the slow rise and fall taken out, so that every stretch meets the next at the same loudness
  const hop = Math.floor(0.05 * r);
  const env: number[] = [];
  for (let i = 0; i + hop <= x.length; i += hop) env.push(rmsOf(x, i - 3 * hop, i + 4 * hop));
  const top = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.7)];
  let a = Math.floor(0.4 * r / hop);
  let b = env.length - 1;
  while (a < b - 20 && env[a] < top * 0.6) a++;
  while (b > a + 20 && env[b] < top * 0.45) b--;
  for (let i = 0; i < x.length; i++) {
    const p = Math.min(env.length - 1.001, i / hop);
    const j = p | 0;
    x[i] *= 0.12 / Math.max(top * 0.3, env[j] + (env[j + 1] - env[j]) * (p - j));
  }
  const lo = a * hop;
  const hi = Math.min(x.length - 1, b * hop);
  const rnd = mulberry(seed);
  const fade = Math.floor(Math.min(0.35 * r, (hi - lo) * 0.2));
  const out = new Float32Array(size + fade);
  const period = Math.ceil(r / f0) + 1;
  let at = 0;
  let last = lo;
  while (at < size) {
    const len = Math.min(size + fade - at, Math.floor((0.55 + 0.4 * rnd()) * (hi - lo - period)));
    let from = lo + Math.floor(rnd() * Math.max(1, hi - lo - len - period));
    if (Math.abs(from - last) < 0.2 * r) from = lo + ((from - lo + Math.floor((hi - lo - len) / 2)) % Math.max(1, hi - lo - len - period));
    last = from;
    if (at > 0) {
      // slide by up to one wave to where the two agree best
      let best = -Infinity;
      let shift = 0;
      for (let d = 0; d < period; d++) {
        let c = 0;
        for (let i = 0; i < fade; i += 3) c += out[at + i] * x[from + d + i];
        if (c > best) { best = c; shift = d; }
      }
      from += shift;
    }
    for (let i = 0; i < len; i++) {
      const up = at > 0 && i < fade ? Math.sin((Math.PI / 2) * (i / fade)) ** 2 : 1;
      const w = out[at + i] * (1 - up);
      out[at + i] = (at > 0 && i < fade ? w : 0) + x[from + i] * up;
    }
    at += len - fade;
  }
  // close the loop
  for (let i = 0; i < fade; i++) {
    const up = (Math.PI / 2) * (i / fade);
    out[i] = out[i] * Math.sin(up) + out[size + i] * Math.cos(up);
  }
  const data = out.slice(0, size);
  even(data, Math.floor(0.03 * r), 0.7);
  const g = 0.12 / Math.max(1e-6, rmsOf(data, 0, size));
  for (let i = 0; i < size; i++) data[i] *= g;
  return { kind: 'held', played: true, midi: midi + offPitch(magnitudes(x, Math.max(0, Math.min(lo, x.length - TABLE_SIZE)), TABLE_SIZE), r / TABLE_SIZE, midi), rate: r, data };
}

/** Takes most of the flutter out of a loop: `much` of how far each moment lies from the usual loudness. A lone player's vibrato is charming once and a tremble under everything else. */
function even(x: Float32Array, hop: number, much: number): void {
  const n = Math.ceil(x.length / hop), env = new Float64Array(n);
  for (let i = 0; i < n; i++) env[i] = rmsOf(x, (i - 0.75) * hop, (i + 1.75) * hop);
  const usual = [...env].sort((a, b) => a - b)[n >> 1];
  for (let i = 0; i < n; i++) env[i] = Math.min(3, Math.pow(usual / Math.max(env[i], usual * 0.05), much));
  for (let i = 0; i < x.length; i++) { const p = i / hop - 0.5, j = Math.floor(p), a = env[(j + n) % n], b = env[(j + 1) % n]; x[i] *= a + (b - a) * (p - j); }
}

/** Harmonic loudness of the sounds that no recording covers. */
function madeSpectrum(inst: HeldInstrument, midi: number): (h: number, hz: number) => number {
  const peak = (hz: number, at: number, wide: number) => Math.exp(-Math.pow(Math.log2(hz / at) / wide, 2));
  switch (inst) {
    case 'choir':
      return (h, hz) =>
        (0.12 / h + (peak(hz, 330, 0.75) + 0.5 * peak(hz, 760, 0.42) + 0.1 * peak(hz, 2500, 0.3) + 0.05 * peak(hz, 3300, 0.25)) / Math.pow(h, 0.35));
    case 'hollow':
      return (h) => (h % 2 ? 1 : 0.16) / Math.pow(h, 1.7);
    case 'warm':
      return (h) => 1 / Math.pow(h, 2.3 + Math.max(0, midi - 60) * 0.02);
    default:
      return (h) => 1 / h;
  }
}

export function madeHeld(inst: HeldInstrument, midi: number, rate: number, seed: number): HeldTable {
  const mag = new Float64Array(TABLE_SIZE / 2 + 1);
  const loud = madeSpectrum(inst, midi);
  const cents = inst === 'choir' ? 26 : inst === 'saw' ? 9 : 6;
  const hzPerBin = rate / TABLE_SIZE;
  // tuned so that every overtone falls on a line of the loop
  const root = Math.round((440 * Math.pow(2, (midi - 69) / 12)) / hzPerBin);
  const f0 = root * hzPerBin;
  const life = inst === 'choir' ? 0.022 : inst === 'saw' ? 0.016 : LIFE;
  for (let h = 1; h * f0 < Math.min(rate * 0.42, 12000); h++) {
    const hz = h * f0;
    const a = loud(h, hz);
    const sd = Math.max(0.28, hz * (Math.pow(2, cents / 1200) - 1)) / hzPerBin;
    const c = hz / hzPerBin;
    const lo = Math.max(1, Math.floor(c - 4 * sd));
    const hi = Math.min(mag.length - 2, Math.ceil(c + 4 * sd));
    const norm = a * Math.sqrt(life / (sd * Math.sqrt(Math.PI)));
    for (let k = lo; k <= hi; k++) mag[k] += norm * Math.exp(-0.5 * Math.pow((k - c) / sd, 2));
    mag[h * root] += a * Math.sqrt(1 - life);
  }
  return { kind: 'held', midi: 69 + 12 * Math.log2(f0 / 440), rate, data: fromMagnitudes(mag, seed) };
}

function rmsOf(x: Float32Array, a: number, b: number): number {
  let e = 0;
  const lo = Math.max(0, Math.floor(a));
  const hi = Math.min(x.length, Math.floor(b));
  for (let i = lo; i < hi; i++) e += x[i] * x[i];
  return Math.sqrt(e / Math.max(1, hi - lo));
}

/** The pitch that marks a noise of the instrument itself, which no note may pick. */
export const DAMPER = -1000;
/** dB per semitone above middle C by which the felt piano gets quieter. */
const SOFT_TOP = 0.45;

export function struckFromClip(clip: Clip, midi: number, seed: number): StruckTable {
  const r = clip.rate;
  // Find the strike so every note starts on time, and even out the level between recordings.
  let peak = 0;
  for (let i = 0; i < clip.left.length; i++) peak = Math.max(peak, Math.abs(clip.left[i]), Math.abs(clip.right[i]));
  let on = 0;
  while (on < clip.left.length && Math.abs(clip.left[on]) + Math.abs(clip.right[on]) < peak * 0.03) on++;
  on = Math.max(0, on - Math.floor(0.002 * r));
  const L = clip.left.slice(on);
  const R = clip.right.slice(on);
  const e = Math.hypot(rmsOf(L, 0, 0.5 * r), rmsOf(R, 0, 0.5 * r)) / Math.SQRT2;
  const g = 0.12 / Math.max(e, 1e-6);
  for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; }
  const dur = L.length / r;
  let tail: Float32Array | null = null;
  let tailGain = 0;
  let tailFade = 6;
  if (dur > 2.4) {
    const end = L.length - 0.35 * r;
    const early = rmsOf(L, 1.2 * r, 1.7 * r);
    const late = rmsOf(L, end - 0.5 * r, end);
    if (late > 1e-5 && early > late) {
      tailFade = Math.min(8, Math.max(0.12, Math.log(early / late) / ((end - 0.25 * r) / r - 1.45)));
      tail = fromMagnitudes(magnitudes(L, Math.floor(end - 0.74 * r), TAIL_SIZE), seed, 0.12);
      tailGain = late / 0.12;
    }
  }
  const tuned = midi + offPitch(magnitudes(L, Math.floor(0.05 * r), 1 << 16), r / (1 << 16), midi);
  return { kind: 'struck', midi: tuned, rate: r, left: L, right: R, tail, tailGain, tailFade };
}

/**
 * A hollow piece of wood struck in the open: a low bar tone, two bunches of overtones far above it
 * that are gone at once, and the knock itself.
 */
export function madeLog(midi: number, rate: number, seed: number): StruckTable {
  const n = Math.floor(rate * 1.4);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rnd = mulberry(seed);
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  const slow = Math.pow(330 / f0, 0.45);
  // ratio, level in dB, seconds to fade by 60 dB
  const modes = [[1, 0, 1.1], [2.02, -26, 0.5], [4.25, -7, 0.42], [4.88, -5, 0.36], [5.3, -12, 0.3], [9.1, -13, 0.2], [9.9, -17, 0.17], [15.2, -26, 0.09]];
  for (const [ratio, db, fade] of modes) {
    const hz = f0 * ratio * (1 + (rnd() - 0.5) * 0.012);
    if (hz > rate * 0.42) continue;
    const a = Math.pow(10, db / 20);
    const k = 6.9 / (fade * slow);
    const p = rnd() * 0.6;
    const q = rnd() * 0.6;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const e = a * Math.exp(-k * t) * Math.min(1, t / 0.0012);
      const w = 2 * Math.PI * hz * t;
      left[i] += e * Math.sin(w + p); right[i] += e * Math.sin(w + q);
    }
  }
  // the knock, heard through the hollow
  let u = 0;
  let v = 0;
  const kn = 1 - Math.exp((-2 * Math.PI * f0 * 5) / rate);
  for (let i = 0; i < rate * 0.03; i++) {
    const x = (rnd() * 2 - 1) * Math.exp(-i / rate / 0.005);
    u += kn * (x - u); v += kn * (u - v);
    left[i] += v * 1.3; right[i] += v * 1.2;
  }
  const g = 0.12 / Math.max(1e-6, rmsOf(left, 0, 0.25 * rate));
  for (let i = 0; i < n; i++) { left[i] *= g; right[i] *= g; }
  return { kind: 'struck', midi, rate, left, right, tail: null, tailGain: 0, tailFade: 6 };
}

/** Every table an instrument needs, built from its recordings (or from nothing, for made sounds). */
export function buildInstrument(inst: Instrument, clips: Map<string, Clip>, rate = 44100): SoundTable[] {
  const out: SoundTable[] = [];
  if (MADE_HELD.includes(inst as HeldInstrument)) {
    MADE_NOTES.forEach((m, i) => out.push(madeHeld(inst as HeldInstrument, m, rate, 900 + i)));
    return out;
  }
  if (inst === 'log') {
    [36, 43, 50, 57, 64, 71, 78, 85].forEach((m, i) => out.push(madeLog(m, rate, 700 + i)));
    return out;
  }
  const held = HELD_ZONES[inst as HeldInstrument];
  const struck = STRUCK_ZONES[inst as StruckInstrument];
  (held ?? struck ?? []).forEach((z, i) => {
    const clip = clips.get(z.file);
    if (!clip) return;
    out.push(held ? (PLAYED.has(inst) ? playedFromClip : heldFromClip)(clip, z.midi, 100 + i) : struckFromClip(clip, z.midi, 500 + i));
  });
  if (inst === 'piano') {
    // a soft hand: the higher the note, the lighter the strike
    for (const z of out as StruckTable[]) {
      const g = Math.pow(10, -SOFT_TOP * Math.max(0, z.midi - 60) / 20);
      for (let i = 0; i < z.left.length; i++) { z.left[i] *= g; z.right[i] *= g; }
      z.tailGain *= g;
    }
  }
  if (inst === 'piano') for (const f of DAMPERS) {
    const clip = clips.get(f);
    if (clip) out.push({ ...struckFromClip(clip, 60, 1), midi: DAMPER, tail: null });
  }
  return out;
}
