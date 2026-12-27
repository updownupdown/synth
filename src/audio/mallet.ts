/**
 * Physically-Modeled Solaris Steelpan / Metallic Mallet & Glass Resonance Voice.
 *
 * Models the iconic harmonic signature of a hammered steelpan (tenor / double-second pan)
 * played gently with soft rubber mallets inside cavernous modulated reverb & stereo delay
 * (inspired by Cliff Martinez's Solaris score and ambient gamelan/idiophone textures).
 *
 * Acoustic modal partials of a tuned steelpan note:
 *  - Mode 1 (1.000x): round singing fundamental
 *  - Mode 2 (2.000x): strong beat-detuned octave pair (±2.1¢) — the unmistakable liquid pan ring
 *  - Mode 3 (2.997x): compound fifth metallic bloom
 *  - Mode 4 (4.16x) & Mode 5 (5.42x): fast-decaying hammered steel skirt shimmer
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
}

/** Pure helper returning physically-tuned modal partials for a steelpan / metallic mallet voice. */
export function buildSteelpanPartials(brightness: number, velocity: number): MalletPartialSpec[] {
  const b = Math.max(0, Math.min(1, brightness));
  const v = Math.max(0.15, Math.min(1, velocity));
  const brightScale = 0.45 + b * 0.85;
  return [
    // Fundamental body
    { ratio: 1.0, detuneCents: 0, gain: 0.95, decayFactor: 1.0, attackSec: 0.008 },
    // Subtle lower shimmer twin for organic hand-hammered chorus
    { ratio: 1.0, detuneCents: -2.4, gain: 0.28, decayFactor: 0.92, attackSec: 0.014 },
    // Signature steelpan tuned octave pair (liquid beating!)
    { ratio: 2.0, detuneCents: 2.1, gain: 0.48 * brightScale, decayFactor: 0.72, attackSec: 0.006 },
    { ratio: 2.0, detuneCents: -1.9, gain: 0.36 * brightScale, decayFactor: 0.68, attackSec: 0.01 },
    // Compound fifth harmonic (3rd harmonic)
    { ratio: 2.997, detuneCents: 0.8, gain: 0.22 * brightScale * v, decayFactor: 0.42, attackSec: 0.005 },
    // Hammered pan skirt overtones (brief metallic sheen)
    { ratio: 4.16, detuneCents: -3.5, gain: 0.09 * brightScale * v, decayFactor: 0.16, attackSec: 0.003 },
    { ratio: 5.42, detuneCents: 4.2, gain: 0.045 * b * v, decayFactor: 0.09, attackSec: 0.003 },
  ];
}

/**
 * Triggers a click-free, soft-mallet steelpan / metallic resonance note straight into `dest`.
 * Every partial uses explicit sample-accurate linear zero-ending ramps to prevent any clicks.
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
  const vel = Math.max(0.15, Math.min(1, velocity));
  // Keep steelpan inside its sweet singing tenor/alto register (C3..G6)
  let panMidi = midi;
  while (panMidi < 52) panMidi += 12;
  while (panMidi > 88) panMidi -= 12;
  const freq = midiToFreq(panMidi);

  const voiceGain = ctx.createGain();
  voiceGain.gain.value = mix * 0.28 * vel;

  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-0.72, Math.min(0.72, ((panMidi - 64) / 22) * 0.85));

  // Warm metallic body filter (keeps upper skirt silky, never harsh)
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const cut = 1400 + brightness * 4200 + vel * 900;
  lpf.frequency.setValueAtTime(Math.min(7600, cut * 1.25), now);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(580, cut * 0.42), now + 2.4);
  lpf.Q.value = 0.8;

  const baseDecay = Math.min(6.2, (panMidi < 64 ? 3.8 : 2.9) * (0.65 + releaseSec * 0.06));
  const partials = buildSteelpanPartials(brightness, vel);

  partials.forEach((pt) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * pt.ratio;
    osc.detune.value = pt.detuneCents;

    const g = ctx.createGain();
    const dur = Math.max(0.14, baseDecay * pt.decayFactor);
    const fadeEnd = now + dur;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(pt.gain * 0.34, now + pt.attackSec);
    g.gain.exponentialRampToValueAtTime(0.0004, Math.max(now + pt.attackSec + 0.05, fadeEnd - 0.03));
    g.gain.linearRampToValueAtTime(0, fadeEnd);

    osc.connect(g).connect(lpf);
    osc.start(now);
    osc.stop(fadeEnd + 0.025);
  });

  // Soft rubber mallet strike transient (gentle muted ping)
  if (strikeBuf) {
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = strikeBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(3400, freq * 2.2);
    bp.Q.value = 2.4;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0, now);
    sg.gain.linearRampToValueAtTime(mix * 0.14 * vel, now + 0.004);
    sg.gain.linearRampToValueAtTime(0, now + 0.045);
    sSrc.connect(bp).connect(sg).connect(pan);
    sSrc.start(now);
  }

  lpf.connect(voiceGain).connect(pan).connect(dest);

  window.setTimeout(() => {
    lpf.disconnect();
    voiceGain.disconnect();
    pan.disconnect();
  }, (baseDecay + 0.35) * 1000);
}
