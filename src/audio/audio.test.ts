import { describe, expect, it } from 'vitest';
import {
  composeStepPerformance,
  createPhraseMotif,
  selectPhrasingGrammar,
} from './composer';
import { SynthEngine } from './engine';
import { computeKeyFoleyParams } from './foley';
import {
  buildKeyboardNotes,
  buildProgressionQueue,
  chooseNextChordIndex,
  midiToFreq,
  midiToNoteName,
  RELATED_KEYS,
  SCALES,
  voiceLeadChord,
} from './harmony';
import { buildSteelpanPartials } from './mallet';
import { ARTIST_PRESETS, interpolateArtistSpace } from './presets';
import { SPACE_SPECS } from './reverb';
import {
  BOWED_VIBE_ZONES,
  CELLO_ZONES,
  CHIME_ZONES,
  CLARINET_ZONES,
  computeStringLayerWeights,
  EGUITAR_ZONES,
  GLASS_ZONES,
  GLOCK_ZONES,
  HARMONIUM_ZONES,
  HARP_ZONES,
  HORN_ZONES,
  MARIMBA_ZONES,
  ORGAN_ZONES,
  PIANO_ZONES,
  REED_ZONES,
  SampleBank,
  selectNearestZone,
  STEELPAN_ZONES,
  VIBE_ZONES,
  VIOLA_ZONES,
  VIOLIN_ZONES,
  XYLO_ZONES,
} from './samples';
import {
  createHannWindow,
  fftRadix2,
  planShimmerGrain,
  StereoRingBuffer,
  synthesizePaulStretchCloud,
} from './shimmer';
import { applyHumanRubato, arrangeStudyBar, flattenStudyBars, SONG_STUDIES, stepInScale } from './studies';
import { explainChordTheory, getChordVisualSpec } from './theory';
import { encodeWavPCM16 } from './wav';
import {
  blendSynthParams,
  buildSessionMetaArc,
  DRY_VOICES,
  getWorldById,
  TONE_MOODS,
  WORLDS,
} from './worlds';
import {
  buildWorkletProcessorCode,
  makeFixedTapeCurve,
  makeSoftCeilingCurve,
  WORKLET_PROCESSOR_NAME,
} from './worklet';

describe('Soundworld Space interpolation (8 generalized archetypes)', () => {
  it('reproduces all 8 archetype landmark values accurately when sitting directly on a preset', () => {
    expect(ARTIST_PRESETS).toHaveLength(8);
    for (const p of ARTIST_PRESETS) {
      const res = interpolateArtistSpace(p.x, p.y);
      expect(res.nearest.id).toBe(p.id);
      expect(res.params.droneMix).toBeCloseTo(p.params.droneMix, 2);
      expect(res.params.pianoMix).toBeCloseTo(p.params.pianoMix, 2);
      expect(res.params.foley).toBeCloseTo(p.params.foley, 2);
      expect(res.params.reverbSpace).toBe(p.params.reverbSpace);
    }
  });

  it('smoothly blends parameters in the spaces between archetypes', () => {
    const vault = ARTIST_PRESETS.find((p) => p.id === 'glacial-vault')!;
    const felt = ARTIST_PRESETS.find((p) => p.id === 'intimate-felt')!;
    const mid = interpolateArtistSpace((vault.x + felt.x) / 2, (vault.y + felt.y) / 2);
    expect(mid.params.droneMix).toBeGreaterThan(felt.params.droneMix);
    expect(mid.params.droneMix).toBeLessThan(vault.params.droneMix);
    expect(mid.params.foley).toBeGreaterThan(vault.params.foley);
    expect(mid.params.foley).toBeLessThan(felt.params.foley);
    const weightSum = mid.weights.reduce((s, w) => s + w.weight, 0);
    expect(weightSum).toBeCloseTo(1, 5);
  });
});

describe('Neo-classical harmony, key evolution & lookahead progression planner', () => {
  it('converts MIDI to frequencies and note names accurately', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(58)).toBe('B♭3');
  });

  it('voice-leads upper voices smoothly without wild leaps', () => {
    const bb = SCALES.Bb_minor;
    const c0 = bb.chords[0].midi;
    const c1 = bb.chords[1].midi;
    const led = voiceLeadChord(c0, c1);
    expect(led[0]).toBe(c1[0]);
    expect(led.length).toBeGreaterThanOrEqual(3);
  });

  it('generates valid chord indices, keyboard layouts, and chord symbols', () => {
    const idx = chooseNextChordIndex(0, 2, 0.2, () => 0.1);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(8);
    expect(SCALES.D_dorian.chords[0].symbol).toBe('Dm(add9)');
    const keys = buildKeyboardNotes(48, 18);
    expect(keys).toHaveLength(18);
    expect(keys[0].name).toBe('C3');
  });

  it('evolves across closely related keys when evolveKeys is enabled', () => {
    const queue = buildProgressionQueue('D_dorian', 8, {
      droneBias: 0.4,
      silence: 0,
      evolveKeys: true,
      allowedChords: [],
      modulateEvery: 4,
      rng: () => 0.2,
    });
    expect(queue).toHaveLength(8);
    expect(queue[0].scaleKey).toBe('D_dorian');
    expect(queue[4].isModulation).toBe(true);
    expect(RELATED_KEYS.D_dorian).toContain(queue[4].scaleKey);
  });

  it('stays locked to one key and obeys allowedChords when restricted', () => {
    const allowed = [0, 3, 6];
    const queue = buildProgressionQueue('A_minor', 10, {
      droneBias: 0.6,
      silence: 0,
      evolveKeys: false,
      allowedChords: allowed,
      modulateEvery: 3,
      rng: () => 0.5,
    });
    for (const step of queue) {
      expect(step.scaleKey).toBe('A_minor');
      expect(step.isModulation).toBe(false);
      expect(allowed).toContain(step.chordIndex);
    }
  });
});

describe('Hybrid CC0 micro-sample zone selection & string formant crossfading', () => {
  it('picks nearest sample zone and computes exact equal-temperament playback rate', () => {
    const exact = selectNearestZone(PIANO_ZONES, 69);
    expect(exact.zone.midi).toBe(69);
    expect(exact.playbackRate).toBeCloseTo(1.0, 6);

    const up2 = selectNearestZone(PIANO_ZONES, 71);
    expect(up2.zone.midi).toBe(69);
    expect(up2.semitoneOffset).toBe(2);
    expect(up2.playbackRate).toBeCloseTo(Math.pow(2, 2 / 12), 5);

    // Ensure every playable note across C2..C6 stays within ±4 semitones of a bundled piano zone
    for (let m = 36; m <= 84; m++) {
      const sel = selectNearestZone(PIANO_ZONES, m);
      expect(Math.abs(sel.semitoneOffset)).toBeLessThanOrEqual(4);
    }
    expect(CELLO_ZONES.every((z) => z.loopStart !== undefined && z.loopEnd !== undefined)).toBe(true);
    expect(VIOLA_ZONES.every((z) => z.loopStart !== undefined && z.loopEnd !== undefined)).toBe(true);
  });

  it('crossfades cello and viola sections with equal-power gain normalization', () => {
    const darkLow = computeStringLayerWeights(40, 0.1);
    const brightHigh = computeStringLayerWeights(68, 0.9);
    expect(darkLow.cello).toBeGreaterThan(darkLow.viola);
    expect(brightHigh.viola).toBeGreaterThan(brightHigh.cello);
    expect(Math.hypot(darkLow.cello, darkLow.viola)).toBeCloseTo(1, 5);
    expect(Math.hypot(brightHigh.cello, brightHigh.viola)).toBeCloseTo(1, 5);
  });
});

describe('Granular shimmer, FFT PaulStretch cloud freeze & mechanical foley', () => {
  it('performs accurate radix-2 FFT -> IFFT roundtrip and symmetric Hann window', () => {
    const win = createHannWindow(64);
    expect(win[0]).toBeCloseTo(0, 6);
    expect(win[63]).toBeCloseTo(0, 6);
    expect(win[31]).toBeGreaterThan(0.99);

    const re = new Float32Array([0.5, -0.25, 0.75, 0.1, -0.6, 0.3, 0.2, -0.4]);
    const orig = Float32Array.from(re);
    const im = new Float32Array(8);
    fftRadix2(re, im, false);
    fftRadix2(re, im, true);
    for (let i = 0; i < orig.length; i++) {
      expect(re[i]).toBeCloseTo(orig[i], 5);
      expect(im[i]).toBeCloseTo(0, 5);
    }
  });

  it('synthesizes a decorrelated stereo PaulStretch cloud from captured audio', () => {
    const N = 2048;
    const inL = new Float32Array(N);
    const inR = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const s = Math.sin((2 * Math.PI * 220 * i) / 44100) * 0.5;
      inL[i] = s;
      inR[i] = s;
    }
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    const cloud = synthesizePaulStretchCloud(inL, inR, {
      windowSize: 512,
      outputSamples: 4096,
      shimmerMix: 0.3,
      rng,
    });
    expect(cloud.left).toHaveLength(4096);
    expect(cloud.right).toHaveLength(4096);
    expect(cloud.rms).toBeGreaterThan(0.01);
    // Independent L/R phase randomization yields stereo decorrelation even from mono input
    let diffSum = 0;
    for (let i = 0; i < 4096; i++) {
      diffSum += Math.abs(cloud.left[i] - cloud.right[i]);
    }
    expect(diffSum / 4096).toBeGreaterThan(0.01);
  });

  it('captures chronological snapshots in StereoRingBuffer and plans musical shimmer grains', () => {
    const ring = new StereoRingBuffer(2048);
    const a = new Float32Array(1200).fill(0.25);
    const b = new Float32Array(1200).fill(0.5);
    ring.push(a, a);
    ring.push(b, b);
    const snap = ring.snapshot(100, 0);
    expect(snap.left[99]).toBeCloseTo(0.5, 5);
    expect(snap.rms).toBeCloseTo(0.5, 4);

    const g = planShimmerGrain(44100, 0.5, () => 0.4);
    expect(g.rate).toBeGreaterThan(1.4);
    expect(g.rate).toBeLessThan(2.05);
    expect(Math.abs(g.pan)).toBeLessThanOrEqual(0.8);
  });

  it('computes register-mapped mechanical key-bed foley resonance and stereo pan', () => {
    const low = computeKeyFoleyParams(36, 0.7, 0.8);
    const high = computeKeyFoleyParams(76, 0.7, 0.8);
    expect(low.pan).toBeLessThan(0);
    expect(high.pan).toBeGreaterThan(0);
    expect(high.bodyHz).toBeGreaterThan(low.bodyHz);
    expect(low.gain).toBeGreaterThan(0);
  });
});

describe('Reverb space specs & WAV encoder', () => {
  it('orders room < hall < cathedral < infinite decay durations', () => {
    expect(SPACE_SPECS.room.seconds).toBeLessThan(SPACE_SPECS.hall.seconds);
    expect(SPACE_SPECS.hall.seconds).toBeLessThan(SPACE_SPECS.cathedral.seconds);
    expect(SPACE_SPECS.cathedral.seconds).toBeLessThan(SPACE_SPECS.infinite.seconds);
  });

  it('encodes valid RIFF/WAVE header for stereo PCM16', () => {
    const l = new Float32Array([0, 0.5, -0.5, 0.2]);
    const r = new Float32Array([0, -0.5, 0.5, -0.2]);
    const buf = encodeWavPCM16([l], [r], 44100);
    expect(buf.byteLength).toBe(44 + 4 * 2 * 2);
    const view = new DataView(buf);
    const sig = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3)
    );
    expect(sig).toBe('RIFF');
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
  });
});

describe('Anti-crackle DSP guardrails & Solaris steelpan voice', () => {
  it('bounds soft-ceiling limiter strictly below ±0.95 with smooth monotonic continuity', () => {
    const curve = makeSoftCeilingCurve(2048);
    let maxJump = 0;
    for (let i = 0; i < curve.length; i++) {
      expect(Number.isFinite(curve[i])).toBe(true);
      expect(Math.abs(curve[i])).toBeLessThanOrEqual(0.95);
      if (i > 0) {
        expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
        maxJump = Math.max(maxJump, Math.abs(curve[i] - curve[i - 1]));
      }
    }
    // Smooth curve with zero step discontinuities
    expect(maxJump).toBeLessThan(0.01);
    // Linear near zero (no distortion on quiet passages)
    const mid = Math.floor(curve.length / 2);
    expect(Math.abs(curve[mid])).toBeLessThan(0.002);
  });

  it('produces a smooth fixed odd-symmetric tape saturation curve and valid AudioWorklet code', () => {
    const tape = makeFixedTapeCurve(1024);
    expect(tape[0]).toBeCloseTo(-1, 2);
    expect(tape[tape.length - 1]).toBeCloseTo(1, 2);
    const code = buildWorkletProcessorCode();
    expect(code).toContain(WORKLET_PROCESSOR_NAME);
    expect(code).toContain('extends AudioWorkletProcessor');
    // Verify valid JS syntax by parsing with Function constructor (never executes registerProcessor)
    expect(() => new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', code)).not.toThrow();
  });

  it('generates foreground Solaris steelpan partials with pitch-dimple flex and beat-detuned octave pair', () => {
    const partials = buildSteelpanPartials(0.65, 0.75);
    expect(partials.length).toBeGreaterThanOrEqual(6);
    expect(partials[0].pitchDipRatio).toBeGreaterThan(1.01);
    const octaves = partials.filter((p) => p.ratio === 2.0);
    expect(octaves).toHaveLength(2);
    expect(octaves[0].detuneCents * octaves[1].detuneCents).toBeLessThan(0); // opposite detuning for liquid ring
    const firstSleep = getWorldById('orbital-steelpan').recipes[0].params;
    expect(firstSleep.malletMix).toBeGreaterThan(0.85);
    expect(firstSleep.malletMix).toBeGreaterThan(firstSleep.droneMix);
  });
});

describe('Session -> 8 Album Worlds -> 32 Multi-Section Song Studies, Human Rubato & Chord Visuals (v11)', () => {
  it('defines 8 cohesive Album Worlds (24 presets), 10 transparent Instrument Sliders, and 114 verified CC0/PD zones', () => {
    expect(WORLDS).toHaveLength(8);
    expect(DRY_VOICES).toHaveLength(10);
    expect(TONE_MOODS).toHaveLength(6);
    for (const w of WORLDS) {
      expect(w.recipes).toHaveLength(3);
      expect(w.neighbors.length).toBeGreaterThanOrEqual(2);
    }
    expect(CLARINET_ZONES).toHaveLength(5);
    expect(BOWED_VIBE_ZONES).toHaveLength(5);
    expect(HARP_ZONES).toHaveLength(5);
    expect(HORN_ZONES).toHaveLength(5);
    expect(GLASS_ZONES).toHaveLength(4);
    expect(ORGAN_ZONES).toHaveLength(6);
    expect(HARMONIUM_ZONES).toHaveLength(7);
    expect(MARIMBA_ZONES).toHaveLength(6);
    expect(CHIME_ZONES).toHaveLength(4);
    expect(STEELPAN_ZONES).toHaveLength(7);
    expect(EGUITAR_ZONES).toHaveLength(7);
    expect(GLOCK_ZONES).toHaveLength(5);
    expect(VIBE_ZONES).toHaveLength(6);
    expect(XYLO_ZONES).toHaveLength(5);
    expect(VIOLIN_ZONES).toHaveLength(6);
    expect(REED_ZONES).toHaveLength(5);
    expect(HARP_ZONES.map((z) => z.midi)).toEqual([38, 48, 52, 62, 72]);
    expect(HORN_ZONES.map((z) => z.midi)).toEqual([36, 43, 50, 57, 60]);
    expect(ORGAN_ZONES.map((z) => z.midi)).toEqual([36, 42, 48, 54, 66, 78]);
    expect(HARMONIUM_ZONES.map((z) => z.midi)).toEqual([36, 42, 48, 54, 60, 66, 72]);
    expect(MARIMBA_ZONES.map((z) => z.midi)).toEqual([48, 55, 65, 72, 79, 83]);
    expect(GLASS_ZONES.map((z) => z.midi)).toEqual([75, 78, 82, 86]);
    expect(CHIME_ZONES.map((z) => z.midi)).toEqual([60, 66, 72, 78]);
    expect(STEELPAN_ZONES.map((z) => z.midi)).toEqual([60, 64, 67, 69, 72, 76, 81]);
    expect(EGUITAR_ZONES.map((z) => z.midi)).toEqual([40, 45, 48, 51, 57, 60, 69]);
    expect(GLOCK_ZONES.map((z) => z.midi)).toEqual([79, 84, 91, 96, 103]);
    expect(VIBE_ZONES.map((z) => z.midi)).toEqual([60, 67, 74, 81, 84, 88]);
    expect(XYLO_ZONES.map((z) => z.midi)).toEqual([67, 72, 79, 84, 91]);
    expect(VIOLIN_ZONES.map((z) => z.midi)).toEqual([55, 62, 69, 76, 83, 86]);
    expect(REED_ZONES.map((z) => z.midi)).toEqual([60, 64, 72, 79, 84]);

    const bank = new SampleBank('./');
    expect(bank.getState().total).toBe(114);
  });

  it('defines all 32 whole-song multi-section Song Studies (excluding Bless This Morning Year) with v11 accuracy fixes', () => {
    expect(SONG_STUDIES).toHaveLength(32);
    expect(SONG_STUDIES.some((s) => s.id === 'study-bless-morning')).toBe(false);

    for (const st of SONG_STUDIES) {
      expect(st.sections.length).toBeGreaterThanOrEqual(4);
      const bars = flattenStudyBars(st);
      expect(bars.length).toBeGreaterThanOrEqual(12);
      const eventsBar0 = arrangeStudyBar(st, 0, bars[0].chord, bars[0].arrangement);
      const eventsMid = arrangeStudyBar(
        st,
        Math.floor(bars.length / 2),
        bars[Math.floor(bars.length / 2)].chord,
        bars[Math.floor(bars.length / 2)].arrangement
      );
      if (st.id !== 'study-dont-bother' && st.id !== 'study-broken-harbors' && st.id !== 'study-all-farewells') {
        expect(eventsBar0.length + eventsMid.length).toBeGreaterThan(0);
      }
      for (const e of eventsBar0) {
        expect(e.timeMs).toBeGreaterThanOrEqual(0);
        expect(e.timeMs).toBeLessThan(bars[0].chord.durationMs);
      }
    }

    // 1. First Sleep: exact 124 BPM steelpan unbroken at 2:10 + short muted metal bar at 0:30 + clean crystal chimes at 2:10
    const fs = SONG_STUDIES.find((s) => s.id === 'study-first-sleep')!;
    expect(fs.bpm).toBe(124);
    expect(fs.sections).toHaveLength(5);
    const fsBars = flattenStudyBars(fs);
    const fsSec1 = fsBars.find((b) => b.sectionIndex === 1)!;
    const fsSec3 = fsBars.find((b) => b.sectionIndex === 3)!;
    const fsSec4 = fsBars.find((b) => b.sectionIndex === 4)!;
    const glockEvents = arrangeStudyBar(fs, fsSec1.barIndex, fsSec1.chord, fsSec1.arrangement);
    const violinEvents = arrangeStudyBar(fs, fsSec3.barIndex, fsSec3.chord, fsSec3.arrangement);
    const cadenceEvents = arrangeStudyBar(fs, fsSec4.barIndex, fsSec4.chord, fsSec4.arrangement);
    const metallicBars = glockEvents.filter((e) => e.voice === 'glock');
    expect(metallicBars.length).toBeGreaterThan(0);
    expect(metallicBars.every((e) => e.midi >= 64 && e.midi <= 76 && (e.drive ?? 0) > 0.3)).toBe(true);
    expect(violinEvents.some((e) => e.voice === 'violin')).toBe(true);
    expect(fsSec4.chord.durationMs).toBe(3870);
    expect(cadenceEvents.filter((e) => e.voice === 'mallet').length).toBeGreaterThanOrEqual(12);
    expect(cadenceEvents.some((e) => e.voice === 'glock' && (e.drive ?? 0) === 0)).toBe(true);

    // 2. All Farewells Are Sudden: pure unbroken strings/brass/harmonium — ZERO piano notes across all bars!
    const farewells = SONG_STUDIES.find((s) => s.id === 'study-all-farewells')!;
    expect(farewells.params.pianoMix).toBe(0);
    for (const b of flattenStudyBars(farewells)) {
      const ev = arrangeStudyBar(farewells, b.barIndex, b.chord, b.arrangement);
      expect(ev.filter((e) => e.voice === 'piano' || e.voice === 'mallet' || e.voice === 'pluck')).toHaveLength(0);
    }

    // 3. Death Shall Have No Dominion: rapid bowed string tremolo & ZERO glockenspiel or steelpan!
    const death = SONG_STUDIES.find((s) => s.id === 'study-death-dominion')!;
    expect(death.params.bellMix).toBe(0);
    expect(death.params.malletMix).toBe(0);
    for (const b of flattenStudyBars(death)) {
      const ev = arrangeStudyBar(death, b.barIndex, b.chord, b.arrangement);
      expect(ev.some((e) => e.voice === 'tremolo')).toBe(true);
      expect(ev.filter((e) => e.voice === 'glock' || e.voice === 'mallet')).toHaveLength(0);
    }

    // 4. Moiety Caves: Synth Choir + dry Rosewood Xylophone + Deep Cavern Percussion!
    const moiety = SONG_STUDIES.find((s) => s.id === 'study-moiety-caves')!;
    expect(moiety.params.choirMix).toBeGreaterThan(0.7);
    expect(moiety.params.xyloMix).toBeGreaterThan(0.8);
    const moietyBars = flattenStudyBars(moiety);
    const moietyXylo = arrangeStudyBar(moiety, moietyBars[4].barIndex, moietyBars[4].chord, moietyBars[4].arrangement);
    const moietyRitual = arrangeStudyBar(moiety, moietyBars[8].barIndex, moietyBars[8].chord, moietyBars[8].arrangement);
    expect(moietyXylo.filter((e) => e.voice === 'xylo').length).toBeGreaterThanOrEqual(6);
    expect(moietyRitual.filter((e) => e.voice === 'pulse').length).toBeGreaterThanOrEqual(3);

    // 5. Midwayer: 100% diatonic to A minor (ZERO chromatic clashes!) & uniform 4200ms bar tempo across all 4 sections
    const midwayer = SONG_STUDIES.find((s) => s.id === 'study-midwayer')!;
    const aMinorPcs = new Set([0, 2, 4, 5, 7, 9, 11]);
    const mwBars = flattenStudyBars(midwayer);
    for (const b of mwBars) {
      expect(b.chord.durationMs).toBe(4200);
      const ev = arrangeStudyBar(midwayer, b.barIndex, b.chord, b.arrangement);
      for (const e of ev) {
        expect(aMinorPcs.has(((e.midi % 12) + 12) % 12)).toBe(true);
      }
    }
    const mwMelody = arrangeStudyBar(midwayer, mwBars[4].barIndex, mwBars[4].chord, mwBars[4].arrangement);
    const mwFlow = arrangeStudyBar(midwayer, mwBars[8].barIndex, mwBars[8].chord, mwBars[8].arrangement);
    expect(mwMelody.filter((e) => e.voice === 'piano').length).toBeGreaterThanOrEqual(12);
    expect(mwFlow.filter((e) => e.voice === 'piano').length).toBeGreaterThanOrEqual(16);
    expect(stepInScale(60, 'A_minor', -1)).toBe(59); // C4 -> B3 (never Bb3)
    expect(stepInScale(64, 'A_minor', -2)).toBe(60); // E4 -> C4

    // 6. The Dead Texan: distinct simultaneous block chords (Taco) & 3/4 waltz + soaring violin (La Ballade)
    const taco = SONG_STUDIES.find((s) => s.id === 'study-taco-de-macque')!;
    const tacoEv = arrangeStudyBar(taco, 0, taco.sections[0].chords[0], taco.sections[0].arrangement);
    expect(tacoEv.filter((e) => e.voice === 'piano' && e.timeMs < 150).length).toBeGreaterThanOrEqual(4);
    const ballade = SONG_STUDIES.find((s) => s.id === 'study-ballade-alain')!;
    const balladeSec1 = flattenStudyBars(ballade).find((b) => b.sectionIndex === 1)!;
    const balladeEv = arrangeStudyBar(ballade, balladeSec1.barIndex, balladeSec1.chord, balladeSec1.arrangement);
    expect(balladeEv.filter((e) => e.voice === 'piano').length).toBeGreaterThanOrEqual(12);
    expect(balladeEv.some((e) => e.voice === 'violin')).toBe(true);

    // Atomos I preserves 4 sections with high harmonium/organ oomph
    const atomos = SONG_STUDIES.find((s) => s.id === 'study-atomos')!;
    expect(atomos.sections).toHaveLength(4);

    // Human rubato introduces organic non-robotic micro-timing and velocity variance
    const flat = [
      { timeMs: 500, voice: 'piano' as const, midi: 60, velocity: 0.5 },
      { timeMs: 1500, voice: 'piano' as const, midi: 64, velocity: 0.5 },
      { timeMs: 3200, voice: 'piano' as const, midi: 67, velocity: 0.5 },
    ];
    const rubbed = applyHumanRubato(flat, 4000, 2, 0.8);
    expect(rubbed.some((r, idx) => r.timeMs !== flat[idx].timeMs)).toBe(true);
    expect(rubbed.some((r, idx) => r.velocity !== flat[idx].velocity)).toBe(true);
  });

  it('decodes music theory chord symbols and assigns distinct visual shapes/colors by quality', () => {
    const fadd9 = explainChordTheory('Fadd9', [41, 53, 57, 67]);
    expect(fadd9.root).toBe('F');
    expect(fadd9.qualityName).toContain('add 9');
    expect(fadd9.notes).toEqual(['F', 'A', 'G']);
    expect(fadd9.tokens.some((t) => t.part === 'add9')).toBe(true);

    const cm9 = explainChordTheory('Cm9', [36, 48, 55, 62]);
    expect(cm9.tokens.some((t) => t.part === 'm')).toBe(true);
    expect(cm9.tokens.some((t) => t.part === '9')).toBe(true);

    const halfDim = explainChordTheory('Aø7', [45, 51, 55, 60]);
    expect(halfDim.qualityName).toContain('Half-Diminished');

    expect(getChordVisualSpec('Cm9').shape).toBe('diamond');
    expect(getChordVisualSpec('E♭maj7').shape).toBe('circle');
    expect(getChordVisualSpec('Fadd9').shape).toBe('ring');
    expect(getChordVisualSpec('Dsus4').shape).toBe('triangle');
    expect(getChordVisualSpec('Aø7').shape).toBe('square');
    expect(getChordVisualSpec('F♯5').shape).toBe('bar');
    // Distinct colors across harmonic qualities
    const colors = new Set([
      getChordVisualSpec('Cm9').color,
      getChordVisualSpec('E♭maj7').color,
      getChordVisualSpec('Fadd9').color,
      getChordVisualSpec('Dsus4').color,
      getChordVisualSpec('Aø7').color,
      getChordVisualSpec('F♯5').color,
    ]);
    expect(colors.size).toBe(6);
  });

  it('plans Session Meta-Arc respecting stay, nearby, and journey drift scopes', () => {
    const stay = buildSessionMetaArc('cathedral-strings', 'stay', 4, () => 0.2);
    expect(stay.every((c) => c.worldId === 'cathedral-strings')).toBe(true);

    const nearby = buildSessionMetaArc('cathedral-strings', 'nearby', 5, () => 0.1);
    expect(nearby).toHaveLength(5);
    const startWorld = getWorldById('cathedral-strings');
    expect(startWorld.neighbors).toContain(nearby[1].worldId);

    const journey = buildSessionMetaArc('orbital-steelpan', 'journey', 5, () => 0.4);
    expect(journey[1].worldId).not.toBe('orbital-steelpan');
  });

  it('smoothly cosine-blends wet & dry parameters between Recipes and honors lockDryVoices', () => {
    const solaris = getWorldById('orbital-steelpan').recipes[0].params;
    const felt = getWorldById('midnight-felt').recipes[0].params;

    const mid = blendSynthParams(solaris, felt, 0.5);
    expect(mid.malletMix).toBeCloseTo((solaris.malletMix + felt.malletMix) / 2, 3);
    expect(mid.pianoMix).toBeCloseTo((solaris.pianoMix + felt.pianoMix) / 2, 3);

    const locked = blendSynthParams(solaris, felt, 1.0, { lockDryVoices: true });
    expect(locked.malletMix).toBe(solaris.malletMix);
    expect(locked.pianoMix).toBe(solaris.pianoMix);
    expect(locked.reverbMix).toBeCloseTo(felt.reverbMix, 3);
  });

  it('never inserts unexpected silent Pause & Air dropouts and populates plain-English feeling', () => {
    const q = buildProgressionQueue('Bb_minor', 12, {
      droneBias: 0.4,
      silence: 1.0,
      evolveKeys: true,
      allowedChords: [],
      toneMood: 'melancholic',
      modulateEvery: 3,
      rng: () => 0.01,
    });
    for (const s of q) {
      expect(s.isSilence).toBe(false);
      expect(s.feeling.length).toBeGreaterThan(2);
      expect(s.symbol.length).toBeGreaterThan(1);
      expect(s.elevation).toBeGreaterThanOrEqual(0);
      expect(s.elevation).toBeLessThanOrEqual(100);
    }
    expect(['Bb_minor', 'F_minor', 'C_minor']).toContain(q[3].scaleKey);
  });

  it('selects organic human phrasing grammars and eliminates mechanical rolls in glacial worlds', () => {
    const subPedal = getWorldById('shadowed-vault').recipes[0].params;
    expect(selectPhrasingGrammar(subPedal)).toBe('glacial');
    const zeroGrav = getWorldById('orbital-steelpan').recipes[1].params;
    expect(selectPhrasingGrammar(zeroGrav)).toBe('glacial');
    const motif = createPhraseMotif(() => 0.2);
    const glacialEvents = composeStepPerformance(
      'glacial',
      [38, 50, 57, 62],
      SCALES.D_dorian,
      subPedal,
      motif,
      0,
      9000,
      () => 0.4
    );
    expect(glacialEvents.filter((e) => e.voice === 'piano' || e.voice === 'pluck' || e.voice === 'mallet')).toHaveLength(0);

    const firstSleep = getWorldById('orbital-steelpan').recipes[0].params;
    expect(selectPhrasingGrammar(firstSleep)).toBe('solaris-cell');
    const solarisEvents = composeStepPerformance(
      'solaris-cell',
      [48, 55, 58, 62],
      SCALES.C_minor,
      firstSleep,
      motif,
      1,
      8000,
      () => 0.5
    );
    expect(solarisEvents.filter((e) => e.voice === 'mallet').length).toBeGreaterThan(8);

    const morningGuitar = getWorldById('sunlit-memory').recipes[0].params;
    expect(selectPhrasingGrammar(morningGuitar)).toBe('ambient-guitar');
    const guitarEvents = composeStepPerformance(
      'ambient-guitar',
      [45, 52, 57, 60],
      SCALES.A_minor,
      morningGuitar,
      motif,
      0,
      7200,
      () => 0.5
    );
    expect(guitarEvents.some((e) => e.voice === 'pluck' && e.swelled === true)).toBe(true);
    expect(guitarEvents.some((e) => e.voice === 'pluck' && !e.swelled)).toBe(true);

    const feltUpright = getWorldById('midnight-felt').recipes[0].params;
    expect(selectPhrasingGrammar(feltUpright)).toBe('lyrical-piano');
    const pianoEvents = composeStepPerformance(
      'lyrical-piano',
      [46, 53, 58, 61],
      SCALES.Bb_minor,
      feltUpright,
      motif,
      0,
      7600,
      () => 0.5
    );
    expect(pianoEvents.filter((e) => e.voice === 'piano').length).toBeGreaterThanOrEqual(4);
    expect(pianoEvents.filter((e) => e.voice === 'piano').length).toBeLessThanOrEqual(7);
  });

  it('preserves user manualOverrides (Room toggle & sliders) during Auto Drift and supports Song Studies', () => {
    const startParams = getWorldById('cathedral-strings').recipes[0].params;
    const engine = new SynthEngine(startParams, './', 'cathedral-strings');

    // User switches Room Acoustics to 'room', turns Strings to 0.2, and sets Chord Speed to 11.4
    engine.setParams(
      { ...engine.getParams(), reverbSpace: 'room', droneMix: 0.2, pace: 11.4, master: 0.5 },
      true
    );

    // Simulate Auto Drift running while autoComposing is active
    (engine as unknown as { isAutoComposing: boolean }).isAutoComposing = true;
    for (let i = 0; i < 6; i++) {
      (engine as unknown as { tickDrift: (dt: number) => void }).tickDrift(10);
    }

    // All user-edited controls MUST remain exactly where the user set them!
    expect(engine.getParams().reverbSpace).toBe('room');
    expect(engine.getParams().droneMix).toBeCloseTo(0.2, 4);
    expect(engine.getParams().pace).toBeCloseTo(11.4, 4);
    expect(engine.getParams().master).toBeCloseTo(0.5, 4);

    // Switching to a Song Study loads its exact measured chord sequence with an 8-step lookahead buffer
    (engine as unknown as { isAutoComposing: boolean }).isAutoComposing = false;
    engine.selectSongStudy('study-first-sleep');
    expect(engine.getProgression()).toHaveLength(8);
    expect(engine.getProgression()[0].symbol).toBe('Em(add9)');
    expect(engine.getProgression()[1].symbol).toBe('Em7');
    expect(engine.getProgression()[2].symbol).toBe('Cmaj7');

    // Jumping directly to section 3 ("2:02 High Violin Climax") switches the progression & applies section mix patch
    engine.jumpToStudySection(3);
    expect(engine.getProgression()[0].symbol).toBe('Cmaj7');
    expect(engine.getParams().droneMix).toBeGreaterThan(0.8);
  });
});
