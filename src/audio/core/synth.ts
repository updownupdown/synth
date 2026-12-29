/**
 * The whole instrument as plain arithmetic: voices, layer strips, room, tape and limiter.
 *
 * It has no browser dependencies, so the audio thread on a phone and the offline renderer
 * that scores it against recordings run exactly the same code. Nothing is allocated while
 * it plays.
 */
import {
  dbToGain, HELD, mulberry, type Instrument, type Layer, type Note, type Phrase, type Space, type Tape,
} from './model';
import { DAMPER, type HeldTable, type SoundTable, type StruckTable } from './tables';

export const BLOCK = 128;
export const SLOTS = 24;
const VOICES = 96;
/** Voices kept free, so that a new note never has to cut a sounding one. */
const SPARE = 8;
const LINES = 16;
const NOISE = 1 << 16;
const TAU = Math.PI * 2;
/** Samples in one turn of a synth wave, and how many oscillators play it for one note. */
const CYCLE = 2048;
const OSC = 5;
const OSC_SIDE = [-0.9, 0.7, 0, -0.6, 0.95];
const OSC_GAIN = Math.SQRT2 / Math.sqrt(OSC);

const enum K { Off, Held, Struck, Sub, Drum, Air, Synth }

/** A number that glides to its target. */
class Glide {
  v: number;
  private to: number;
  private left = 0;
  constructor(v: number) { this.v = v; this.to = v; }
  set(to: number, blocks: number): void {
    this.to = to;
    this.left = Math.max(1, Math.round(blocks));
  }
  step(): number {
    if (this.left > 0) {
      this.v += (this.to - this.v) / this.left;
      this.left--;
    }
    return this.v;
  }
}

/** Where the overtones of a round drumhead lie, against its lowest tone. */
const SKIN = [1, 1.594, 2.136, 2.296, 2.653, 3.156];

class Voice {
  kind: K = K.Off;
  slot = 0;
  midi = 0;
  born = 0;
  vel = 0;
  /** Samples until the release begins. */
  hold = 0;
  env = 0;
  rise = 0;
  fall = 1;
  releasing = false;
  leaving = false;
  gain = 0;
  data: Float32Array = EMPTY;
  dataR: Float32Array = EMPTY;
  tail: Float32Array | null = null;
  tailGain = 0;
  tailFade = 0;
  tailPos = 0;
  tailR = 0;
  mask = 0;
  pos = 0;
  posR = 0;
  inc = 0;
  /** How far a synth voice's oscillators reach up and down, as a share of its pitch, and where each is in its turn. */
  inc2 = 0;
  /** How far off its pitch it still is, semitones, and how fast it settles. */
  off = 0;
  settle = 1;
  readonly turns = new Float64Array(OSC);
  readonly shake = new Float64Array(OSC);
  panL = 1;
  panR = 1;
  lfo = 0;
  lfoRate = 1;
  drift = 0;
  rough = 0;
  rough2 = 0;
  driftRate = 0;
  /** Each ear hears one reading of the table, not a mix of two. */
  whole = false;
  age = 0;
  l1 = 0; l2 = 0; r1 = 0; r2 = 0;
  n1 = 0; n2 = 0; n3 = 0; n4 = 0;
  f0 = 0;
}
const EMPTY = new Float32Array(2);

class Slot {
  inst: Instrument = 'warm';
  layer: Layer | null = null;
  readonly level = new Glide(0);
  readonly trim = new Glide(1);
  readonly cut = new Glide(2000);
  readonly depth = new Glide(0);
  readonly grit = new Glide(0);
  readonly width = new Glide(0.7);
  readonly room = new Glide(0.5);
  readonly echo = new Glide(0);
  readonly drive = new Glide(0);
  readonly colour = new Glide(0.5);
  open = 0;
  /** Noise of bow, breath or felt, which lives inside the notes and goes with them. */
  readonly bow = new Glide(0);
  bowA = 0;
  bowB = 0;
  bowC = 0;
  bowD = 0;
  /** Bellows: where the stroke is, how long this one takes, and the noise of the air. */
  stroke = 0;
  pace = 1;
  airL = 0;
  airR = 0;
  hush = 0;
  /** Middle of its range as a note, and its gain from the shared breathing. */
  at = 60;
  air = 1;
  waver = 0;
  energy = 0;
  /** How strongly notes were ringing when the dampers came down on them, and when that last was heard. */
  lift = 0;
  lifted = 0;
  used = false;
}

const waves = new Map<string, Float32Array>();
/** One turn of a wave with the given partials, one sample longer so that reading between samples is easy. */
function wave(tone: number[] = [0, -12, -20]): Float32Array {
  const key = tone.join();
  let w = waves.get(key);
  if (w) return w;
  w = new Float32Array(CYCLE + 1);
  let e = 0;
  tone.forEach((db, h) => {
    const a = dbToGain(db);
    e += (a * a) / 2;
    const ph = h * h * 2.4;
    for (let i = 0; i <= CYCLE; i++) w![i] += a * Math.sin((TAU * (h + 1) * i) / CYCLE + ph);
  });
  const g = 0.11 / Math.sqrt(e);
  for (let i = 0; i <= CYCLE; i++) w[i] *= g;
  if (waves.size > 200) waves.clear();
  waves.set(key, w);
  return w;
}

type Shape = ['low' | 'bell' | 'high', number];
/** Where the tape's tone controls sit. */
const TONE: Shape[] = [['low', 95], ['bell', 240], ['bell', 700], ['bell', 2200], ['high', 5200], ['bell', 3600]];
/** Where the width controls sit. */
const REGIONS: Shape[] = [['low', 170], ['bell', 370], ['bell', 1320], ['high', 2900]];

class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0;
  xl1 = 0; xl2 = 0; yl1 = 0; yl2 = 0; xr1 = 0; xr2 = 0; yr1 = 0; yr2 = 0;
  shape(type: 'low' | 'bell' | 'high', hz: number, db: number, rate: number): void {
    const A = Math.pow(10, db / 40);
    const w = (TAU * hz) / rate;
    const c = Math.cos(w);
    const s = Math.sin(w);
    if (type === 'bell') {
      const al = s / (2 * 0.8);
      const n = 1 + al / A;
      this.b0 = (1 + al * A) / n; this.b1 = (-2 * c) / n; this.b2 = (1 - al * A) / n;
      this.a1 = (-2 * c) / n; this.a2 = (1 - al / A) / n;
      return;
    }
    const q = 2 * Math.sqrt(A) * (s / 2) * Math.SQRT2;
    const d = type === 'low' ? 1 : -1;
    const n = A + 1 + d * (A - 1) * c + q;
    this.b0 = (A * (A + 1 - d * (A - 1) * c + q)) / n;
    this.b1 = (d * 2 * A * (A - 1 - d * (A + 1) * c)) / n;
    this.b2 = (A * (A + 1 - d * (A - 1) * c - q)) / n;
    this.a1 = (d * -2 * (A - 1 + d * (A + 1) * c)) / n;
    this.a2 = (A + 1 + d * (A - 1) * c - q) / n;
  }
  one(X: Float32Array, n: number): void {
    const { b0, b1, b2, a1, a2 } = this;
    let { xl1, xl2, yl1, yl2 } = this;
    for (let i = 0; i < n; i++) {
      const x = X[i];
      const y = b0 * x + b1 * xl1 + b2 * xl2 - a1 * yl1 - a2 * yl2;
      xl2 = xl1; xl1 = x; yl2 = yl1; yl1 = y; X[i] = y;
    }
    this.xl1 = xl1; this.xl2 = xl2; this.yl1 = yl1 + 1e-18; this.yl2 = yl2;
  }
  run(L: Float32Array, R: Float32Array, n: number): void {
    const { b0, b1, b2, a1, a2 } = this;
    let { xl1, xl2, yl1, yl2, xr1, xr2, yr1, yr2 } = this;
    for (let i = 0; i < n; i++) {
      const x = L[i];
      const y = b0 * x + b1 * xl1 + b2 * xl2 - a1 * yl1 - a2 * yl2;
      xl2 = xl1; xl1 = x; yl2 = yl1; yl1 = y; L[i] = y;
      const u = R[i];
      const v = b0 * u + b1 * xr1 + b2 * xr2 - a1 * yr1 - a2 * yr2;
      xr2 = xr1; xr1 = u; yr2 = yr1; yr1 = v; R[i] = v;
    }
    const z = 1e-18;
    this.xl1 = xl1; this.xl2 = xl2; this.yl1 = yl1 + z; this.yl2 = yl2; this.xr1 = xr1; this.xr2 = xr2; this.yr1 = yr1 + z; this.yr2 = yr2;
  }
}

/** Sixteen cross-fed delays with separate decay for lows, mids and highs. */
class Room {
  private readonly buf: Float32Array[] = [];
  private readonly mask: number[] = [];
  private readonly len = new Float64Array(LINES);
  private readonly hi = new Float64Array(LINES);
  private readonly lo = new Float64Array(LINES);
  private readonly gm = new Float64Array(LINES);
  private readonly gh = new Float64Array(LINES);
  private readonly gl = new Float64Array(LINES);
  private readonly inA = new Float64Array(BLOCK);
  private readonly inB = new Float64Array(BLOCK);
  private readonly lines = Array.from({ length: LINES }, () => new Float64Array(BLOCK));
  private readonly ap: Float32Array[] = [];
  private readonly apLen: number[] = [];
  private w = 0;
  private kh = 0.3;
  private kl = 0.02;
  private phase = 0;
  private norm = 1;
  private pre: Float32Array;
  private preR: Float32Array;
  private preLen = 1000;
  private last = '';
  // octave-up glow
  private glow: Float32Array;
  private gp = 0;
  constructor(private readonly rate: number) {
    for (let i = 0; i < LINES; i++) {
      const n = 1 << 15;
      this.buf.push(new Float32Array(n));
      this.mask.push(n - 1);
    }
    [0.0047, 0.0036, 0.0127, 0.0093, 0.0051, 0.0039, 0.0119, 0.0101].forEach((t) => {
      this.apLen.push(Math.round(t * rate));
      this.ap.push(new Float32Array(2048));
    });
    this.pre = new Float32Array(1 << 14);
    this.preR = new Float32Array(1 << 14);
    this.glow = new Float32Array(1 << 14);
  }
  set(decay: number, size: number, damp: number, low: number): void {
    const key = `${decay.toFixed(3)}|${size.toFixed(3)}|${damp.toFixed(0)}|${low.toFixed(2)}`;
    if (key === this.last) return;
    this.last = key;
    const base = [31.7, 37.1, 41.9, 43.3, 47.9, 53.3, 59.1, 61.7, 67.3, 71.9, 73.7, 79.3, 83.9, 89.1, 97.3, 101.9];
    for (let i = 0; i < LINES; i++) {
      const sec = (base[i] / 1000) * size * 1.35;
      this.len[i] = Math.min((1 << 15) - 64, sec * this.rate);
      const t = this.len[i] / this.rate;
      this.gm[i] = Math.pow(10, (-3 * t) / decay);
      this.gh[i] = Math.pow(10, (-3 * t) / Math.max(0.15, decay * 0.22));
      this.gl[i] = Math.pow(10, (-3 * t) / Math.max(0.2, decay * low));
    }
    this.kh = 1 - Math.exp((-TAU * Math.min(damp, this.rate * 0.4)) / this.rate);
    this.kl = 1 - Math.exp((-TAU * 170) / this.rate);
    this.preLen = Math.round((0.008 + 0.03 * size) * this.rate);
    this.norm = 0.62 / Math.sqrt(Math.max(0.3, decay));
  }
  clear(): void {
    for (const b of this.buf) b.fill(0);
    for (const b of this.ap) b.fill(0);
    this.pre.fill(0); this.preR.fill(0); this.glow.fill(0); this.hi.fill(0); this.lo.fill(0);
  }
  run(inL: Float32Array, inR: Float32Array, outL: Float32Array, outR: Float32Array, n: number, shimmer: number): void {
    // The shortest line is longer than a block, so each line can be run for a whole block at a time.
    const { buf, len, hi, lo, gm, gh, gl, ap, apLen, kh, kl, norm, rate, inA, inB, lines } = this;
    const m = (1 << 15) - 1;
    const pm = (1 << 14) - 1;
    const w0 = this.w;
    this.phase += (n / rate) * TAU;
    const ph = this.phase;
    const off = this.modA;
    for (let j = 0; j < LINES; j++) off[j] = len[j] + (j & 1 ? 0 : 7 * Math.sin(ph * (0.21 + 0.043 * j) + j));
    const prev = this.modB;
    const lagB = Math.round(this.preLen * 1.07);
    for (let i = 0; i < n; i++) {
      const w = w0 + i;
      this.pre[w & pm] = inL[i];
      this.preR[w & pm] = inR[i];
      inA[i] = this.pre[(w - this.preLen) & pm];
      inB[i] = this.preR[(w - lagB) & pm];
    }
    if (shimmer > 0.001) {
      // two overlapping read heads at double speed raise the tail by an octave
      const win = 8192;
      for (let i = 0; i < n; i++) {
        const w = w0 + i - n;
        this.gp = (this.gp + 1) % win;
        const q = (this.gp + win / 2) % win;
        const g1 = this.glow[(w - win + this.gp) & pm] * Math.sin((Math.PI * this.gp) / win);
        const g2 = this.glow[(w - win + q) & pm] * Math.sin((Math.PI * q) / win);
        inA[i] += (g1 + g2) * shimmer * 0.6;
        inB[i] += (g1 - g2) * shimmer * 0.6;
      }
    }
    for (let k = 0; k < 8; k++) {
      const A = ap[k];
      const d0 = apLen[k];
      const x = k < 4 ? inA : inB;
      for (let i = 0; i < n; i++) {
        const w = w0 + i;
        const d = A[(w - d0) & 2047];
        const v = x[i] - 0.62 * d;
        A[w & 2047] = v;
        x[i] = d + 0.62 * v;
      }
    }
    for (let j = 0; j < LINES; j++) {
      const B = buf[j];
      const S = lines[j];
      const step = (off[j] - prev[j]) / n;
      let d = prev[j];
      let h = hi[j];
      let l = lo[j];
      const a = gl[j];
      const b = gm[j];
      const c = gh[j];
      for (let i = 0; i < n; i++) {
        const di = d | 0;
        const fr = d - di;
        const r = w0 + i - di;
        const x = B[r & m] * (1 - fr) + B[(r - 1) & m] * fr;
        h += kh * (x - h);
        l += kl * (h - l);
        S[i] = a * l + b * (h - l) + c * (x - h);
        d += step;
      }
      hi[j] = h; lo[j] = l;
    }
    outL.fill(0, 0, n); outR.fill(0, 0, n);
    for (let j = 0; j < LINES; j++) {
      const S = lines[j];
      const main = j & 2 ? -norm : norm;
      const side = (j & 8 ? -0.35 : 0.35) * norm;
      const near = j & 1 ? outR : outL;
      const far = j & 1 ? outL : outR;
      const cross = (j & 3) === 1 || (j & 3) === 2;
      for (let i = 0; i < n; i++) near[i] += S[i] * main;
      if (cross) for (let i = 0; i < n; i++) far[i] += S[i] * side;
    }
    for (let i = 0; i < n; i++) this.glow[(w0 + i) & pm] = (outL[i] + outR[i]) * 0.5;
    for (let h = 1; h < LINES; h <<= 1) {
      for (let j = 0; j < LINES; j += h << 1) {
        for (let k = j; k < j + h; k++) {
          const X = lines[k];
          const Y = lines[k + h];
          for (let i = 0; i < n; i++) { const x = X[i]; const y = Y[i]; X[i] = x + y; Y[i] = x - y; }
        }
      }
    }
    for (let j = 0; j < LINES; j++) {
      const B = buf[j];
      const S = lines[j];
      const x = j & 1 ? inB : inA;
      const g = j & 2 ? -0.5 : 0.5;
      for (let i = 0; i < n; i++) B[(w0 + i) & m] = S[i] * 0.25 + x[i] * g + 1e-18;
    }
    this.w = (w0 + n) & 0x3fffffff;
    prev.set(off);
  }
  private readonly modA = new Float64Array(LINES).fill(1000);
  private readonly modB = new Float64Array(LINES).fill(1000);
}

export class SynthCore {
  readonly rate: number;
  frame = 0;
  private readonly slots: Slot[] = [];
  private readonly voices: Voice[] = [];
  private readonly tables = new Map<Instrument, SoundTable[]>();
  private queue: Note[] = [];
  private readonly rnd = mulberry(20261228);
  private readonly noise = new Float32Array(NOISE);
  private readonly lb = new Float32Array(BLOCK);
  private readonly rb = new Float32Array(BLOCK);
  private readonly dl = new Float32Array(BLOCK);
  private readonly dr = new Float32Array(BLOCK);
  private readonly sl = new Float32Array(BLOCK);
  private readonly sr = new Float32Array(BLOCK);
  private readonly el = new Float32Array(BLOCK);
  private readonly er = new Float32Array(BLOCK);
  private readonly wl = new Float32Array(BLOCK);
  private readonly wr = new Float32Array(BLOCK);
  private room: Room;
  private readonly eq = TONE.map(() => new Biquad());
  private readonly eqDb = TONE.map(() => new Glide(0));
  private readonly wide = REGIONS.map(() => new Biquad());
  private readonly wideDb = REGIONS.map(() => new Glide(0));
  private readonly diff = new Float32Array(BLOCK);
  private eqDirty = 2;
  private readonly g = {
    decay: new Glide(4), damp: new Glide(4000), low: new Glide(1), level: new Glide(0.5), shimmer: new Glide(0), roomWidth: new Glide(1), side: new Glide(1),
    echoBack: new Glide(0.3), wow: new Glide(0), drive: new Glide(0), hiss: new Glide(0), master: new Glide(0.8), gate: new Glide(0),
  };
  private readonly echoL: Float32Array;
  private readonly echoR: Float32Array;
  private echoLpL = 0;
  private echoLpR = 0;
  private other: Room;
  /** Size of the room that takes the sound, of the one ringing out, and of the one asked for. */
  private roomSize = 0;
  private otherSize = 1;
  private sizeWant = 1;
  /** 1 to 0 while the old room rings out. */
  private ringing = 0;
  private echoWant = 0.5;
  private echoAt = 20000;
  private echoTo = 20000;
  private echoFade = 1;
  private readonly ol = new Float32Array(BLOCK);
  private readonly or = new Float32Array(BLOCK);
  private readonly vl = new Float32Array(BLOCK);
  private readonly vr = new Float32Array(BLOCK);
  private readonly tapeL = new Float32Array(8192);
  private readonly tapeR = new Float32Array(8192);
  private wowPhase = 0;
  private wowLast = 200;
  private readonly laL = new Float32Array(256);
  private readonly laR = new Float32Array(256);
  private limit = 1;
  private hissL = 0;
  private hissR = 0;
  /** Loudness of each layer since the last read, for the display. */
  readonly meters = new Float32Array(SLOTS);

  constructor(rate: number) {
    this.rate = rate;
    for (let i = 0; i < SLOTS; i++) this.slots.push(new Slot());
    for (let i = 0; i < VOICES; i++) this.voices.push(new Voice());
    for (let i = 0; i < NOISE; i++) this.noise[i] = (this.rnd() + this.rnd() + this.rnd() - 1.5) * 0.7;
    this.room = new Room(rate);
    this.other = new Room(rate);
    this.echoL = new Float32Array(1 << 17);
    this.echoR = new Float32Array(1 << 17);
  }

  /** Times the safety reset had to act. Should stay 0. */
  resets = 0;

  get now(): number { return this.frame / this.rate; }

  setInstrument(inst: Instrument, tables: SoundTable[]): void {
    this.tables.set(inst, [...tables].sort((a, b) => a.midi - b.midi));
  }
  hasInstrument(inst: Instrument): boolean { return this.tables.has(inst); }

  private blocks(sec: number): number { return (sec * this.rate) / BLOCK; }

  /** Puts a layer in a strip, or glides the strip to new settings. */
  setLayer(index: number, layer: Layer, sec = 0.1): void {
    const s = this.slots[index];
    const b = s.used ? this.blocks(sec) : 1;
    s.used = true;
    s.layer = layer;
    s.inst = layer.inst;
    s.level.set(dbToGain(layer.level), b);
    s.cut.set(layer.cut, b);
    s.depth.set(layer.depth, b);
    s.grit.set(layer.grit, b);
    s.width.set(layer.width, b);
    s.room.set(layer.room, b);
    s.echo.set(layer.echo, b);
    s.drive.set(layer.drive, b);
    s.bow.set(layer.bow ?? 0, b);
    s.colour.set(layer.colour, b);
    s.at = (Math.max(layer.lo, 24) + Math.min(layer.hi, 100)) / 2;
    s.open = layer.open;
    s.waver = layer.waver;
  }
  /** Fades a strip without touching its own settings. */
  setTrim(index: number, gain: number, sec: number): void { this.slots[index].trim.set(gain, this.blocks(sec)); }
  clearLayer(index: number): void {
    this.slots[index].used = false;
    this.slots[index].trim.set(1, 1);
    for (const v of this.voices) if (v.slot === index) v.kind = K.Off;
  }

  setSpace(p: Space, sec = 0.3): void {
    const b = this.blocks(sec);
    this.g.decay.set(p.decay, b); this.sizeWant = p.size; this.g.damp.set(p.damp, b); this.g.low.set(p.low, b);
    this.g.level.set(dbToGain(p.level), b); this.g.shimmer.set(p.shimmer, b); this.g.roomWidth.set(p.width, b);
    this.echoWant = p.echoTime; this.g.echoBack.set(p.echoBack, b);
  }
  setTape(p: Tape, sec = 0.3): void {
    const b = this.blocks(sec);
    this.eqDb.forEach((g, i) => g.set(p.eq[i] ?? 0, b));
    this.wideDb.forEach((g, i) => g.set(p.sides?.[i] ?? 0, b));
    this.eqDirty = Math.ceil(b) + 2;
    this.g.side.set(p.side, b); this.g.wow.set(p.wow, b); this.g.drive.set(p.drive, b); this.g.hiss.set(p.hiss <= -89 ? 0 : dbToGain(p.hiss), b);
  }
  /** Loudness of each instrument since the last read. */
  readLevels(): Partial<Record<Instrument, number>> {
    const out: Partial<Record<Instrument, number>> = {};
    for (let i = 0; i < SLOTS; i++) {
      const s = this.slots[i];
      if (s.used && this.meters[i] > 1e-4) out[s.inst] = Math.max(out[s.inst] ?? 0, this.meters[i]);
      this.meters[i] = 0;
    }
    return out;
  }
  setMaster(gain: number, sec = 0.05): void { this.g.master.set(gain, this.blocks(sec)); }
  /** Opens or closes the output, for play and pause. */
  setGate(open: boolean, sec = 0.8): void { this.g.gate.set(open ? 1 : 0, this.blocks(sec)); }

  play(notes: Note[]): void {
    for (const n of notes) this.queue.push(n);
    this.queue.sort((a, b) => a.t - b.t);
  }
  /** Drops notes that have not started; with `slot`, only that strip's. */
  private readonly skinGain = new Float64Array(SKIN.length);
  private readonly skinFade = new Float64Array(SKIN.length);
  private readonly mixL = new Float64Array(BLOCK);
  private readonly mixR = new Float64Array(BLOCK);
  private phrases: Phrase[] = [];
  setPhrases(p: Phrase[]): void {
    this.phrases = [...this.phrases.filter((q) => q.t < p[0].t - 1e-3), ...p];
  }
  /** How far below its fullest the sound is right now, dB. */
  private ebb = 0;
  private share: number[] = [1, 1, 1, 1];
  private breathe(sec: number): void {
    const t = this.now;
    while (this.phrases.length > 1 && this.phrases[1].t <= t) this.phrases.shift();
    const q = this.phrases[0];
    let to = 0;
    if (q && t >= q.t && q.depth > 0.5) {
      const u = Math.min(1, (t - q.t) / q.len);
      const crest = q.rise + 0.22 * (1 - q.rise);
      const x = u < q.rise ? 1 - u / q.rise : u < crest ? 0 : (u - crest) / (1 - crest);
      to = q.depth * (0.5 - 0.5 * Math.cos(Math.PI * x));
      this.share = q.share;
    }
    this.ebb += (to - this.ebb) * (1 - Math.exp(-sec / 0.12));
  }
  private airOf(s: Slot): number {
    if (this.ebb < 0.05) return 1;
    const x = Math.max(0, Math.min(3, (s.at - 45) / 13));
    const i = Math.min(2, x | 0);
    const h = this.share;
    return dbToGain(-this.ebb * (h[i] + (h[i + 1] - h[i]) * (x - i)));
  }

  forget(slot = -1): void { this.queue = slot < 0 ? [] : this.queue.filter((n) => n.slot !== slot); }
  release(slot: number, sec: number): void {
    for (const v of this.voices) if (v.kind !== K.Off && (slot < 0 || v.slot === slot)) this.let(v, sec);
  }

  /** Lets the faintest voices go, quickly but without a click, when nearly all are in use. */
  private spare(): void {
    let used = 0;
    for (const v of this.voices) if (v.kind !== K.Off && !v.leaving) used++;
    while (used > VOICES - SPARE) {
      let least: Voice | null = null;
      let score = Infinity;
      for (const v of this.voices) {
        if (v.kind === K.Off || v.leaving) continue;
        const q = v.env * v.vel * this.slots[v.slot].level.v * (v.releasing ? 0.3 : 1) * (v.kind === K.Struck ? Math.exp(-v.age * 0.7) : 1);
        if (q < score) { score = q; least = v; }
      }
      if (!least) return;
      this.let(least, 0.08);
      least.leaving = true;
      used--;
    }
  }
  private let(v: Voice, sec: number): void {
    v.releasing = true;
    v.fall = Math.exp(-BLOCK / this.rate / Math.max(0.004, sec / 4.6));
  }

  /** Felt settling back on the strings. It has a pitch of its own, so any louder it is heard as a stray beep. */
  private damp(s: Slot, slot: number): void {
    const noises = (this.tables.get('piano') ?? []).filter((z) => z.midi === DAMPER);
    if (!noises.length) return;
    s.lifted = this.frame;
    const v = this.voices.find((c) => c.kind === K.Off);
    if (!v) return;
    const k = noises[(this.rnd() * noises.length) | 0] as StruckTable;
    this.start({ slot, midi: 60, vel: 0.02 * Math.min(1, 0.4 + s.lift), t: 0, dur: 0.5, attack: 0.004, release: 0.12 });
    if (v.kind !== K.Struck) return;
    v.data = k.left; v.dataR = k.right; v.pos = 1; v.tail = null;
    v.inc = (k.rate / this.rate) * (0.85 + 0.3 * this.rnd());
    v.midi = DAMPER;
  }

  private start(n: Note): void {
    const s = this.slots[n.slot];
    const layer = s.layer;
    if (!s.used || !layer) return;
    let v: Voice | null = null;
    let oldest: Voice = this.voices[0];
    let score = Infinity;
    for (const c of this.voices) {
      if (c.kind === K.Off) { v = c; break; }
      const q = c.env * c.vel * (c.releasing ? 0.2 : 1) + c.born / (this.frame + 1) * 0.3;
      if (q < score) { score = q; oldest = c; }
    }
    v ??= oldest;
    const inst = s.inst;
    // the reeds of one note are never quite in tune with those of the next
    const hz = 440 * Math.pow(2, (n.midi - 69 + (layer.pump ? (this.rnd() - 0.5) * 0.13 : 0)) / 12);
    v.slot = n.slot; v.midi = n.midi; v.vel = n.vel; v.born = this.frame; v.age = 0;
    v.env = 0; v.gain = 0; v.releasing = false; v.leaving = false;
    v.l1 = v.l2 = v.r1 = v.r2 = v.n1 = v.n2 = v.n3 = v.n4 = 0;
    v.lfo = this.rnd() * TAU;
    v.lfoRate = 0.86 + this.rnd() * 0.28;
    v.drift = this.rnd() * TAU;
    v.driftRate = 0.4 + this.rnd() * 0.9;
    v.hold = n.dur * this.rate;
    v.rise = BLOCK / this.rate / Math.max(0.0015, n.attack ?? layer.attack);
    v.fall = Math.exp(-BLOCK / this.rate / Math.max(0.004, (n.release ?? layer.release) / 4.6));
    v.f0 = hz;
    v.off = layer.slide ? layer.slide.from * (0.6 + 0.8 * this.rnd()) : 0;
    v.settle = layer.slide?.sec ?? 1;
    v.tail = null;
    const pan = (this.rnd() * 2 - 1) * 0.75;
    v.panL = pan;
    if (inst === 'sub') { v.kind = K.Sub; v.pos = 0; v.posR = this.rnd() * TAU * layer.width * layer.width; return; }
    if (inst === 'synth') { v.kind = K.Synth; v.data = wave(layer.tone); v.drift = this.rnd() * 100; for (let o = 0; o < OSC; o++) v.turns[o] = this.rnd() * CYCLE; v.inc = (hz * CYCLE) / this.rate; v.inc2 = Math.pow(2, (layer.beat ?? 0) / 2400) - 1; return; }
    if (inst === 'drum') { v.kind = K.Drum; v.pos = 0; v.posR = (this.rnd() * NOISE) | 0; v.panL = this.rnd(); return; }
    if (inst === 'air') { v.kind = K.Air; v.pos = (this.rnd() * NOISE) | 0; v.posR = (this.rnd() * NOISE) | 0; return; }
    const zones = this.tables.get(inst);
    if (!zones || zones.length === 0) { v.kind = K.Off; return; }
    let z = zones[0];
    let second = zones[0];
    for (const c of zones) {
      if (Math.abs(c.midi - n.midi) <= Math.abs(z.midi - n.midi)) { second = z; z = c; }
    }
    // Now and then a neighbouring recording is used, so repeats are never identical.
    if (!HELD.has(inst) && Math.abs(second.midi - n.midi) < 5 && this.rnd() < 0.3) z = second;
    v.inc = (hz / (440 * Math.pow(2, (z.midi - 69) / 12))) * (z.rate / this.rate);
    if (z.kind === 'held') {
      const h = z as HeldTable;
      v.kind = K.Held; v.data = h.data; v.mask = h.data.length - 1;
      v.pos = this.rnd() * h.data.length;
      // two moments of one performance laid over each other cancel now and then, which is heard as flutter; one ear a few milliseconds behind the other only sounds wide
      v.whole = !!h.played;
      v.posR = h.played ? (v.pos + (0.002 + (0.008 + 0.006 * this.rnd()) * layer.width) * h.rate) % h.data.length : this.rnd() * h.data.length;
    } else {
      const k = z as StruckTable;
      v.kind = K.Struck; v.data = k.left; v.dataR = k.right; v.pos = 1;
      v.tail = k.tail; v.tailGain = k.tailGain; v.tailFade = k.tailFade;
      v.tailPos = this.rnd() * 30000; v.tailR = this.rnd() * 30000;
      v.inc *= 1 + (this.rnd() - 0.5) * 0.0016;
    }
  }

  /** Adds one voice to the layer buffer for `n` samples. */
  private render(v: Voice, s: Slot, from: number, n: number): void {
    const { rate, lb, rb } = this;
    const sec = n / rate;
    v.age += sec;
    if (v.releasing) v.env *= Math.pow(v.fall, n / BLOCK);
    else {
      v.env = Math.min(1, v.env + (v.rise * n) / BLOCK);
      v.hold -= n;
      if (v.hold <= 0) { v.releasing = true; if (v.kind === K.Struck && s.inst === 'piano') s.lift = Math.max(s.lift, v.vel * Math.exp(-v.age * 0.35)); }
    }
    if (v.releasing && v.env < 1e-4) { v.kind = K.Off; return; }
    const shaped = v.releasing ? v.env : v.env * v.env * (3 - 2 * v.env);
    if (v.releasing && v.env > 0.999) v.env = 0.999;
    v.lfo += TAU * s.waver * v.lfoRate * sec;
    const depth = s.depth.v;
    const wob = 1 - depth * (0.5 + 0.5 * Math.sin(v.lfo + 0.6 * Math.sin(v.lfo * 0.37)));
    const loud = Math.pow(v.vel, 1.4);
    let rub = 1;
    if (s.grit.v > 0.005 && v.kind === K.Held) {
      // noise slowed to about 14 Hz, scaled to unit strength
      const kr = 1 - Math.exp(-TAU * 14 * sec);
      v.rough += kr * ((this.rnd() * 2 - 1) - v.rough);
      v.rough2 += kr * (v.rough - v.rough2);
      rub = Math.max(0, 1 + s.grit.v * v.rough2 * 3.4 / Math.sqrt(kr));
    }
    // softer is also darker
    const shade = v.kind === K.Held ? Math.exp(-0.026 * this.ebb) : 1;
    const target = shaped * wob * loud * rub;
    const g0 = v.gain;
    const dg = (target - g0) / n;
    v.gain = target;
    const bright = Math.pow(2, s.open * (v.vel * (v.kind === K.Struck ? 1 : 0.4 + 0.6 * shaped) * wob - 0.6));
    const fc = Math.min(rate * 0.42, s.cut.v * bright * shade);
    const k = 1 - Math.exp((-TAU * fc) / rate);
    const width = s.width.v;
    const bend = v.off ? Math.pow(2, (v.off * Math.exp((-3 * v.age) / v.settle)) / 12) : 1;
    let { l1, l2, r1, r2 } = v;
    if (v.kind === K.Held) {
      v.drift += TAU * v.driftRate * sec;
      const inc = v.inc * (1 + 0.0011 * Math.sin(v.drift)) * bend;
      const d = v.data;
      const m = v.mask;
      const size = m + 1;
      let p = v.pos;
      let q = v.posR;
      const wa = v.whole ? 0 : Math.sqrt(1 - width);
      const wb = v.whole ? 1 : Math.sqrt(width);
      const bal = v.panL * width * 0.5;
      const gl = 1 - bal;
      const gr = 1 + bal;
      let g = g0;
      for (let i = from; i < from + n; i++) {
        const pi = p | 0;
        const qi = q | 0;
        const a = d[pi] + (d[(pi + 1) & m] - d[pi]) * (p - pi);
        const b = d[qi] + (d[(qi + 1) & m] - d[qi]) * (q - qi);
        p += inc; if (p >= size) p -= size;
        q += inc; if (q >= size) q -= size;
        const y = a * wa + b * wb;
        l1 += k * (a - l1); l2 += k * (l1 - l2);
        r1 += k * (y - r1); r2 += k * (r1 - r2);
        g += dg;
        lb[i] += l2 * g * gl; rb[i] += r2 * g * gr;
      }
      v.pos = p; v.posR = q;
    } else if (v.kind === K.Struck) {
      const L = v.data;
      const R = v.dataR;
      const inc = v.inc;
      const last = L.length - 3;
      const fade = 0.28 * rate * inc;
      const t = v.tail;
      const tm = t ? t.length - 1 : 0;
      let p = v.pos;
      let g = g0;
      const bal = v.panL * width * 0.8;
      const gl = Math.min(1, 1 - bal);
      const gr = Math.min(1, 1 + bal);
      const mono = (1 - width) * 0.5;
      const stay = 1 - mono;
      // the string or bar loses its top as it rings
      const kk = 1 - Math.exp((-TAU * Math.max(180, fc * (0.45 + 0.55 * Math.exp(-v.age * 1.1)))) / rate);
      let tg = v.tailGain * Math.exp(-v.tailFade * Math.max(0, (p - last) / inc / rate));
      const tk = Math.exp(-v.tailFade / rate);
      let tp = v.tailPos;
      let tq = v.tailR;
      for (let i = from; i < from + n; i++) {
        let a = 0;
        let b = 0;
        let mix = 0;
        if (p < last) {
          const pi = p | 0;
          const f = p - pi;
          const a0 = L[pi - 1], a1 = L[pi], a2 = L[pi + 1], a3 = L[pi + 2];
          a = a1 + 0.5 * f * (a2 - a0 + f * (2 * a0 - 5 * a1 + 4 * a2 - a3 + f * (3 * (a1 - a2) + a3 - a0)));
          const b0 = R[pi - 1], b1 = R[pi], b2 = R[pi + 1], b3 = R[pi + 2];
          b = b1 + 0.5 * f * (b2 - b0 + f * (2 * b0 - 5 * b1 + 4 * b2 - b3 + f * (3 * (b1 - b2) + b3 - b0)));
          const rest = last - p;
          if (rest < fade) { mix = 1 - rest / fade; a *= 1 - mix; b *= 1 - mix; }
        } else mix = 1;
        if (mix > 0 && t) {
          const x = tp | 0;
          const y = tq | 0;
          a += t[x & tm] * mix * tg; b += t[y & tm] * mix * tg;
          tp += inc; tq += inc; tg *= tk;
        }
        p += inc;
        const x = a * stay + b * mono;
        const y = b * stay + a * mono;
        l1 += kk * (x - l1); l2 += kk * (l1 - l2);
        r1 += kk * (y - r1); r2 += kk * (r1 - r2);
        g += dg;
        lb[i] += l2 * g * gl; rb[i] += r2 * g * gr;
      }
      v.pos = p; v.tailPos = tp % 32768; v.tailR = tq % 32768;
      if (p >= last && (!t || tg < 2e-4)) v.kind = K.Off;
    } else if (v.kind === K.Synth) {
      // several oscillators a little apart, each wandering by itself, spread from side to side
      const d = v.data;
      const kf = 1 / OSC;
      const kq = 1 - Math.exp(-TAU * 25 * sec);
      const shiver = (0.03 * s.colour.v) / Math.sqrt(kq);
      v.drift += sec;
      const ga = g0;
      for (let o = 0; o < OSC; o++) {
        const at = (o + 0.5) * kf * 2 - 1; // -1..1 in pitch
        const lean = OSC_SIDE[o] * width;
        const kl = Math.sqrt(0.5 - 0.5 * lean) * OSC_GAIN;
        const kr = Math.sqrt(0.5 + 0.5 * lean) * OSC_GAIN;
        // a trace of unevenness from moment to moment, as every real machine has
        v.shake[o] += kq * ((this.rnd() * 2 - 1) * shiver - v.shake[o]);
        const inc = v.inc * bend * (1 + v.shake[o] + v.inc2 * (at + 0.45 * Math.sin(v.drift * (0.31 + 0.17 * o) + o * 1.9 + v.midi)));
        let p = v.turns[o];
        for (let i = 0; i < n; i++) {
          const pi = p | 0;
          const a = d[pi] + (d[pi + 1] - d[pi]) * (p - pi);
          p += inc; if (p >= CYCLE) p -= CYCLE;
          this.mixL[i] += a * kl; this.mixR[i] += a * kr;
        }
        v.turns[o] = p;
      }
      for (let i = 0; i < n; i++) {
        l1 += k * (this.mixL[i] - l1); r1 += k * (this.mixR[i] - r1);
        const g = ga + dg * (i + 1);
        lb[from + i] += l1 * g; rb[from + i] += r1 * g;
        this.mixL[i] = 0; this.mixR[i] = 0;
      }
    } else if (v.kind === K.Sub) {
      const w = (TAU * v.f0) / rate;
      const h2 = s.colour.v * 1.3;
      const h3 = s.colour.v * 0.22;
      const nrm = 0.2 / Math.sqrt(1 + h2 * h2 * 0.8);
      let p = v.pos;
      let q = v.posR;
      const wr = w * (1 + 0.006 * width * width);
      const two = width > 0.02;
      let g = g0;
      for (let i = from; i < from + n; i++) {
        const y = (Math.sin(p) + h2 * Math.sin(2 * p + 0.7) + h3 * Math.sin(3 * p)) * nrm;
        p += w;
        g += dg;
        l1 += k * (y - l1);
        lb[i] += l1 * g;
        if (two) {
          r1 += k * ((Math.sin(q) + h2 * Math.sin(2 * q + 0.7) + h3 * Math.sin(3 * q)) * nrm - r1);
          q += wr;
          rb[i] += r1 * g;
        } else rb[i] += l1 * g;
      }
      v.pos = p % (TAU * 1000);
      v.posR = q % (TAU * 1000);
    } else if (v.kind === K.Drum && s.layer?.tone) {
      // a skin under the hand: the uneven overtones of a drumhead, the high ones gone first, and a slap that is over at once
      const tone = s.layer.tone;
      const tau = Math.max(0.03, s.layer.release / 4.6);
      const where = 0.6 + 0.8 * v.panL; // no two strokes land on the same spot
      const kn = 1 - Math.exp((-TAU * Math.min(fc, 6000)) / rate);
      const m = Math.min(tone.length, SKIN.length);
      for (let o = 0; o < m; o++) {
        this.skinGain[o] = 0.34 * Math.pow(10, tone[o] / 20) * (o % 2 ? where : 1) * Math.pow(0.4 + 0.6 * v.vel, o * 0.6) * Math.exp((-v.age * SKIN[o]) / tau);
        this.skinFade[o] = Math.exp(-SKIN[o] / (rate * tau));
      }
      const slap = Math.exp(-1 / (rate * 0.009));
      let na = Math.exp(-v.age / 0.009);
      let p = v.pos;
      let q = v.posR;
      for (let i = from; i < from + n; i++) {
        p += (TAU * v.f0 * (1 + 0.12 * na)) / rate;
        l1 += kn * (this.noise[q & (NOISE - 1)] - l1);
        r1 += kn * (this.noise[(q + 9001) & (NOISE - 1)] - r1);
        q++;
        let body = 0;
        for (let o = 0; o < m; o++) { body += Math.sin(p * SKIN[o]) * this.skinGain[o]; this.skinGain[o] *= this.skinFade[o]; }
        const nz = s.colour.v * na;
        lb[i] += (body + l1 * nz) * loud; rb[i] += (body + r1 * nz) * loud;
        na *= slap;
      }
      v.pos = p; v.posR = q;
      if (v.age > tau * 9) v.kind = K.Off;
    } else if (v.kind === K.Drum) {
      const dec = Math.exp(-1 / (rate * Math.max(0.05, (s.layer?.release ?? 1) / 4.6)));
      const nd = Math.exp(-1 / (rate * 0.12));
      const kn = 1 - Math.exp((-TAU * Math.min(fc, 6000)) / rate);
      let a = Math.exp(-v.age / Math.max(0.05, (s.layer?.release ?? 1) / 4.6));
      let na = Math.exp(-v.age / 0.12);
      let p = v.pos;
      const c = s.colour.v;
      let q = v.posR;
      for (let i = from; i < from + n; i++) {
        const bend = 1 + 1.5 * na * na;
        p += (TAU * v.f0 * bend) / rate;
        const x = this.noise[q & (NOISE - 1)];
        const y = this.noise[(q + 9001) & (NOISE - 1)];
        q++;
        l1 += kn * (x - l1); r1 += kn * (y - r1);
        l2 += kn * (l1 - l2); r2 += kn * (r1 - r2);
        const body = Math.sin(p) * 0.34 * a;
        const nz = c * (na * 0.6 + a * 0.35);
        lb[i] += (body + l2 * nz) * loud; rb[i] += (body + r2 * nz) * loud;
        a *= dec; na *= nd;
      }
      v.pos = p % (TAU * 1000); v.posR = q;
      if (a < 1e-4) v.kind = K.Off;
    } else {
      // band of noise that can fall or rise through the register while it sounds
      const life = Math.min(1, v.age / Math.max(0.2, v.age + v.hold / rate));
      const glide = Math.pow(2, (0.5 - life) * 4 * (s.colour.v - 0.5) * 2);
      const hz = Math.min(rate * 0.14, v.f0 * glide);
      const f = 2 * Math.sin((Math.PI * hz) / rate);
      const damp = 0.75;
      let { n1, n2, n3, n4 } = v;
      let p = v.pos;
      let q = v.posR;
      let g = g0;
      for (let i = from; i < from + n; i++) {
        const x = this.noise[p++ & (NOISE - 1)];
        const y = this.noise[q++ & (NOISE - 1)] * width + x * (1 - width);
        n2 += f * n1; n1 += f * (x - n2 - damp * n1);
        n4 += f * n3; n3 += f * (y - n4 - damp * n3);
        l1 += k * (n1 - l1); r1 += k * (n3 - r1);
        g += dg;
        lb[i] += l1 * g; rb[i] += r1 * g;
      }
      v.pos = p; v.posR = q; v.n1 = n1; v.n2 = n2; v.n3 = n3; v.n4 = n4;
    }
    v.l1 = l1; v.l2 = l2; v.r1 = r1; v.r2 = r2;
  }

  /** Fills one block. */
  process(outL: Float32Array, outR: Float32Array): void {
    const n = BLOCK;
    const { rate, lb, rb, dl, dr, sl, sr, el, er, wl, wr, g } = this;
    dl.fill(0); dr.fill(0); sl.fill(0); sr.fill(0); el.fill(0); er.fill(0);
    this.spare();
    const end = (this.frame + n) / rate;
    while (this.queue.length && this.queue[0].t < end) this.start(this.queue.shift() as Note);

    this.breathe(n / rate);
    for (let i = 0; i < SLOTS; i++) {
      const s = this.slots[i];
      if (!s.used) continue;
      const gain0 = s.level.v * s.trim.v * s.air;
      s.air = this.airOf(s);
      const gain1 = s.level.step() * s.trim.step() * s.air;
      s.cut.step(); s.depth.step(); s.grit.step(); s.width.step(); s.colour.step();
      const room = s.room.step();
      const echo = s.echo.step();
      const drive = s.drive.step();
      let any = false;
      for (const v of this.voices) {
        if (v.kind === K.Off || v.slot !== i) continue;
        if (!any) { lb.fill(0); rb.fill(0); any = true; }
        this.render(v, s, 0, n);
      }
      if (!any) continue;
      if (s.lift > 0.05 && this.frame - s.lifted > 0.2 * rate) this.damp(s, i);
      s.lift = 0;
      const bow = s.bow.step();
      if (bow > 0.002) {
        const at = (this.rnd() * NOISE) | 0;
        const kh = 1 - Math.exp((-TAU * 420) / rate);
        const kl = 1 - Math.exp((-TAU * 45) / rate);
        const g = bow * 9;
        for (let j = 0; j < n; j++) {
          s.bowA += kh * (this.noise[(at + j) & (NOISE - 1)] - s.bowA);
          s.bowB += kl * (s.bowA - s.bowB);
          s.bowC += kh * (this.noise[(at + j + 20011) & (NOISE - 1)] - s.bowC);
          s.bowD += kl * (s.bowC - s.bowD);
          lb[j] *= 1 + (s.bowA - s.bowB) * g;
          rb[j] *= 1 + (s.bowC - s.bowD) * g;
        }
      }
      const pump = s.layer?.pump;
      if (pump) {
        // in and out: the tone dips where the stroke turns, and the air is loudest between
        const flow = (x: number) => Math.pow(Math.abs(Math.sin(TAU * x)), 0.6);
        const f0 = flow(s.stroke);
        s.stroke += n / rate / s.pace;
        if (s.stroke >= 1) { s.stroke -= 1; s.pace = Math.max(0.3, pump.every * (0.96 + 0.08 * this.rnd())); }
        const f1 = flow(s.stroke);
        let sum = 0;
        for (let j = 0; j < n; j++) sum += lb[j] * lb[j] + rb[j] * rb[j];
        s.hush += (Math.sqrt(sum / (2 * n)) - s.hush) * (1 - Math.exp(-n / rate / 0.4));
        const hiss = s.hush * dbToGain(pump.air) * 5;
        const at = (this.rnd() * NOISE) | 0;
        const kh = 1 - Math.exp((-TAU * 2600) / rate);
        const kl = 1 - Math.exp((-TAU * 600) / rate);
        for (let j = 0; j < n; j++) {
          const f = f0 + ((f1 - f0) * j) / n;
          const w = this.noise[(at + j) & (NOISE - 1)];
          s.airL += kh * (w - s.airL);
          s.airR += kl * (s.airL - s.airR);
          const y = (s.airL - s.airR) * hiss * f;
          const q = 1 - pump.give * (1 - f);
          lb[j] = lb[j] * q + y; rb[j] = rb[j] * q + y * 0.8;
        }
      }
      const dry = Math.max(0, Math.min(1, 2 - room));
      const d = 1 + drive * 9;
      const und = 1 / (1 + drive * 4);
      let e = 0;
      for (let j = 0; j < n; j++) {
        const q = gain0 + ((gain1 - gain0) * j) / n;
        let a = lb[j];
        let b = rb[j];
        if (drive > 0.01) {
          a = Math.tanh(a * d * 1.6) * und * 0.7; b = Math.tanh(b * d * 1.6) * und * 0.7;
        }
        a *= q; b *= q;
        e += a * a + b * b;
        dl[j] += a * dry; dr[j] += b * dry;
        sl[j] += a * room; sr[j] += b * room;
        el[j] += a * echo; er[j] += b * echo;
      }
      this.meters[i] = Math.max(this.meters[i], Math.sqrt(e / (2 * n)));
    }

    // Echo: two crossed delays that lose their top each time round.
    // A new echo time is faded to, never slid to: a delay that moves while it sounds tears the sound.
    const most = (1 << 17) - 200;
    if (this.echoFade >= 1 && Math.abs(this.echoWant * rate - this.echoAt) > 40) { this.echoTo = Math.min(most, this.echoWant * rate) | 0; this.echoFade = 0; }
    const eT = this.echoAt;
    const eN = this.echoTo;
    const fading = this.echoFade < 1;
    const fs = 1 / (0.3 * rate);
    const eB = g.echoBack.step();
    const em = (1 << 17) - 1;
    const ek = 1 - Math.exp((-TAU * 2300) / rate);
    for (let j = 0; j < n; j++) {
      const w = this.frame + j;
      let a = this.echoL[(w - eT) & em];
      let b = this.echoR[(w - eT) & em];
      if (fading) {
        const q = Math.min(1, this.echoFade + j * fs);
        a += (this.echoL[(w - eN) & em] - a) * q;
        b += (this.echoR[(w - eN) & em] - b) * q;
      }
      this.echoLpL += ek * (b - this.echoLpL);
      this.echoLpR += ek * (a - this.echoLpR);
      this.echoL[w & em] = el[j] + this.echoLpL * eB + 1e-18;
      this.echoR[w & em] = er[j] * 0.4 + this.echoLpR * eB + 1e-18;
      dl[j] += a * 0.8; dr[j] += b * 0.8;
      sl[j] += a * 0.4; sr[j] += b * 0.4;
    }

    if (fading) { this.echoFade += n * fs; if (this.echoFade >= 1) { this.echoFade = 1; this.echoAt = eN; } }

    // A room of another size opens beside the old one, which rings out. Stretching a room while it
    // rings would bend the pitch of everything still in it.
    const decay = g.decay.step();
    const damp = g.damp.step();
    const low = g.low.step();
    const shimmer = g.shimmer.step();
    if (!this.roomSize) this.roomSize = this.sizeWant;
    if (this.ringing <= 0 && Math.abs(Math.log(this.sizeWant / this.roomSize)) > 0.05) {
      const old = this.room;
      this.room = this.other;
      this.other = old;
      this.room.clear();
      this.otherSize = this.roomSize;
      this.roomSize = this.sizeWant;
      this.ringing = 1;
    }
    this.room.set(decay, this.roomSize, damp, low);
    if (this.ringing > 0) {
      // the sound moves over in a fifth of a second, the old tail is gone after three
      const { ol, or, vl, vr } = this;
      const step = n / rate / 3;
      const z0 = this.ringing;
      const z1 = Math.max(0, z0 - step);
      for (let j = 0; j < n; j++) {
        const z = z0 + ((z1 - z0) * j) / n;
        const q = Math.min(1, (1 - z) * 15);
        ol[j] = sl[j] * (1 - q); or[j] = sr[j] * (1 - q);
        sl[j] *= q; sr[j] *= q;
      }
      this.room.run(sl, sr, wl, wr, n, shimmer);
      this.other.set(Math.min(decay, 3), this.otherSize, damp, low);
      this.other.run(ol, or, vl, vr, n, 0);
      for (let j = 0; j < n; j++) {
        const z = z0 + ((z1 - z0) * j) / n;
        const e = z * z * (3 - 2 * z);
        wl[j] += vl[j] * e; wr[j] += vr[j] * e;
      }
      this.ringing = z1;
    } else this.room.run(sl, sr, wl, wr, n, shimmer);
    const wet = g.level.step();
    const near = (1 + g.roomWidth.step()) * 0.5 * wet;
    const far = wet - near;
    for (let j = 0; j < n; j++) { dl[j] += wl[j] * near + wr[j] * far; dr[j] += wr[j] * near + wl[j] * far; }

    // A filter that ran away would silence everything for good, so start clean instead.
    if (!(Math.abs(dl[n - 1]) + Math.abs(dr[n - 1]) < 1e4)) {
      for (const v of this.voices) v.kind = K.Off;
      this.room.clear();
      this.other.clear();
      this.echoL.fill(0); this.echoR.fill(0); this.tapeL.fill(0); this.tapeR.fill(0);
      this.echoLpL = this.echoLpR = 0;
      dl.fill(0); dr.fill(0);
      this.resets++;
    }

    // Tape: hiss, drift, tone, saturation.
    const hiss = g.hiss.step();
    const wow = g.wow.step();
    this.wowPhase += (TAU * n) / rate;
    const ph = this.wowPhase;
    const off = 200 + wow * rate * 0.0016 * (Math.sin(ph * 0.43) + 0.5 * Math.sin(ph * 0.171 + 2) + 0.05 * Math.sin(ph * 5.3)) + wow * rate * 0.0028;
    const off0 = this.wowLast;
    this.wowLast = off;
    for (let j = 0; j < n; j++) {
      const w = this.frame + j;
      if (hiss > 0) {
        this.hissL += 0.25 * (this.noise[(w * 7 + 11) & (NOISE - 1)] - this.hissL);
        this.hissR += 0.25 * (this.noise[(w * 5 + 30011) & (NOISE - 1)] - this.hissR);
        dl[j] += this.hissL * hiss; dr[j] += this.hissR * hiss;
      }
      this.tapeL[w & 8191] = dl[j]; this.tapeR[w & 8191] = dr[j];
      const d = off0 + ((off - off0) * j) / n;
      const di = d | 0;
      const f = d - di;
      dl[j] = this.tapeL[(w - di) & 8191] * (1 - f) + this.tapeL[(w - di - 1) & 8191] * f;
      dr[j] = this.tapeR[(w - di) & 8191] * (1 - f) + this.tapeR[(w - di - 1) & 8191] * f;
    }
    if (this.eqDirty > 0) {
      this.eqDirty--;
      for (let i = 0; i < TONE.length; i++) this.eq[i].shape(TONE[i][0], TONE[i][1], this.eqDb[i].step(), rate);
      for (let i = 0; i < REGIONS.length; i++) this.wide[i].shape(REGIONS[i][0], REGIONS[i][1], this.wideDb[i].step(), rate);
    }
    for (const q of this.eq) q.run(dl, dr, n);
    const side = g.side.step() * 0.5;
    const { diff } = this;
    for (let j = 0; j < n; j++) { const a = dl[j]; const b = dr[j]; diff[j] = (a - b) * side; dl[j] = (a + b) * 0.5; }
    for (const q of this.wide) q.one(diff, n);
    for (let j = 0; j < n; j++) { const m = dl[j]; dl[j] = m + diff[j]; dr[j] = m - diff[j]; }

    const dv = g.drive.step();
    const pre = 1 + dv * 5;
    const post = 1 / (1 + dv * 2.2);
    const m0 = g.master.v * g.gate.v;
    const m1 = g.master.step() * g.gate.step();
    const look = 96;
    const rel = 1 - Math.exp(-1 / (rate * 0.22));
    for (let j = 0; j < n; j++) {
      let a = dl[j];
      let b = dr[j];
      if (dv > 0.01) { a = Math.tanh(a * pre) * post; b = Math.tanh(b * pre) * post; }
      const w = (this.frame + j) & 255;
      this.laL[w] = a; this.laR[w] = b;
      const pk = Math.max(Math.abs(a), Math.abs(b));
      const want = pk > 0.86 ? 0.86 / pk : 1;
      this.limit = want < this.limit ? this.limit + (want - this.limit) * 0.06 : this.limit + (want - this.limit) * rel;
      const q = (this.frame + j - look) & 255;
      const m = this.limit * (m0 + ((m1 - m0) * j) / n);
      outL[j] = Math.max(-0.98, Math.min(0.98, this.laL[q] * m));
      outR[j] = Math.max(-0.98, Math.min(0.98, this.laR[q] * m));
    }
    this.frame += n;
  }
}
