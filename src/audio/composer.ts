/**
 * Organic Human Phrasing & Motif Memory Composer (v6).
 *
 * Replaces mechanical "roll chord -> plink 2 random notes" formulas with 5 distinct,
 * human-paced musical performance grammars derived from our 20-track reference study:
 *   1. `glacial`        — Zero arpeggios/rolls; unbroken overlapping swells + rare solitary horn/chime.
 *   2. `solaris-cell`   — Persistent 3–5 note minimalist steelpan/marimba cell evolving across the 6-step phrase.
 *   3. `lyrical-piano`  — Open 2-note left-hand anchor + rubato singing Question/Answer/Echo right-hand motif.
 *   4. `rippling-felt`  — Breathing soft felt-piano broken ripples with organic velocity waves across the phrase.
 *   5. `ambient-guitar` — Warm fingerpicked clean electric guitar syncopations + swelling guitar harmonics.
 *
 * Strictly framework-free and unit-testable in Node via Vitest.
 */
import type { ScaleSpec } from './harmony';
import type { SynthParams } from './types';

export type PhrasingGrammar =
  | 'glacial'
  | 'solaris-cell'
  | 'lyrical-piano'
  | 'rippling-felt'
  | 'ambient-guitar';

export interface ScheduledNoteEvent {
  timeMs: number;
  voice: 'piano' | 'mallet' | 'glock' | 'xylo' | 'violin' | 'tremolo' | 'pluck' | 'clarinet' | 'chime' | 'pulse';
  midi: number;
  velocity: number;
  /** Optional swell-in flag (e.g., Hammock volume-pedal electric guitar swell). */
  swelled?: boolean;
  /** Optional starting MIDI pitch for expressive slide/bend guitar glides. */
  bendFromMidi?: number;
  /** Optional warm tube-overdrive bite (0..1) for Solaris muted metallic bar. */
  drive?: number;
  /** Optional sustain duration in seconds for expressive soaring violin / tremolo / clarinet melody notes. */
  durSec?: number;
}

export interface MotifMemory {
  /** Relative scale-degree offsets (length 3..5) remembered across a 6-step phrase. */
  intervals: number[];
  /** Rhythmic step multipliers (human phrasing contour, not equal grid). */
  rhythmWeights: number[];
  /** Anchor octave register bias. */
  octaveBias: number;
}

/** Selects the most musical phrasing grammar for the current instrument balance and space. */
export function selectPhrasingGrammar(params: SynthParams): PhrasingGrammar {
  if (params.malletMix >= 0.52 && !(params.brightness < 0.34 && params.droneMix > 0.62)) {
    return 'solaris-cell';
  }
  if (params.pluckMix >= 0.45) {
    return 'ambient-guitar';
  }
  if (params.pianoMix >= 0.78 && params.droneMix <= 0.36 && params.pace <= 6.2) {
    return 'rippling-felt';
  }
  if (params.droneMix >= 0.6 && params.pianoMix <= 0.28 && params.pluckMix <= 0.25) {
    return 'glacial';
  }
  if (params.pianoMix >= 0.28) {
    return 'lyrical-piano';
  }
  return 'glacial';
}

const MOTIF_LIBRARY: Array<{ intervals: number[]; rhythmWeights: number[] }> = [
  { intervals: [0, 2, 4], rhythmWeights: [1.0, 1.35, 1.8] },
  { intervals: [4, 3, 2, 0], rhythmWeights: [1.1, 0.9, 1.45, 2.0] },
  { intervals: [0, 3, 4, 2, 5], rhythmWeights: [1.0, 1.0, 1.0, 1.0, 1.0] },
  { intervals: [0, 4, 3, 1], rhythmWeights: [1.25, 1.6, 0.95, 2.1] },
  { intervals: [0, 4, 2, 5], rhythmWeights: [1.0, 1.2, 0.85, 1.7] },
];

/** Creates a coherent melodic motif cell that persists across a 6-step musical phrase. */
export function createPhraseMotif(rng: () => number = Math.random): MotifMemory {
  const tpl = MOTIF_LIBRARY[Math.floor(rng() * MOTIF_LIBRARY.length)];
  return {
    intervals: [...tpl.intervals],
    rhythmWeights: [...tpl.rhythmWeights],
    octaveBias: rng() < 0.5 ? 12 : 0,
  };
}

function getScalePitchClasses(scale: ScaleSpec): number[] {
  const pcs = scale.intervals.map((iv) => (((scale.rootMidi + iv) % 12) + 12) % 12);
  return [...new Set(pcs)].sort((a, b) => a - b);
}

/** Snaps a target MIDI pitch cleanly to the nearest note in `scale`. */
function snapToScale(midi: number, scale: ScaleSpec): number {
  const pcs = getScalePitchClasses(scale);
  let best = midi;
  let bestDist = 99;
  for (let delta = -2; delta <= 2; delta++) {
    const cand = midi + delta;
    const pc = ((cand % 12) + 12) % 12;
    if (pcs.includes(pc) && Math.abs(delta) < bestDist) {
      bestDist = Math.abs(delta);
      best = cand;
    }
  }
  return best;
}

/** Builds a note in the active scale by walking `degreeOffset` steps above `anchorMidi`. */
function scaleStepFrom(anchorMidi: number, degreeOffset: number, scale: ScaleSpec): number {
  const pcs = getScalePitchClasses(scale);
  if (pcs.length === 0) return anchorMidi;
  const snapped = snapToScale(anchorMidi, scale);
  const baseOct = Math.floor(snapped / 12);
  const basePc = snapped % 12;
  const startIdx = Math.max(0, pcs.indexOf(basePc));
  const rawIdx = startIdx + degreeOffset;
  const octShift = Math.floor(rawIdx / pcs.length);
  const pcIdx = ((rawIdx % pcs.length) + pcs.length) % pcs.length;
  return (baseOct + octShift) * 12 + pcs[pcIdx];
}

export function composeStepPerformance(
  grammar: PhrasingGrammar,
  voiced: number[],
  scale: ScaleSpec,
  params: SynthParams,
  motif: MotifMemory,
  stepIndex: number,
  chordMs: number,
  rng: () => number = Math.random
): ScheduledNoteEvent[] {
  const events: ScheduledNoteEvent[] = [];
  if (voiced.length === 0) return events;

  const at = (i: number) => voiced[i % voiced.length];
  const rootMidi = at(0);
  const upperAnchor = Math.min(76, Math.max(58, at(2) + 12));
  // Subtle dynamic arc across the 6-step phrase: gentle start -> peak at step 3 -> quiet resolution
  const phraseIntensity = [0.74, 0.84, 0.9, 1.0, 0.78, 0.68][stepIndex % 6];

  if (grammar === 'glacial') {
    // ZERO arpeggios, ZERO chord rolls! Pure sustained ocean with rare solitary echoes.
    if (params.clarinetMix >= 0.28 && (stepIndex === 1 || stepIndex === 3 || stepIndex === 4)) {
      const note = scaleStepFrom(upperAnchor - 12, motif.intervals[stepIndex % motif.intervals.length], scale);
      events.push({
        timeMs: Math.round(chordMs * (0.28 + rng() * 0.22)),
        voice: 'clarinet',
        midi: note,
        velocity: (0.48 + rng() * 0.16) * phraseIntensity,
      });
    }
    // Distant cavernous chime / glass droplet (Riven Catherine's Theme) — sparse, never repetitive!
    if ((params.bellMix >= 0.2 || params.malletMix >= 0.2) && (stepIndex === 0 || stepIndex === 2 || stepIndex === 4)) {
      const n1 = scaleStepFrom(upperAnchor, motif.intervals[0], scale);
      events.push({
        timeMs: Math.round(650 + rng() * 600),
        voice: 'chime',
        midi: n1,
        velocity: (0.42 + rng() * 0.14) * phraseIntensity,
      });
      if (stepIndex === 2 || rng() < 0.45) {
        const n2 = scaleStepFrom(upperAnchor, motif.intervals[1 % motif.intervals.length], scale);
        events.push({
          timeMs: Math.round(chordMs * 0.56 + rng() * 500),
          voice: 'chime',
          midi: n2,
          velocity: (0.34 + rng() * 0.12) * phraseIntensity,
        });
      }
    }
    // Echoing dry Rosewood Xylophone bursts when xyloMix is active (Shadowed Vault / Riven)
    if (params.xyloMix >= 0.25) {
      const x1 = Math.max(64, Math.min(77, scaleStepFrom(upperAnchor, motif.intervals[0], scale)));
      const x2 = Math.max(64, Math.min(77, scaleStepFrom(upperAnchor, motif.intervals[1 % motif.intervals.length], scale)));
      events.push({ timeMs: Math.round(chordMs * 0.22), voice: 'xylo', midi: x1, velocity: 0.64 * phraseIntensity });
      events.push({ timeMs: Math.round(chordMs * 0.31), voice: 'xylo', midi: x2, velocity: 0.54 * phraseIntensity });
      if (stepIndex % 2 === 1) {
        events.push({ timeMs: Math.round(chordMs * 0.68), voice: 'xylo', midi: x1, velocity: 0.52 * phraseIntensity });
      }
    }
    // Deep cavern drum heartbeat when percMix is active
    if (params.percMix >= 0.25) {
      events.push({ timeMs: 140, voice: 'pulse', midi: 36, velocity: 0.66 * phraseIntensity });
      if (stepIndex % 2 === 1) {
        events.push({ timeMs: Math.round(chordMs * 0.52), voice: 'pulse', midi: 38, velocity: 0.52 * phraseIntensity });
      }
    }
    return events;
  }

  if (grammar === 'solaris-cell') {
    // Persistent minimalist Solaris steelpan/marimba cell (First Sleep / Don't Blow It)
    // Uses the remembered motif intervals adapted smoothly to the current chord (no random jumping!).
    const cellLen = Math.min(5, Math.max(3, motif.intervals.length));
    const cellNotes = Array.from({ length: cellLen }, (_, i) => {
      const raw = scaleStepFrom(at(1) + 12, motif.intervals[i], scale);
      return raw > 81 ? raw - 12 : raw < 55 ? raw + 12 : raw;
    });

    // Organic liquid ~98-108 BPM 8th-note pulse (~285-320ms), with phased breathing on step 4/5
    const basePulse = Math.max(270, Math.min(345, params.pace * 36));
    const lowAnchor = rootMidi + 12 < 52 ? rootMidi + 24 : rootMidi + 12;

    let t = 180;
    let beat = 0;
    // Slight breathing pause in reflection step 4 so the groove feels alive and spacious
    const restMod = stepIndex === 4 ? 6 : 12;
    while (t < chordMs - 380) {
      const inBreathingRest = beat > 0 && beat % restMod === restMod - 1;
      if (!inBreathingRest) {
        const cellIdx = (beat + stepIndex) % cellNotes.length;
        const note = cellNotes[cellIdx];
        const barAccent = beat % 4 === 0 ? 1.0 : beat % 2 === 0 ? 0.78 : 0.62;
        const humanRubato = (rng() - 0.5) * 14;
        events.push({
          timeMs: Math.max(40, Math.round(t + humanRubato)),
          voice: 'mallet',
          midi: note,
          velocity: Math.min(0.88, barAccent * (0.58 + rng() * 0.1) * phraseIntensity),
        });

        // Interlocking low woody marimba/pan bass pulse on every 4th beat (Don't Blow It pulse!)
        if (beat % 4 === 0 && stepIndex >= 1) {
          events.push({
            timeMs: Math.max(40, Math.round(t + 10)),
            voice: 'mallet',
            midi: lowAnchor,
            velocity: 0.44 * phraseIntensity,
          });
        }
      }
      t += basePulse;
      beat++;
    }

    // Sparse warm-fuzzy muted metallic bar counter-accent when bellMix is active
    if (params.bellMix >= 0.24 && (stepIndex === 1 || stepIndex === 3 || stepIndex === 5)) {
      const barMidi = Math.max(62, Math.min(76, cellNotes[0]));
      events.push({
        timeMs: Math.round(chordMs * 0.34),
        voice: 'glock',
        midi: barMidi,
        velocity: 0.54 * phraseIntensity,
        drive: 0.56,
      });
    }

    // Occasional soft piano or pluck harmonic accent at step 0 or 3
    if (params.pianoMix >= 0.22 && (stepIndex === 0 || stepIndex === 3)) {
      events.push({
        timeMs: 120,
        voice: 'piano',
        midi: rootMidi + 12,
        velocity: 0.42 * phraseIntensity,
      });
    }
    return events;
  }

  if (grammar === 'ambient-guitar') {
    // Warm Clean Electric Guitar (Helios / Hammock) — continuous flowing bed + singing slide/swelled melody!
    const bass = rootMidi < 40 ? rootMidi + 12 : rootMidi;
    const mid1 = at(1) < 48 ? at(1) + 12 : at(1);
    const mid2 = at(2) < 52 ? at(2) + 12 : at(2);
    const high = scaleStepFrom(mid2, motif.intervals[stepIndex % motif.intervals.length], scale);

    // Pure Hammock volume-pedal cloud mode when reverbMix is very high and droneMix is strong
    if (params.reverbMix >= 0.78 && params.droneMix >= 0.55) {
      events.push({ timeMs: 120, voice: 'pluck', midi: mid1, velocity: 0.58 * phraseIntensity, swelled: true });
      events.push({ timeMs: Math.round(chordMs * 0.28), voice: 'pluck', midi: mid2, velocity: 0.54 * phraseIntensity, swelled: true });
      events.push({ timeMs: Math.round(chordMs * 0.58), voice: 'pluck', midi: Math.min(72, high), velocity: 0.48 * phraseIntensity, swelled: true });
      return events;
    }

    // Flowing Helios-style warm eighth-note guitar accompaniment
    const stepMs = Math.max(320, Math.min(410, params.pace * 56));
    const arp = [bass, mid2, mid1, mid2, bass, mid1, mid2, mid1];
    let t = 50;
    let slot = 0;
    while (t < chordMs - 260) {
      if (slot % 8 !== 7) {
        events.push({
          timeMs: Math.round(t + (rng() - 0.5) * 18),
          voice: 'pluck',
          midi: Math.min(72, Math.max(40, arp[slot % arp.length])),
          velocity: (slot % 4 === 0 ? 0.46 : 0.34) * phraseIntensity,
          swelled: false,
        });
      }
      t += stepMs;
      slot++;
    }

    // Expressive singing slide/swelled electric guitar lead phrases floating on top
    const lead1 = Math.min(72, Math.max(54, high));
    const lead2 = Math.min(72, Math.max(54, scaleStepFrom(high, stepIndex % 2 === 0 ? 1 : -1, scale)));
    events.push({
      timeMs: Math.round(chordMs * 0.14),
      voice: 'pluck',
      midi: lead1,
      velocity: 0.62 * phraseIntensity,
      swelled: true,
      bendFromMidi: lead1 - 2,
    });
    if (chordMs >= 4600) {
      events.push({
        timeMs: Math.round(chordMs * 0.56),
        voice: 'pluck',
        midi: lead2,
        velocity: 0.54 * phraseIntensity,
        swelled: true,
      });
    }
    return events;
  }

  if (grammar === 'rippling-felt') {
    // Joep Beving "Impermanence" — soft, continuous liquid felt-piano ripples (~170ms) + held bass
    const bass = rootMidi < 40 ? rootMidi + 12 : rootMidi;
    events.push({ timeMs: 25, voice: 'piano', midi: bass, velocity: 0.56 * phraseIntensity });
    const arp = [at(1) + 12, at(2) + 12, at(3) + 12, at(2) + 12, at(3) + 12, at(1) + 12].map((m) =>
      m > 74 ? m - 12 : m < 50 ? m + 12 : m
    );
    const stepMs = Math.max(162, Math.min(205, params.pace * 32));
    let t = 80;
    let idx = 0;
    while (t < chordMs - 160) {
      const wave = 0.72 + 0.28 * Math.sin((idx / 6) * Math.PI);
      const isDownbeat = idx % 6 === 0;
      events.push({
        timeMs: Math.round(t + (rng() - 0.5) * 12),
        voice: 'piano',
        midi: arp[idx % arp.length],
        velocity: (isDownbeat ? 0.44 : 0.32) * wave * phraseIntensity,
      });
      t += stepMs;
      idx++;
    }
    return events;
  }

  // `lyrical-piano` (The Dead Texan — Taco DE Macque / Goldmund — Sometimes / Beving — Paris s'enflamme)
  // NO cheesy 4-note chord rolls! Open 2-note left hand + singing rubato right-hand melody with breathing rests!
  const lhRoot = rootMidi < 41 ? rootMidi + 12 : rootMidi;
  const lhFifth = snapToScale(lhRoot + 7, scale);
  events.push({ timeMs: 30, voice: 'piano', midi: lhRoot, velocity: 0.54 * phraseIntensity });
  events.push({ timeMs: Math.round(115 + rng() * 35), voice: 'piano', midi: lhFifth, velocity: 0.4 * phraseIntensity });

  // Step 4 or 5 leaves tender breathing space (just 1–2 echoing notes instead of crowding every bar)
  const melodyLen =
    stepIndex === 4 || stepIndex === 5 ? 2 : Math.min(4, motif.intervals.length);
  const weightSum = motif.rhythmWeights.slice(0, melodyLen).reduce((a, b) => a + b, 0) + 1.2;
  let cursor = chordMs * 0.22;

  for (let i = 0; i < melodyLen; i++) {
    // Question (steps 0-1) ascends, Answer (steps 2-3) varies/resolves gently downward
    const rawDeg =
      stepIndex === 2 || stepIndex === 3
        ? motif.intervals[(motif.intervals.length - 1 - i + motif.intervals.length) % motif.intervals.length]
        : motif.intervals[i % motif.intervals.length];
    const melMidi = scaleStepFrom(upperAnchor, rawDeg, scale);
    const clampedMidi = melMidi > 79 ? melMidi - 12 : melMidi < 55 ? melMidi + 12 : melMidi;
    const rubato = (rng() - 0.5) * 65;
    const t = Math.round(cursor + rubato);
    if (t < chordMs - 480) {
      events.push({
        timeMs: Math.max(220, t),
        voice: 'piano',
        midi: clampedMidi,
        velocity: (0.44 + (i === 0 ? 0.1 : 0) + (rng() - 0.5) * 0.08) * phraseIntensity,
      });
    }
    cursor += (chordMs * 0.72 * (motif.rhythmWeights[i] ?? 1)) / weightSum;
  }

  // Optional soft clarinet counter-breath on peak step if clarinet is present
  if (params.clarinetMix >= 0.3 && (stepIndex === 1 || stepIndex === 3)) {
    events.push({
      timeMs: Math.round(chordMs * 0.45),
      voice: 'clarinet',
      midi: upperAnchor - 12,
      velocity: 0.44 * phraseIntensity,
    });
  }

  return events;
}
