/**
 * Physically-Modeled Solaris Steelpan / Hammered Metal Drum Voice (v4 Foreground Edition).
 *
 * Models the unmistakable acoustic signature of a Trinidadian tenor/double-second steelpan
 * (as featured prominently on Cliff Martinez's Solaris — "First Sleep"):
 *  - Subtle 14ms rubber-mallet membrane pitch-drop ("dimple" flex: 1.05x -> 1.00x)
 *  - Singing fundamental (1.000x) + strong beat-detuned octave pair (2.000x, +2.6c / -2.4c)
 *  - Bright ringing compound fifth (2.997x) & 2nd octave (3.995x)
 *  - Brief hammered steel skirt transient (5.12x) + soft rubber-mallet knock
 *
 * Voiced cleanly for foreground clarity inside modulated stereo delay and cathedral space,
 * with sample-accurate linear-to-zero envelopes (zero clicks).
 *
 * Framework-free and unit-testable in Node via Vitest.
 */
import { midiToFreq } from './harmony';

export interface MalletPartialSpec {
  ratio: number;
  detuneCents: number;
  gain: number;
  decayFactor: number;
  attackSec: number;
  pitchDipRatio?: number;
}

/** Pure helper returning physically-tuned modal partials for a foreground hammered steelpan voice. */
export function buildSteelpanPartials(brightness: number, velocity: number): MalletPartialSpec[] {
  const b = Math.max(0, Math.min(1, brightness));
  const v = Math.max(0.2, Math.min(1, velocity));
  const brightScale = 0.65 + b * 0.7;
  return [
    // Singing hammered fundamental with realistic rubber-mallet steel dimple flex
    { ratio: 1.0, detuneCents: 0, gain: 1.0, decayFactor: 1.0, attackSec: 0.005, pitchDipRatio: 1.035 },
    // Subtle hand-hammered chorus twin
    { ratio: 1.0, detuneCents: -2.6, gain: 0.34, decayFactor: 0.9, attackSec: 0.01 },
    // Signature steelpan tuned octave pair (strong, liquid, unmistakable!)
    { ratio: 2.0, detuneCents: 2.6, gain: 0.76 * brightScale, decayFactor: 0.78, attackSec: 0.004, pitchDipRatio: 1.022 },
    { ratio: 2.0, detuneCents: -2.4, gain: 0.56 * brightScale, decayFactor: 0.72, attackSec: 0.008 },
    // Bright compound fifth harmonic (3rd harmonic — gives authentic pan ring)
    { ratio: 2.997, detuneCents: 1.0, gain: 0.42 * brightScale * v, decayFactor: 0.48, attackSec: 0.004 },
    // Second octave metallic shimmer
    { ratio: 3.995, detuneCents: -1.8, gain: 0.24 * brightScale * v, decayFactor: 0.28, attackSec: 0.003 },
    // Brief hammered steel rim ping
    { ratio: 5.12, detuneCents: 3.5, gain: 0.13 * brightScale * v, decayFactor: 0.12, attackSec: 0.002 },
  ];
}

/**
 * Triggers a clear, resonant, click-free foreground Solaris steelpan note straight into `dest`.
 */
export function triggerSteelpanNote(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  velocity: number,
  mix: number,
  brightness: number,
  releaseSec: number,
  strikeBuf: AudioBuffer | null
): void {
  if (mix <= 0.015) return;
  const now = ctx.currentTime;
  const vel = Math.max(0.2, Math.min(1, velocity));

  // Sweet spot of tenor / double-second steelpan: G3 (55) .. G6 (91)
  let panMidi = midi;
  while (panMidi < 55) panMidi += 12;
  while (panMidi > 86) panMidi -= 12;
  const freq = midiToFreq(panMidi);

  // Foreground presence gain (previously buried at 0.28; now sings cleanly out front!)
  const voiceGain = ctx.createGain();
  voiceGain.gain.value = mix * 0.78 * vel;

  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-0.7, Math.min(0.7, ((panMidi - 66) / 20) * 0.85));

  // Resonant metallic shell presence peak around the octave harmonic + smooth upper shelf
  const shellPeak = ctx.createBiquadFilter();
  shellPeak.type = 'peaking';
  shellPeak.frequency.value = Math.min(4800, freq * 2.02);
  shellPeak.Q.value = 2.2;
  shellPeak.gain.value = 3.2;

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const cut = 2600 + brightness * 5600 + vel * 1200;
  lpf.frequency.setValueAtTime(Math.min(10500, cut * 1.25), now);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(1100, cut * 0.5), now + 2.0);
  lpf.Q.value = 0.85;

  const baseDecay = Math.min(4.8, (panMidi < 67 ? 3.1 : 2.35) * (0.68 + releaseSec * 0.05));
  const partials = buildSteelpanPartials(brightness, vel);

  partials.forEach((pt) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const targetFreq = freq * pt.ratio;
    if (pt.pitchDipRatio) {
      osc.frequency.setValueAtTime(targetFreq * pt.pitchDipRatio, now);
      osc.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.016);
    } else {
      osc.frequency.value = targetFreq;
    }
    osc.detune.value = pt.detuneCents;

    const g = ctx.createGain();
    const dur = Math.max(0.14, baseDecay * pt.decayFactor);
    const fadeEnd = now + dur;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(pt.gain * 0.36, now + pt.attackSec);
    g.gain.exponentialRampToValueAtTime(0.0004, Math.max(now + pt.attackSec + 0.05, fadeEnd - 0.03));
    g.gain.linearRampToValueAtTime(0, fadeEnd);

    osc.connect(g).connect(shellPeak);
    osc.start(now);
    osc.stop(fadeEnd + 0.025);
  });

  // Crisp soft rubber-mallet impact transient (instant steelpan identification)
  if (strikeBuf) {
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = strikeBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(4200, freq * 2.6);
    bp.Q.value = 3.0;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0, now);
    sg.gain.linearRampToValueAtTime(mix * 0.32 * vel, now + 0.003);
    sg.gain.linearRampToValueAtTime(0, now + 0.038);
    sSrc.connect(bp).connect(sg).connect(pan);
    sSrc.start(now);
  }

  shellPeak.connect(lpf).connect(voiceGain).connect(pan).connect(dest);

  window.setTimeout(() => {
    shellPeak.disconnect();
    lpf.disconnect();
    voiceGain.disconnect();
    pan.disconnect();
  }, (baseDecay + 0.3) * 1000);
}
