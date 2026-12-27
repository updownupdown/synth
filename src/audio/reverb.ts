import type { ReverbSpace } from './types';

interface SpaceSpec {
  seconds: number;
  decay: number;
  lowDampHz: number;
  highDampHz: number;
  preDelaySec: number;
  earlyCount: number;
  density: number;
}

export const SPACE_SPECS: Record<ReverbSpace, SpaceSpec> = {
  room: {
    seconds: 1.8,
    decay: 3.1,
    lowDampHz: 55,
    highDampHz: 4600,
    preDelaySec: 0.012,
    earlyCount: 14,
    density: 0.85,
  },
  hall: {
    seconds: 4.4,
    decay: 2.5,
    lowDampHz: 48,
    highDampHz: 3400,
    preDelaySec: 0.028,
    earlyCount: 18,
    density: 0.92,
  },
  cathedral: {
    seconds: 8.8,
    decay: 2.15,
    lowDampHz: 42,
    highDampHz: 2300,
    preDelaySec: 0.048,
    earlyCount: 24,
    density: 0.96,
  },
  infinite: {
    seconds: 13.5,
    decay: 1.75,
    lowDampHz: 38,
    highDampHz: 1850,
    preDelaySec: 0.065,
    earlyCount: 26,
    density: 1.0,
  },
};

/**
 * Generates a warm, dark, zero-metallic stereo convolution impulse response.
 * Key acoustic trick: highs decay significantly faster than lows via a running
 * one-pole low-pass filter whose cutoff drops over time — mimicking real stone vaults
 * and heavy wooden concert halls rather than harsh white-noise tails!
 */
export function generateImpulseResponse(
  ctx: BaseAudioContext,
  space: ReverbSpace
): AudioBuffer {
  const spec = SPACE_SPECS[space];
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * spec.seconds));
  const buffer = ctx.createBuffer(2, length, sr);

  // Deterministic pseudo-random generator for clean, repeatable acoustic spaces
  let seed = space === 'room' ? 11 : space === 'hall' ? 23 : space === 'cathedral' ? 37 : 53;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    const preSamples = Math.floor(spec.preDelaySec * sr);

    // 1. Subtle early reflections cluster for authentic room dimension
    for (let e = 0; e < spec.earlyCount; e++) {
      const pos =
        preSamples + Math.floor((0.004 + rand() * 0.095) * sr * (ch === 0 ? 1 : 1.06));
      if (pos >= length) continue;
      const amp = (0.34 - (e / spec.earlyCount) * 0.22) * (rand() < 0.5 ? -1 : 1);
      out[pos] += amp;
    }

    // 2. Smooth exponentially decaying stereo diffuse tail with time-varying damping
    let lpState = 0;
    let lpState2 = 0;
    let hpPrevIn = 0;
    let hpPrevOut = 0;
    const hpCoeff = Math.exp((-2 * Math.PI * spec.lowDampHz) / sr);

    for (let i = preSamples; i < length; i++) {
      const t = (i - preSamples) / Math.max(1, length - preSamples);
      // Soft fade-in bloom so huge tails never slap abruptly
      const bloom = Math.min(1, (i - preSamples) / (0.045 * sr));
      const env = bloom * Math.pow(1 - t, spec.decay) * (0.88 + 0.12 * Math.sin(t * 28 + ch * 1.4));

      // Gentle velvet sparsity for silkier diffusion on longer halls
      const n = rand() < spec.density ? (rand() * 2 - 1) : 0;

      // Time-varying warm low-pass: bright early, increasingly darkened tail
      const cutoff = spec.highDampHz * (0.28 + 0.72 * Math.pow(1 - t, 1.35));
      const alpha = Math.min(0.95, (2 * Math.PI * cutoff) / (sr + 2 * Math.PI * cutoff));
      lpState += alpha * (n - lpState);
      lpState2 += alpha * (lpState - lpState2);

      // Gentle sub-rumble high-pass
      hpPrevOut = hpCoeff * (hpPrevOut + lpState2 - hpPrevIn);
      hpPrevIn = lpState2;

      out[i] += hpPrevOut * env * 0.72;
    }

    // Normalize peak conservatively so switching spaces preserves balanced headroom
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const normGain = peak > 0 ? 0.55 / peak : 1;
    for (let i = 0; i < length; i++) out[i] *= normGain;
  }

  return buffer;
}
