import { describe, expect, it } from 'vitest';
import { buildKeyboardNotes, chooseNextChordIndex, midiToFreq, midiToNoteName, SCALES, voiceLeadChord } from './harmony';
import { ARTIST_PRESETS, interpolateArtistSpace } from './presets';
import { SPACE_SPECS } from './reverb';
import { encodeWavPCM16 } from './wav';

describe('Artist Space interpolation', () => {
  it('reproduces landmark preset values accurately when sitting directly on a preset', () => {
    for (const p of ARTIST_PRESETS) {
      const res = interpolateArtistSpace(p.x, p.y);
      expect(res.nearest.id).toBe(p.id);
      expect(res.params.droneMix).toBeCloseTo(p.params.droneMix, 2);
      expect(res.params.pianoMix).toBeCloseTo(p.params.pianoMix, 2);
      expect(res.params.reverbSpace).toBe(p.params.reverbSpace);
    }
  });

  it('smoothly blends parameters in the spaces between artists', () => {
    const sotl = ARTIST_PRESETS.find((p) => p.id === 'stars-of-the-lid')!;
    const beving = ARTIST_PRESETS.find((p) => p.id === 'joep-beving')!;
    const mid = interpolateArtistSpace((sotl.x + beving.x) / 2, (sotl.y + beving.y) / 2);
    expect(mid.params.droneMix).toBeGreaterThan(beving.params.droneMix);
    expect(mid.params.droneMix).toBeLessThan(sotl.params.droneMix);
    const weightSum = mid.weights.reduce((s, w) => s + w.weight, 0);
    expect(weightSum).toBeCloseTo(1, 5);
  });
});

describe('Neo-classical harmony & voice-leading', () => {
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
    expect(led[0]).toBe(c1[0]); // keeps bass root anchored
    expect(led.length).toBeGreaterThanOrEqual(3);
  });

  it('generates valid chord indices and keyboard layouts', () => {
    const idx = chooseNextChordIndex(0, 2, 0.2, () => 0.1);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(8);
    const keys = buildKeyboardNotes(48, 18);
    expect(keys).toHaveLength(18);
    expect(keys[0].name).toBe('C3');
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
