/**
 * Mechanical Key-Bed & Upright Wood Foley Generator (Joep Beving / close-miked upright intimacy).
 *
 * Blends:
 *  - Procedural felt hammer wood thud, key-off damper release brush, and wooden pedal creak
 *    (works instantaneously in both Pure Synth and Hybrid modes)
 *  - Real CC0-1.0 Knight Upright Piano Pedal On/Off & Damper Release recordings when loaded in Hybrid mode
 *
 * Framework-free and unit-testable in Node via Vitest.
 */
import type { SampleBank } from './samples';

export interface FoleyEnvelopeParams {
  /** Panning position (-0.65..0.65) following piano keyboard register. */
  pan: number;
  /** Resonant body frequency (Hz) scaled softly by MIDI key register. */
  bodyHz: number;
  /** Gain scaled by velocity and user's `foley` amount. */
  gain: number;
}

/** Pure helper calculating physically grounded key-bed resonance & stereo position for a MIDI note. */
export function computeKeyFoleyParams(midi: number, velocity: number, foleyAmount: number): FoleyEnvelopeParams {
  const vel = Math.max(0.1, Math.min(1, velocity));
  const amt = Math.max(0, Math.min(1, foleyAmount));
  const pan = Math.max(-0.65, Math.min(0.65, (midi - 60) / 28));
  // Lower keys carry deeper soundboard thump (~115Hz); higher keys click higher (~310Hz)
  const normKey = Math.max(0, Math.min(1, (midi - 33) / 48));
  const bodyHz = 115 + normKey * 195;
  const gain = amt * (0.16 + vel * 0.24);
  return { pan, bodyHz, gain };
}

/**
 * Generates tiny procedural impulse buffers once per AudioContext for realistic mechanical upright foley.
 */
export class MechanicalFoley {
  private keyBedBuf: AudioBuffer | null = null;
  private damperOffBuf: AudioBuffer | null = null;
  private pedalCreakBuf: AudioBuffer | null = null;

  init(ctx: AudioContext): void {
    this.keyBedBuf = this.buildKeyBedBuffer(ctx);
    this.damperOffBuf = this.buildDamperOffBuffer(ctx);
    this.pedalCreakBuf = this.buildPedalCreakBuffer(ctx);
  }

  private buildKeyBedBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.085);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const white = Math.random() * 2 - 1;
      // Soft damped felt + wooden key-bed knock
      lp = lp * 0.84 + white * 0.16;
      const env = Math.sin(Math.min(1, t * 11) * (Math.PI / 2)) * Math.pow(1 - t, 3.1);
      const woodRes = Math.sin(2 * Math.PI * 138 * (i / ctx.sampleRate)) * Math.pow(1 - t, 4.5) * 0.35;
      out[i] = (lp * 1.4 + woodRes) * env;
    }
    return buf;
  }

  private buildDamperOffBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.78 + white * 0.22;
      // Two-stage damper return: subtle felt brush + soft return thump
      const brush = Math.sin(Math.min(1, t * 5) * Math.PI) * Math.pow(1 - t, 1.8) * 0.65;
      const thump = t > 0.22 ? Math.pow(1 - (t - 0.22) / 0.78, 3.6) * Math.sin(2 * Math.PI * 165 * (i / ctx.sampleRate)) * 0.4 : 0;
      out[i] = lp * brush + thump;
    }
    return buf;
  }

  private buildPedalCreakBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.26);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const sec = i / ctx.sampleRate;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.91 + white * 0.09;
      // Gentle wooden pivot resonance + room breath
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t * 0.45, 1.5);
      const creak = Math.sin(2 * Math.PI * (92 + t * 24) * sec) * 0.24;
      out[i] = (lp * 1.15 + creak) * env;
    }
    return buf;
  }

  /** Soft key-down mechanical felt & wood thud on note onset. */
  triggerKeyDown(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    velocity: number,
    foleyAmount: number,
    feltOpenness: number
  ): void {
    if (foleyAmount <= 0.02 || !this.keyBedBuf) return;
    const now = ctx.currentTime;
    const spec = computeKeyFoleyParams(midi, velocity, foleyAmount);

    const src = ctx.createBufferSource();
    src.buffer = this.keyBedBuf;
    src.playbackRate.value = 0.88 + Math.random() * 0.24;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = spec.bodyHz + feltOpenness * 140;
    bp.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.value = spec.gain * 0.42;

    const pan = ctx.createStereoPanner();
    pan.pan.value = spec.pan;

    src.connect(bp).connect(gain).connect(pan).connect(dest);
    src.start(now);
    window.setTimeout(() => {
      bp.disconnect();
      gain.disconnect();
      pan.disconnect();
    }, 180);
  }

  /** Tactile damper-return thud & room breath on key release. */
  triggerKeyRelease(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    foleyAmount: number,
    sampleBank: SampleBank | null,
    useSamples: boolean
  ): void {
    if (foleyAmount <= 0.03) return;
    const now = ctx.currentTime;
    const spec = computeKeyFoleyParams(midi, 0.55, foleyAmount);
    const pan = ctx.createStereoPanner();
    pan.pan.value = spec.pan;

    const sampleBuf = useSamples && sampleBank ? sampleBank.pickFoley('release') : null;
    if (sampleBuf) {
      const src = ctx.createBufferSource();
      src.buffer = sampleBuf;
      src.playbackRate.value = 0.92 + Math.random() * 0.16;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1450;
      const g = ctx.createGain();
      g.gain.value = spec.gain * 0.45;
      src.connect(lp).connect(g).connect(pan).connect(dest);
      src.start(now);
      window.setTimeout(() => {
        lp.disconnect();
        g.disconnect();
        pan.disconnect();
      }, 700);
      return;
    }

    if (!this.damperOffBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.damperOffBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 680 + spec.bodyHz;
    const g = ctx.createGain();
    g.gain.value = spec.gain * 0.36;
    src.connect(lp).connect(g).connect(pan).connect(dest);
    src.start(now);
    window.setTimeout(() => {
      lp.disconnect();
      g.disconnect();
      pan.disconnect();
    }, 260);
  }

  /** Subtle upright sustain pedal depression/lift creak & felt damper bed shift on chord changes. */
  triggerPedal(
    ctx: AudioContext,
    dest: AudioNode,
    pressed: boolean,
    foleyAmount: number,
    sampleBank: SampleBank | null,
    useSamples: boolean
  ): void {
    if (foleyAmount <= 0.06) return;
    const now = ctx.currentTime;
    const sampleBuf = useSamples && sampleBank ? sampleBank.pickFoley(pressed ? 'pedalOn' : 'pedalOff') : null;

    if (sampleBuf) {
      const src = ctx.createBufferSource();
      src.buffer = sampleBuf;
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = pressed ? 1150 : 950;
      const g = ctx.createGain();
      g.gain.value = foleyAmount * (pressed ? 0.2 : 0.16);
      src.connect(lp).connect(g).connect(dest);
      src.start(now);
      window.setTimeout(() => {
        lp.disconnect();
        g.disconnect();
      }, 750);
      return;
    }

    if (!this.pedalCreakBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.pedalCreakBuf;
    src.playbackRate.value = pressed ? 0.92 + Math.random() * 0.12 : 1.04 + Math.random() * 0.12;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    const g = ctx.createGain();
    g.gain.value = foleyAmount * 0.18;
    src.connect(lp).connect(g).connect(dest);
    src.start(now);
    window.setTimeout(() => {
      lp.disconnect();
      g.disconnect();
    }, 380);
  }
}
