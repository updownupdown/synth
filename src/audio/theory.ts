/**
 * Plain-English Music Theory Chord Decoder (v7).
 *
 * Turns real chord symbols (`Fadd9`, `Cm9`, `E♭maj7`, `Aø7`, `Dsus4`, `B♭m(add9)`) into
 * clear, intuitive explanations of *what* each symbol piece means and *why* it feels the way it does.
 * Strictly framework-free and unit-testable in Node via Vitest.
 */

export type ChordQualityKind = 'minor' | 'maj7' | 'add9' | 'sus' | 'halfdim' | 'open5' | 'major';

export type ChordNodeShape = 'diamond' | 'circle' | 'ring' | 'triangle' | 'square' | 'bar';

export interface ChordVisualSpec {
  kind: ChordQualityKind;
  shortLabel: string;
  meaning: string;
  color: string;
  shape: ChordNodeShape;
  /** Subtle 2.5D depth factor (-1 = receding shadow, +1 = forward luminous bloom). */
  depthBias: number;
}

export const CHORD_QUALITY_SPECS: Record<ChordQualityKind, ChordVisualSpec> = {
  minor: {
    kind: 'minor',
    shortLabel: 'm',
    meaning: 'Minor · melancholic',
    color: '#8aa4cf',
    shape: 'diamond',
    depthBias: -0.35,
  },
  maj7: {
    kind: 'maj7',
    shortLabel: 'maj7',
    meaning: 'Maj7 · floating glow',
    color: '#ddb874',
    shape: 'circle',
    depthBias: 0.45,
  },
  add9: {
    kind: 'add9',
    shortLabel: 'add9',
    meaning: 'add9 · bittersweet shimmer',
    color: '#7ab8b2',
    shape: 'ring',
    depthBias: 0.25,
  },
  sus: {
    kind: 'sus',
    shortLabel: 'sus',
    meaning: 'sus · suspended hover',
    color: '#7fc8d6',
    shape: 'triangle',
    depthBias: 0.15,
  },
  halfdim: {
    kind: 'halfdim',
    shortLabel: 'ø7',
    meaning: 'ø7 · shadow tension',
    color: '#c9898f',
    shape: 'square',
    depthBias: -0.55,
  },
  open5: {
    kind: 'open5',
    shortLabel: '5',
    meaning: '5 · hollow open fifth',
    color: '#b7ad9d',
    shape: 'bar',
    depthBias: -0.15,
  },
  major: {
    kind: 'major',
    shortLabel: 'maj',
    meaning: 'Major · clear & grounded',
    color: '#cca878',
    shape: 'circle',
    depthBias: 0.3,
  },
};

/** Maps a chord symbol to its meaningful harmonic-quality color, shape & depth cue. */
export function getChordVisualSpec(symbol: string): ChordVisualSpec {
  const clean = (symbol || '').trim();
  const rootMatch = clean.match(/^([A-G][b♭#♯]?)(.*)$/);
  const suffix = (rootMatch ? rootMatch[2] : clean).replace(/[()]/g, '').toLowerCase();
  if (suffix.includes('ø') || suffix.includes('m7b5')) return CHORD_QUALITY_SPECS.halfdim;
  if (suffix.includes('sus')) return CHORD_QUALITY_SPECS.sus;
  if (suffix.startsWith('maj7') || suffix.startsWith('maj9')) return CHORD_QUALITY_SPECS.maj7;
  if (suffix === '5' || suffix.includes('open5')) return CHORD_QUALITY_SPECS.open5;
  if (suffix.startsWith('m') && !suffix.startsWith('maj')) {
    return suffix.includes('add9') ? CHORD_QUALITY_SPECS.add9 : CHORD_QUALITY_SPECS.minor;
  }
  if (suffix.includes('add9') || suffix.includes('6')) return CHORD_QUALITY_SPECS.add9;
  return CHORD_QUALITY_SPECS.major;
}

export interface TheoryToken {
  part: string;
  meaning: string;
}

export interface ChordTheoryBreakdown {
  symbol: string;
  root: string;
  qualityName: string;
  notes: string[];
  whyItSounds: string;
  tokens: TheoryToken[];
}

const PITCH_NAMES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const PITCH_NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function midiToPitchClassName(midi: number, preferSharps = false): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return preferSharps ? PITCH_NAMES_SHARP[pc] : PITCH_NAMES_FLAT[pc];
}

/**
 * Decodes a chord symbol + its actual voiced MIDI notes into an approachable,
 * music-theory-accurate breakdown for listeners learning why chords evoke specific moods.
 */
export function explainChordTheory(symbol: string, midiNotes: number[] = []): ChordTheoryBreakdown {
  const clean = (symbol || 'Cm7').trim();
  const rootMatch = clean.match(/^([A-G][b♭#♯]?)(.*)$/);
  const root = rootMatch ? rootMatch[1].replace('b', '♭').replace('#', '♯') : clean;
  const suffix = rootMatch ? rootMatch[2] : '';
  const preferSharps = root.includes('♯') || clean.includes('#');

  const uniqueNotes: string[] = [];
  for (const m of midiNotes) {
    const name = midiToPitchClassName(m, preferSharps);
    if (!uniqueNotes.includes(name)) uniqueNotes.push(name);
  }

  const tokens: TheoryToken[] = [{ part: root, meaning: `Home root note (${root})` }];
  let qualityName = `${root} Major`;
  let whyItSounds = 'Stable, open major triad — clear and grounded.';

  const s = suffix.replace(/[()]/g, '').toLowerCase();

  if (s.includes('ø') || s.includes('m7b5')) {
    qualityName = `${root} Half-Diminished 7th`;
    tokens.push({ part: 'ø7', meaning: 'Lowered 3rd & 5th — soft shadow tension' });
    whyItSounds =
      'The flattened 5th creates a tender, unresolved ache that gently pulls toward home.';
  } else if (s.startsWith('maj9')) {
    qualityName = `${root} Major 9th`;
    tokens.push({ part: 'maj7', meaning: 'Bright 7th — cinematic float' });
    tokens.push({ part: '9', meaning: 'Extra upper color note (2nd an octave up)' });
    whyItSounds =
      'Major 7th + 9th stack lush, weightless intervals — spacious, dreamy, and luminous.';
  } else if (s.startsWith('maj7')) {
    qualityName = `${root} Major 7th`;
    tokens.push({ part: 'maj7', meaning: 'Major triad + shimmering top 7th' });
    whyItSounds =
      'The major 7th softens a bright major chord into something wistful, floating, and cinematic.';
  } else if (s.startsWith('madd9') || s.startsWith('m(add9)') || (s.startsWith('m') && s.includes('add9'))) {
    qualityName = `${root} Minor (add 9)`;
    tokens.push({ part: 'm', meaning: 'Minor 3rd — melancholic, intimate mood' });
    tokens.push({ part: 'add9', meaning: 'Adds the 9th (2nd an octave up) for bittersweet shimmer' });
    whyItSounds =
      'Minor gives emotional gravity while add9 opens a fragile, aching sparkle right on top.';
  } else if (s.startsWith('m11')) {
    qualityName = `${root} Minor 11th`;
    tokens.push({ part: 'm', meaning: 'Minor — dark & reflective' });
    tokens.push({ part: '11', meaning: 'Adds floating 4th/11th haze above the chord' });
    whyItSounds =
      'Stacked minor + 7th + 11th feels like fog suspended in air — signature ambient harmony.';
  } else if (s.startsWith('m9')) {
    qualityName = `${root} Minor 9th`;
    tokens.push({ part: 'm', meaning: 'Minor 3rd — melancholic foundation' });
    tokens.push({ part: '9', meaning: 'Includes soft 7th & 9th — lush, nocturnal depth' });
    whyItSounds =
      'The classic late-night ambient chord: melancholic minor softened by a warm, hazy 9th.';
  } else if (s.startsWith('m7')) {
    qualityName = `${root} Minor 7th`;
    tokens.push({ part: 'm', meaning: 'Minor 3rd — warm sadness' });
    tokens.push({ part: '7', meaning: 'Soft minor 7th — rounds off sharp edges' });
    whyItSounds =
      'Gentler and warmer than plain minor — feels reflective, unhurried, and comforting.';
  } else if (s.startsWith('m') && !s.startsWith('maj')) {
    qualityName = `${root} Minor`;
    tokens.push({ part: 'm', meaning: 'Minor 3rd — introspective, melancholic gravity' });
    whyItSounds =
      'Lowering the 3rd by one half-step creates natural minor melancholy and emotional intimacy.';
  } else if (s.includes('add9')) {
    qualityName = `${root} Major (add 9)`;
    tokens.push({ part: 'add9', meaning: 'Adds the 2nd scale note an octave higher (no 7th)' });
    whyItSounds =
      'add9 keeps the chord open and clear while adding a warm, sunlit bittersweet shimmer.';
  } else if (s.includes('sus2')) {
    qualityName = `${root} Suspended 2nd`;
    tokens.push({ part: 'sus2', meaning: 'Replaces the 3rd with the 2nd — neither major nor minor' });
    whyItSounds =
      'Without a 3rd, the chord hovers weightlessly — airy, modern, and emotionally open.';
  } else if (s.includes('sus4') || s.includes('sus')) {
    qualityName = `${root} Suspended 4th`;
    tokens.push({ part: 'sus4', meaning: 'Holds the 4th instead of the 3rd — gentle anticipation' });
    whyItSounds =
      'Suspending the 4th creates a quiet breath of longing before settling gently downward.';
  } else if (s === '5' || s.includes('open5')) {
    qualityName = `${root} Open Fifth`;
    tokens.push({ part: '5', meaning: 'Root + 5th only — ancient, hollow, spacious' });
    whyItSounds =
      'Stripping away the 3rd leaves a stark, cavernous resonance — iconic in Stars of the Lid & Riven.';
  } else if (s.includes('6')) {
    qualityName = `${root} Major 6th`;
    tokens.push({ part: '6', meaning: 'Adds warm 6th interval — nostalgic vintage glow' });
    whyItSounds =
      'A gentle, nostalgic color that feels like warm analog tape and fading memory.';
  } else if (s.includes('7')) {
    qualityName = `${root} Dominant 7th`;
    tokens.push({ part: '7', meaning: 'Adds soft 7th — gentle forward pull' });
    whyItSounds =
      'Introduces quiet harmonic movement that leans softly toward the next chord.';
  }

  return {
    symbol: clean,
    root,
    qualityName,
    notes: uniqueNotes,
    whyItSounds,
    tokens,
  };
}
