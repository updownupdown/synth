/**
 * Pure TypeScript / Web Audio DSP module for:
 *  1. True PaulStretch spectral phase-randomization cloud synthesis (radix-2 FFT)
 *  2. Real-time granular pitch-shifted shimmer (+1 octave & +fifth overlapping Hann grains)
 *
 * Framework-free and unit-testable in Node via Vitest.
 */

/** Precomputes a raised-cosine Hann window of length `n`. */
export function createHannWindow(n: number): Float32Array {
  const win = new Float32Array(n);
  if (n <= 1) {
    if (n === 1) win[0] = 1;
    return win;
  }
  const factor = (2 * Math.PI) / (n - 1);
  for (let i = 0; i < n; i++) {
    win[i] = 0.5 * (1 - Math.cos(factor * i));
  }
  return win;
}

/**
 * In-place iterative Cooley-Tukey radix-2 FFT / IFFT.
 * `re` and `im` must have identical power-of-2 lengths.
 */
export function fftRadix2(re: Float32Array, im: Float32Array, inverse = false): void {
  const n = re.length;
  if (n <= 1 || (n & (n - 1)) !== 0) {
    throw new Error(`FFT size must be a power of two (got ${n})`);
  }

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(angle);
    const wLenIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

export interface PaulStretchOptions {
  /** FFT window size (power of 2, e.g. 4096 or 8192). */
  windowSize?: number;
  /** Desired seamless loop output length in samples. */
  outputSamples: number;
  /** Optional deterministic RNG for reproducible tests. */
  rng?: () => number;
  /** Amount of +1 octave upper harmonic shimmer to weave into the frozen spectrum (0..1). */
  shimmerMix?: number;
}

/**
 * Generates a seamlessly loopable, phase-randomized PaulStretch stereo cloud
 * from a short captured stereo slice (`inputL`, `inputR`).
 *
 * By keeping each FFT bin's magnitude and replacing phases independently for L/R,
 * transient attacks dissolve into an endless, wide, crystalline cathedral wash.
 */
export function synthesizePaulStretchCloud(
  inputL: Float32Array,
  inputR: Float32Array,
  opts: PaulStretchOptions
): { left: Float32Array; right: Float32Array; rms: number } {
  const N = opts.windowSize ?? 4096;
  const half = N >> 1;
  const outLen = Math.max(N, opts.outputSamples);
  const rng = opts.rng ?? Math.random;
  const shimmerMix = Math.max(0, Math.min(1, opts.shimmerMix ?? 0.25));

  const outL = new Float32Array(outLen);
  const outR = new Float32Array(outLen);
  const win = createHannWindow(N);
  const hop = half; // 50% Hann overlap -> constant COLA gain
  const numFrames = Math.max(2, Math.floor(outLen / hop));

  const inLen = Math.min(inputL.length, inputR.length);
  if (inLen < 64) {
    return { left: outL, right: outR, rms: 0 };
  }

  const reL = new Float32Array(N);
  const imL = new Float32Array(N);
  const reR = new Float32Array(N);
  const imR = new Float32Array(N);
  const magL = new Float32Array(half + 1);
  const magR = new Float32Array(half + 1);

  const maxStart = Math.max(0, inLen - N);

  for (let f = 0; f < numFrames; f++) {
    // Pick a smoothly wandering source slice from the captured audio
    const progress = numFrames > 1 ? f / numFrames : 0;
    const jitter = (rng() - 0.5) * 0.35;
    const srcNorm = Math.max(0, Math.min(1, progress * 0.75 + 0.12 + jitter));
    const srcStart = Math.floor(srcNorm * maxStart);

    // Fill windowed real buffers
    for (let i = 0; i < N; i++) {
      const idx = (srcStart + i) % inLen;
      const w = win[i];
      reL[i] = inputL[idx] * w;
      imL[i] = 0;
      reR[i] = inputR[idx] * w;
      imR[i] = 0;
    }

    fftRadix2(reL, imL, false);
    fftRadix2(reR, imR, false);

    // Extract magnitudes
    for (let k = 0; k <= half; k++) {
      magL[k] = Math.hypot(reL[k], imL[k]);
      magR[k] = Math.hypot(reR[k], imR[k]);
    }

    // Optional spectral octave shimmer (+12st harmonic halo woven into magnitudes)
    if (shimmerMix > 0.02) {
      const sGain = shimmerMix * 0.42;
      for (let k = half; k >= 2; k--) {
        if ((k & 1) === 0) {
          const srcBin = k >> 1;
          // Roll off ultra-high bins to stay velvety and dark
          const hfDamp = 1 - (k / half) * 0.65;
          magL[k] += magL[srcBin] * sGain * hfDamp;
          magR[k] += magR[srcBin] * sGain * hfDamp;
        }
      }
    }

    // Independent L/R uniform phase randomization (Hermitian-symmetric for real IFFT)
    reL[0] = 0;
    imL[0] = 0;
    reR[0] = 0;
    imR[0] = 0;
    reL[half] = 0;
    imL[half] = 0;
    reR[half] = 0;
    imR[half] = 0;

    for (let k = 1; k < half; k++) {
      const phL = rng() * Math.PI * 2;
      const phR = rng() * Math.PI * 2;
      const cL = Math.cos(phL) * magL[k];
      const sL = Math.sin(phL) * magL[k];
      const cR = Math.cos(phR) * magR[k];
      const sR = Math.sin(phR) * magR[k];

      reL[k] = cL;
      imL[k] = sL;
      reL[N - k] = cL;
      imL[N - k] = -sL;

      reR[k] = cR;
      imR[k] = sR;
      reR[N - k] = cR;
      imR[N - k] = -sR;
    }

    fftRadix2(reL, imL, true);
    fftRadix2(reR, imR, true);

    // Circular overlap-add -> guaranteed seamless wrap-around at output boundary!
    const dstBase = (f * hop) % outLen;
    for (let i = 0; i < N; i++) {
      const dst = (dstBase + i) % outLen;
      const w = win[i];
      outL[dst] += reL[i] * w;
      outR[dst] += reR[i] * w;
    }
  }

  // Compute RMS & normalize gently to a lush ambient ceiling (-10 dBFS RMS cap, peak <= 0.72)
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < outLen; i++) {
    const al = Math.abs(outL[i]);
    const ar = Math.abs(outR[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    sumSq += outL[i] * outL[i] + outR[i] * outR[i];
  }
  const rms = Math.sqrt(sumSq / (outLen * 2));
  if (peak > 1e-5) {
    const targetRms = 0.22;
    const gain = Math.min(0.72 / peak, targetRms / Math.max(rms, 1e-4));
    for (let i = 0; i < outLen; i++) {
      outL[i] *= gain;
      outR[i] *= gain;
    }
  }

  return { left: outL, right: outR, rms };
}

/**
 * Circular stereo capture buffer fed continuously by the engine's post-EQ bus.
 * Powers both real-time pitch-shifted granular shimmer and PaulStretch Cloud Freeze.
 */
export class StereoRingBuffer {
  readonly capacity: number;
  readonly left: Float32Array;
  readonly right: Float32Array;
  private writePos = 0;
  private totalWritten = 0;

  constructor(capacitySamples: number) {
    this.capacity = Math.max(2048, capacitySamples);
    this.left = new Float32Array(this.capacity);
    this.right = new Float32Array(this.capacity);
  }

  push(inL: Float32Array, inR: Float32Array): void {
    const n = Math.min(inL.length, inR.length);
    const cap = this.capacity;
    let wp = this.writePos;
    for (let i = 0; i < n; i++) {
      this.left[wp] = inL[i];
      this.right[wp] = inR[i];
      wp++;
      if (wp >= cap) wp = 0;
    }
    this.writePos = wp;
    this.totalWritten += n;
  }

  /** Extracts the most recent `length` samples chronologically (oldest -> newest). */
  snapshot(length: number, offsetBack = 0): { left: Float32Array; right: Float32Array; rms: number } {
    const cap = this.capacity;
    const len = Math.min(length, cap);
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    let readPos = (this.writePos - len - offsetBack) % cap;
    if (readPos < 0) readPos += cap;

    let sumSq = 0;
    for (let i = 0; i < len; i++) {
      const l = this.left[readPos];
      const r = this.right[readPos];
      outL[i] = l;
      outR[i] = r;
      sumSq += l * l + r * r;
      readPos++;
      if (readPos >= cap) readPos = 0;
    }
    return { left: outL, right: outR, rms: Math.sqrt(sumSq / (len * 2)) };
  }

  get filledSamples(): number {
    return Math.min(this.totalWritten, this.capacity);
  }

  clear(): void {
    this.left.fill(0);
    this.right.fill(0);
    this.writePos = 0;
    this.totalWritten = 0;
  }
}

export interface ShimmerGrainSpec {
  /** Playback rate: 2.0 = +12st octave, 1.4983 = +7st fifth, 1.0 = unison cloud. */
  rate: number;
  /** Grain length in samples. */
  grainSamples: number;
  /** How far back in the ring buffer to grab the slice (samples). */
  offsetBack: number;
  /** Stereo pan (-0.85..0.85). */
  pan: number;
  /** Grain relative gain. */
  gain: number;
}

/**
 * Pure scheduler helper deciding the next overlapping granular shimmer grain parameters.
 * Unit-tested in Node to ensure safe bounds and musical pitch intervals.
 */
export function planShimmerGrain(
  sampleRate: number,
  shimmerAmount: number,
  rng: () => number = Math.random
): ShimmerGrainSpec {
  const roll = rng();
  // Mostly +1 octave (2.0), occasional +fifth (1.4983) for lush Wiltzie/BigSky chordal bloom
  const baseRate = roll < 0.72 ? 2.0 : roll < 0.92 ? 1.498307 : 2.0;
  // Subtle ±6 cents organic pitch drift so grains never phase-lock
  const detuneRatio = Math.pow(2, ((rng() * 12 - 6) / 1200));
  const rate = baseRate * detuneRatio;

  // Source grain duration ~320–560ms (yields ~160–280ms sounding grain at 2x speed)
  const grainSec = 0.34 + rng() * 0.24;
  const grainSamples = Math.floor(grainSec * sampleRate);

  // Grab from recent 0.08s..1.35s audio history
  const offsetBack = Math.floor((0.08 + rng() * 1.25) * sampleRate);
  const pan = (rng() * 2 - 1) * 0.78;
  const gain = (0.14 + shimmerAmount * 0.32) * (baseRate > 1.8 ? 1.0 : 0.68);

  return { rate, grainSamples, offsetBack, pan, gain };
}
