/**
 * Real-Time AudioWorklet Processor Source (zero-crackle audio-thread DSP).
 *
 * Runs completely off the UI/main thread so React renders, Canvas animation,
 * and garbage collection NEVER cause audio buffer underruns or crackling.
 *
 * Inside the audio thread:
 *  1. Continuously records a 2.5s circular stereo ring buffer for on-demand
 *     PaulStretch FFT Cloud Freeze snapshots (posted only when user clicks Freeze).
 *  2. Runs a 4-grain overlapping Hann-windowed pitch-shifted granular shimmer
 *     (+12st octave & +7st fifth) with linear interpolation and zero per-block allocations.
 *
 * Framework-free and unit-testable in Node via Vitest.
 */

export const WORKLET_PROCESSOR_NAME = 'synth-shimmer-capture-processor';

export function buildWorkletProcessorCode(): string {
  return `
class SynthShimmerCaptureProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'shimmerMix', defaultValue: 0.25, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this.cap = Math.floor(sampleRate * 2.6);
    this.ringL = new Float32Array(this.cap);
    this.ringR = new Float32Array(this.cap);
    this.writePos = 0;
    this.filled = 0;

    // Pre-allocated Hann window table (1024 entries)
    this.hannSize = 1024;
    this.hann = new Float32Array(this.hannSize);
    for (let i = 0; i < this.hannSize; i++) {
      this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (this.hannSize - 1)));
    }

    // 4 staggered overlapping pitch-shifted granular shimmer read heads
    // 3 octave-up (+12st) with slight organic detune + 1 fifth-up (+7st) halo
    const grainLen = Math.floor(sampleRate * 0.28);
    this.grains = [
      { phase: 0.00, len: grainLen, rate: 2.002, readPos: 0, gainL: 0.78, gainR: 0.35, offset: Math.floor(sampleRate * 0.32) },
      { phase: 0.25, len: grainLen, rate: 1.997, readPos: 0, gainL: 0.35, gainR: 0.78, offset: Math.floor(sampleRate * 0.61) },
      { phase: 0.50, len: grainLen, rate: 1.4983, readPos: 0, gainL: 0.55, gainR: 0.55, offset: Math.floor(sampleRate * 0.47) },
      { phase: 0.75, len: grainLen, rate: 2.005, readPos: 0, gainL: 0.64, gainR: 0.52, offset: Math.floor(sampleRate * 0.85) }
    ];

    this.port.onmessage = (e) => {
      if (!e.data) return;
      if (e.data.type === 'snapshot') {
        const reqLen = Math.min(this.cap - 128, Math.max(2048, e.data.samples || Math.floor(sampleRate * 2.2)));
        const outL = new Float32Array(reqLen);
        const outR = new Float32Array(reqLen);
        let rp = (this.writePos - reqLen) % this.cap;
        if (rp < 0) rp += this.cap;
        let sumSq = 0;
        for (let i = 0; i < reqLen; i++) {
          const l = this.ringL[rp];
          const r = this.ringR[rp];
          outL[i] = l;
          outR[i] = r;
          sumSq += l * l + r * r;
          rp++;
          if (rp >= this.cap) rp = 0;
        }
        const rms = Math.sqrt(sumSq / (reqLen * 2));
        this.port.postMessage(
          { type: 'snapshot', id: e.data.id, left: outL, right: outR, rms },
          [outL.buffer, outR.buffer]
        );
      } else if (e.data.type === 'clear') {
        this.ringL.fill(0);
        this.ringR.fill(0);
        this.filled = 0;
      }
    };
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const outL = output[0];
    const outR = output[1] || output[0];
    const blockLen = outL.length;

    const inL = input && input[0] ? input[0] : null;
    const inR = input && input[1] ? input[1] : inL;

    const cap = this.cap;
    let wp = this.writePos;

    // 1. Write incoming stereo audio into ring buffer
    if (inL) {
      for (let i = 0; i < blockLen; i++) {
        this.ringL[wp] = inL[i];
        this.ringR[wp] = inR ? inR[i] : inL[i];
        wp++;
        if (wp >= cap) wp = 0;
      }
      this.writePos = wp;
      this.filled = Math.min(cap, this.filled + blockLen);
    }

    // 2. Render zero-allocation granular pitch-shifted shimmer
    const mix = parameters.shimmerMix[0];
    if (mix <= 0.015 || this.filled < sampleRate * 0.25) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return true;
    }

    const hann = this.hann;
    const hannMax = this.hannSize - 1;
    const grains = this.grains;
    const ringL = this.ringL;
    const ringR = this.ringR;

    for (let i = 0; i < blockLen; i++) {
      let accL = 0;
      let accR = 0;
      const curWrite = (wp - blockLen + i + cap) % cap;

      for (let g = 0; g < grains.length; g++) {
        const gr = grains[g];
        const idxInGrain = gr.phase * gr.len;
        const wIdx = Math.floor(gr.phase * hannMax);
        const w = hann[wIdx];

        let rp = gr.readPos;
        const i0 = Math.floor(rp);
        const frac = rp - i0;
        const p0 = ((i0 % cap) + cap) % cap;
        const p1 = p0 + 1 >= cap ? 0 : p0 + 1;

        const sL = ringL[p0] + (ringL[p1] - ringL[p0]) * frac;
        const sR = ringR[p0] + (ringR[p1] - ringR[p0]) * frac;

        accL += sL * w * gr.gainL;
        accR += sR * w * gr.gainR;

        gr.readPos += gr.rate;
        if (gr.readPos >= cap) gr.readPos -= cap;

        gr.phase += 1 / gr.len;
        if (gr.phase >= 1) {
          gr.phase -= 1;
          // Re-anchor read head cleanly behind write pointer so rate=2.0 never overtakes writePos!
          const safetyBack = gr.offset + Math.floor(gr.len * (gr.rate - 1) + 256);
          let nextStart = curWrite - safetyBack;
          while (nextStart < 0) nextStart += cap;
          gr.readPos = nextStart;
        }
      }

      const scale = mix * 0.42;
      outL[i] = accL * scale;
      if (outR !== outL) outR[i] = accR * scale;
    }

    return true;
  }
}

registerProcessor('${WORKLET_PROCESSOR_NAME}', SynthShimmerCaptureProcessor);
`;
}

/**
 * Generates a transparent brickwall soft-ceiling WaveShaper curve:
 *  - Linear below |x| <= 0.70 (zero coloration at normal listening levels)
 *  - Smooth asymptotic soft-clip knee approaching ±0.94 (NEVER exceeds ±0.95)
 * Guarantees zero digital DAC clipping crackle even under extreme polyphony.
 */
export function makeSoftCeilingCurve(samples = 2048): Float32Array<ArrayBuffer> {
  const arr = new Float32Array(new ArrayBuffer(samples * 4));
  const knee = 0.7;
  const ceiling = 0.94;
  const headroom = ceiling - knee;
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1;
    const ax = Math.abs(x);
    if (ax <= knee) {
      arr[i] = x;
    } else {
      const over = (ax - knee) / headroom;
      arr[i] = Math.sign(x) * (knee + headroom * Math.tanh(over));
    }
  }
  return arr;
}

/**
 * Fixed smooth odd-harmonic tape saturation curve (set ONCE at init — never mutated mid-audio!).
 * Warmth amount is controlled smoothly via pre/post GainNodes (`setTargetAtTime`).
 */
export function makeFixedTapeCurve(samples = 2048): Float32Array<ArrayBuffer> {
  const arr = new Float32Array(new ArrayBuffer(samples * 4));
  const k = 2.4;
  const norm = Math.tanh(k);
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1;
    arr[i] = Math.tanh(x * k) / norm;
  }
  return arr;
}
