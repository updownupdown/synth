/**
 * What each study is built from: which sounds, in which role and register, at which pace.
 * Written by hand from measurements. Harmonies come from analyse.py as unordered sets, and
 * levels, filters and rooms are tuned afterwards by fit.py. No melodies are recorded here.
 */
import type { Instrument, Layer, Role } from '../../src/audio/core/model';
import { HELD } from '../../src/audio/core/model';

const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export const pc = (s: string): number => PC[s];
export const midi = (s: string): number => { const m = /^([A-G][#b]?)(\d)$/.exec(s)!; return PC[m[1]] + 12 * (Number(m[2]) + 1); };
export const MODES: Record<string, number[]> = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
};

const BASE: Record<Role, Partial<Layer>> = {
  drone: { voices: 3, every: 12, busy: 1, attack: 3, release: 4, cut: 3000, open: 0.6, waver: 0.25, depth: 0.25, width: 0.75, room: 0.6 },
  swell: { voices: 3, every: 9, attack: 4, release: 5, cut: 3000, open: 1, waver: 0.2, depth: 0.1, width: 0.75, room: 0.7, busy: 0.4 },
  bass: { voices: 1, every: 0, attack: 0.35, release: 1.4, cut: 700, open: 0, width: 0.15, room: 0.25, waver: 0.2, depth: 0.05 },
  pulse: { voices: 4, step: 0.25, busy: 0.6, attack: 0.002, release: 0.9, cut: 3200, open: 1, width: 0.6, room: 0.4, echo: 0.15 },
  chords: { voices: 4, every: 6, busy: 0.3, attack: 0.002, release: 3.5, cut: 3600, open: 1.2, width: 0.6, room: 0.5 },
  line: { voices: 1, every: 5, step: 0.8, busy: 0.5, attack: 0.002, release: 3, cut: 3600, open: 1.2, width: 0.6, room: 0.55, echo: 0.1 },
  hits: { voices: 1, every: 4, step: 0, busy: 0.4, attack: 0.002, release: 1.6, cut: 900, width: 0.4, room: 0.5, colour: 0.4 },
  air: { voices: 1, every: 9, attack: 3.5, release: 4.5, cut: 5000, width: 0.95, room: 0.3, colour: 0.5 },
};

export type Draft = Omit<Layer, 'level'> & { level: number };
type Extra = Partial<Omit<Layer, 'voices'>> & { v?: number };

function L(inst: Instrument, role: Role, range: string, x: Extra = {}): Draft {
  const [a, b] = range.split('-');
  const { v, ...rest } = x;
  const held = HELD.has(inst);
  const base = { ...BASE[role] };
  if (held && role === 'chords') Object.assign(base, { attack: 0.12, release: 1.2 });
  if (held && role === 'pulse') Object.assign(base, { attack: 0.03, release: 0.5 });
  if (held && role === 'line') Object.assign(base, { attack: 0.4, release: 1.6 });
  return {
    id: `${inst}-${role}`, inst, role, level: 0, lo: midi(a), hi: midi(b), voices: v ?? base.voices ?? 1, every: 0, step: 0, busy: 0.5,
    follow: true, attack: 1, release: 2, cut: 3000, open: 0.5, waver: 0.25, depth: 0, grit: 0.08, width: 0.6, room: 0.5, echo: 0, drive: 0, colour: 0.5,
    ...base, ...rest,
  } as Draft;
}
const fixed = { follow: false };

export interface Spec {
  id: string;
  key: string;
  mode: string;
  home: string;
  layers: Draft[];
  hold?: [number, number];
  decay?: number;
  hiss?: number;
  shimmer?: number;
  echoTime?: number;
}
const S = (id: string, key: string, mode: string, home: string, layers: Draft[], x: Partial<Spec> = {}): Spec => {
  layers = [...layers, { ...L('air', 'air', 'C1-C3', { every: 7, attack: 2.5, release: 4, cut: 400, width: 0.8 }), id: 'air-rumble' }];
  const seen = new Map<string, number>();
  for (const l of layers) {
    const n = (seen.get(l.id) ?? 0) + 1;
    seen.set(l.id, n);
    if (n > 1) l.id += `-${n}`;
  }
  return { id, key, mode, home, layers, ...x };
};

export const SPECS: Spec[] = [
  S('first-sleep', 'A', 'aeolian', 'E B', [
    L('pan', 'pulse', 'E3-C5', { v: 4, step: 0.1665, busy: 0.85, ...fixed }), L('sub', 'bass', 'F1-A2', { colour: 0.6 }),
    L('bar', 'pulse', 'E4-C6', { v: 3, step: 0.333, busy: 0.35, release: 0.4 }), L('violins', 'drone', 'D5-G6', { v: 3 }),
    L('strings', 'swell', 'G3-A4', { v: 3, every: 8 }), L('warm', 'drone', 'E3-B4', { v: 3, ...fixed }), L('air', 'air', 'C5-C7'),
  ], { hold: [2, 4] }),
  S('dont-blow-it', 'A', 'aeolian', 'E B', [
    L('pan', 'pulse', 'E3-C5', { v: 4, step: 0.1665, busy: 0.85, ...fixed }), L('sub', 'bass', 'F1-A2', { colour: 0.6 }),
    L('bar', 'pulse', 'E4-C6', { v: 3, step: 0.333, busy: 0.35, release: 0.5 }), L('glass', 'drone', 'A4-E6', { v: 3 }),
    L('violins', 'drone', 'A4-B5', { v: 3 }), L('warm', 'swell', 'E3-E4', { v: 3 }), L('air', 'air', 'C5-C7'),
  ], { hold: [2, 4] }),
  S('wear-seatbelt', 'F#', 'aeolian', 'C# G#', [
    L('pan', 'pulse', 'C#3-A4', { v: 4, step: 0.1665, busy: 0.85, ...fixed }), L('sub', 'bass', 'D1-F#2', { colour: 0.6 }),
    L('bar', 'pulse', 'C#4-A5', { v: 3, step: 0.333, busy: 0.35, release: 0.5 }), L('glass', 'drone', 'F#4-E6', { v: 3 }),
    L('violins', 'swell', 'G#4-C#6', { v: 3 }), L('warm', 'drone', 'C#3-G#4', { v: 3, ...fixed }), L('air', 'air', 'C5-C7'),
  ], { hold: [2, 4] }),
  S('puppet', 'E', 'aeolian', 'E B', [
    L('pan', 'pulse', 'A3-B5', { v: 7, step: 0.209, busy: 0.9 }), L('sub', 'bass', 'C2-E3', { colour: 0.5 }),
    L('bar', 'pulse', 'D5-B6', { v: 3, step: 0.418, busy: 0.4 }), L('glock', 'pulse', 'E5-B6', { v: 3, step: 0.627, busy: 0.4 }),
    L('warm', 'drone', 'E3-B4', { v: 4 }), L('violins', 'swell', 'B4-D6', { v: 3, every: 7.5 }), L('hollow', 'drone', 'E2-B3', { v: 2 }), L('air', 'air', 'C5-C7'),
  ], { hold: [5, 10], echoTime: 0.627 }),
  S('death-dominion', 'C', 'dorian', 'C G', [
    L('strings', 'drone', 'C2-C4', { v: 4 }), L('violins', 'drone', 'C4-Bb5', { v: 4, waver: 11, depth: 0.55 }), L('horn', 'swell', 'C3-C4', { v: 2 }),
    L('glass', 'drone', 'D5-A6', { v: 3, waver: 7, depth: 0.4 }), L('choir', 'swell', 'C4-C5', { v: 3 }), L('sub', 'bass', 'A1-Bb2'), L('air', 'air', 'C6-C8'),
  ]),
  S('proton-accel', 'Bb', 'ionian', 'Bb F', [
    L('violins', 'drone', 'A3-B4', { v: 4, every: 25 }), L('glass', 'drone', 'E5-A6', { v: 3, every: 20 }), L('organ', 'drone', 'A3-B4', { v: 4, every: 25 }),
    L('strings', 'swell', 'C2-G3', { v: 4, every: 14 }), L('saw', 'drone', 'B3-E5', { v: 3, every: 25 }), L('sub', 'bass', 'A1-Bb2'), L('air', 'air', 'C5-C8', { every: 16 }),
  ]),
  S('atomos', 'G', 'mixolydian', 'G D', [
    L('organ', 'drone', 'G2-G4', { v: 4 }), L('reed', 'drone', 'D4-A5', { v: 3 }), L('strings', 'drone', 'D3-D5', { v: 4, every: 14 }), L('sub', 'bass', 'F1-C3'),
    L('piano', 'chords', 'C2-B4', { v: 3, every: 6, step: 2, busy: 0.4 }), L('horn', 'swell', 'C3-A3', { v: 2, every: 12 }), L('violins', 'swell', 'D5-A6', { v: 3, every: 13 }), L('air', 'air', 'C5-C7'),
  ]),
  S('atomos-v', 'Eb', 'ionian', 'Eb Bb', [
    L('reed', 'drone', 'Eb4-C5', { v: 4 }), L('organ', 'drone', 'F3-Bb4', { v: 4, every: 9 }), L('violins', 'drone', 'F4-Bb5', { v: 4 }),
    L('strings', 'swell', 'G3-G4', { v: 3 }), L('glass', 'drone', 'Bb5-G6', { v: 2 }), L('sub', 'bass', 'Ab1-Bb2'), L('horn', 'swell', 'Ab2-Bb3', { v: 2 }), L('air', 'air', 'C5-C7'),
  ]),
  S('all-farewells', 'C#', 'mixolydian', 'C# G#', [
    L('strings', 'swell', 'C#3-C5', { v: 4, every: 9.5 }), L('strings', 'drone', 'C#2-Ab3', { v: 3 }), L('violins', 'swell', 'Bb4-F#6', { v: 3, every: 10 }),
    L('horn', 'swell', 'F#2-Ab3', { v: 2, every: 9.5 }), L('organ', 'drone', 'C#3-F4', { v: 3 }), L('sub', 'bass', 'C#1-C#2', { colour: 0.35 }), L('air', 'air', 'C5-C7'),
  ]),
  S('lord-debussy', 'G', 'mixolydian', 'G D', [
    L('piano', 'chords', 'D2-D4', { v: 3, every: 3, step: 1.48, busy: 0.6 }), L('piano', 'line', 'A3-A5', { step: 1.48, every: 6 }), L('strings', 'swell', 'D3-D5', { v: 4, every: 11 }),
    L('violins', 'drone', 'D5-A6', { v: 3 }), L('horn', 'swell', 'G2-D4', { v: 3, every: 12 }), L('warm', 'drone', 'G2-D4', { v: 3 }), L('sub', 'bass', 'A1-A2'), L('air', 'air', 'C5-C7'),
  ]),
  S('symphonie-pathetique', 'Eb', 'ionian', 'Eb Bb', [
    L('organ', 'drone', 'Eb2-Bb4', { v: 4, every: 16 }), L('strings', 'drone', 'Eb2-G4', { v: 4, every: 14 }), L('violins', 'swell', 'Bb4-G6', { v: 3, every: 12 }),
    L('horn', 'swell', 'Bb2-G4', { v: 3, every: 12 }), L('warm', 'drone', 'Eb2-Eb4', { v: 3 }), L('choir', 'drone', 'Bb3-Eb5', { v: 3 }), L('sub', 'bass', 'Eb1-Eb3'), L('air', 'air', 'C5-C7'),
  ]),
  S('dont-bother', 'C#', 'mixolydian', 'C# G#', [
    L('horn', 'swell', 'C#2-Ab3', { v: 3, every: 8 }), L('strings', 'swell', 'Ab3-C#5', { v: 4, every: 8.5 }), L('violins', 'swell', 'C5-Bb5', { v: 3, every: 9 }),
    L('clarinet', 'swell', 'Eb4-Eb5', { v: 2, every: 11 }), L('warm', 'drone', 'C#2-Ab3', { v: 3 }), L('organ', 'drone', 'C#3-C#4', { v: 3 }), L('air', 'air', 'C5-C7'),
  ]),
  S('broken-harbors', 'Bb', 'ionian', 'Bb F', [
    L('warm', 'drone', 'F2-D4', { v: 4, every: 14 }), L('strings', 'swell', 'Bb2-D4', { v: 4, every: 10 }), L('horn', 'swell', 'F2-Bb3', { v: 3, every: 11 }),
    L('violins', 'swell', 'F4-Eb6', { v: 3, every: 12 }), L('organ', 'drone', 'Bb2-Bb4', { v: 3 }), L('piano', 'chords', 'Eb2-G4', { v: 3, every: 8, step: 2.2 }), L('sub', 'bass', 'Eb1-Bb2'), L('air', 'air', 'C5-C7'),
  ]),
  S('impermanence', 'A', 'aeolian', 'A E', [
    L('piano', 'pulse', 'A3-C5', { v: 6, step: 0.418, busy: 0.85, colour: 1, release: 2.5 }), L('piano', 'chords', 'A2-B4', { v: 4, every: 3.4, step: 0.836, busy: 0.5 }),
    L('warm', 'drone', 'E3-C5', { v: 4 }), L('strings', 'drone', 'A2-E4', { v: 3 }), L('organ', 'drone', 'A3-C5', { v: 3 }), L('violins', 'swell', 'E5-C6', { v: 2 }), L('air', 'air', 'C5-C7'),
  ]),
  S('midwayer', 'A', 'aeolian', 'E A', [
    L('piano', 'pulse', 'D3-C5', { v: 7, step: 0.232, busy: 0.7, colour: 1, release: 2 }), L('piano', 'line', 'G4-C6', { step: 0.464, every: 3 }),
    L('piano', 'chords', 'G2-E4', { v: 3, every: 4.6, step: 0.928, busy: 0.4 }), L('warm', 'drone', 'E3-C4', { v: 3 }), L('strings', 'swell', 'A3-E5', { v: 3 }), L('air', 'air', 'C5-C7'),
  ]),
  S('paris', 'F', 'aeolian', 'F C', [
    L('piano', 'pulse', 'C#3-F5', { v: 7, step: 0.232, busy: 0.7, colour: 1, release: 2 }), L('piano', 'chords', 'F#2-Eb4', { v: 4, every: 3, step: 0.93, busy: 0.5 }),
    L('piano', 'line', 'Bb4-F6', { step: 0.7, every: 4 }), L('strings', 'swell', 'F3-F4', { v: 3 }), L('warm', 'drone', 'F3-C5', { v: 3 }), L('violins', 'drone', 'C5-Bb5', { v: 2 }), L('air', 'air', 'C5-C7'),
  ]),
  S('noumenon', 'G', 'aeolian', 'G Bb', [
    L('organ', 'chords', 'Eb3-Bb4', { v: 4, every: 2.76, step: 1.38, busy: 0.6 }), L('piano', 'chords', 'G2-Bb4', { v: 4, every: 2.76, step: 1.38, busy: 0.5 }),
    L('organ', 'drone', 'Eb2-Bb3', { v: 3, every: 8 }), L('strings', 'drone', 'G3-D5', { v: 3 }), L('piano', 'line', 'G4-D6', { step: 0.69, every: 3 }), L('sub', 'bass', 'Bb1-Bb2'), L('air', 'air', 'C5-C7'),
  ]),
  S('dervish', 'G', 'aeolian', 'G Bb', [
    L('piano', 'chords', 'D2-Bb3', { v: 3, every: 4, step: 1, busy: 0.5 }), L('piano', 'line', 'A3-D5', { step: 0.9, every: 3, busy: 0.8 }),
    L('warm', 'drone', 'G2-Bb3', { v: 2 }), L('strings', 'drone', 'G2-D4', { v: 2 }), L('piano', 'line', 'Bb4-A5', { step: 1.3, every: 9 }), L('air', 'air', 'C5-C7'),
  ]),
  S('for-steven', 'G', 'aeolian', 'G Bb', [
    L('piano', 'pulse', 'Bb3-D5', { v: 6, step: 0.255, busy: 0.6, colour: 1, release: 2 }), L('piano', 'chords', 'G2-A4', { v: 4, every: 3, step: 1.02, busy: 0.6 }),
    L('piano', 'line', 'G4-Eb6', { step: 0.77, every: 3 }), L('warm', 'drone', 'G3-D4', { v: 3 }), L('strings', 'swell', 'Eb3-G4', { v: 3 }), L('air', 'air', 'C5-C7'),
  ]),
  S('catherine', 'G', 'harmonic', 'G D', [
    L('choir', 'drone', 'G3-F#5', { v: 4, waver: 0.6, depth: 0.4 }), L('saw', 'swell', 'G2-D4', { v: 3, waver: 2.3, depth: 0.5 }), L('sub', 'bass', 'G1-G2', { every: 2, ...fixed }),
    L('drum', 'hits', 'G1-G1', { every: 6, release: 3 }), L('hollow', 'drone', 'F#3-D5', { v: 3 }), L('glass', 'drone', 'D5-Bb5', { v: 2 }), L('air', 'air', 'C3-C6', { every: 12, colour: 0.2 }),
  ]),
  S('atrus-theme', 'G', 'harmonic', 'G D', [
    L('sub', 'bass', 'F#1-G2', { step: 0.86, busy: 0.3 }), L('drum', 'hits', 'G1-G1', { every: 3.437, step: 0.86, release: 1.6 }), L('choir', 'drone', 'D3-D5', { v: 4 }),
    L('saw', 'drone', 'C3-Bb4', { v: 4, waver: 0.4, depth: 0.4 }), L('hollow', 'swell', 'G3-D5', { v: 3 }), L('strings', 'drone', 'G2-D4', { v: 3 }), L('glass', 'line', 'D5-D6', { step: 1.7, every: 4 }), L('air', 'air', 'C4-C7'),
  ]),
  S('gateroom', 'G', 'aeolian', 'G Bb', [
    L('hollow', 'drone', 'G3-Bb3', { v: 2, every: 20, ...fixed }), L('choir', 'drone', 'D3-Bb4', { v: 4 }), L('drum', 'hits', 'Eb1-G1', { every: 10, step: 1.2, release: 4 }),
    L('sub', 'bass', 'Eb1-Eb3'), L('saw', 'swell', 'Eb2-D4', { v: 3, every: 10 }), L('glass', 'drone', 'F4-D5', { v: 2 }), L('air', 'air', 'C4-C7', { every: 14, colour: 0.1 }),
  ]),
  S('moiety-caves', 'G', 'aeolian', 'G D', [
    L('glass', 'swell', 'G4-C6', { v: 3, every: 6 }), L('wood', 'pulse', 'G4-D6', { v: 4, step: 0.325, busy: 0.4 }), L('sub', 'bass', 'G1-G2', { step: 0.65, busy: 0.4 }),
    L('drum', 'hits', 'D1-D1', { every: 2.6, step: 0.65, busy: 0.7, release: 1.4, colour: 0.6 }), L('choir', 'drone', 'G3-D5', { v: 4 }), L('hollow', 'drone', 'G2-D4', { v: 3 }), L('air', 'air', 'C4-C7', { colour: 0.3 }),
  ]),
  S('gehn-speaks', 'G', 'harmonic', 'G D', [
    L('choir', 'drone', 'D4-D5', { v: 4, waver: 2.4, depth: 0.5 }), L('saw', 'drone', 'G2-G4', { v: 4, waver: 0.5, depth: 0.4 }), L('drum', 'hits', 'G1-G1', { every: 1.5, step: 0.75, busy: 0.6, release: 1.5, drive: 0.5 }),
    L('sub', 'bass', 'G1-G2', { every: 3 }), L('hollow', 'swell', 'G3-D5', { v: 3 }), L('bar', 'pulse', 'D4-G5', { v: 5, step: 0.25, busy: 0.6, colour: 1 }), L('air', 'air', 'C3-C6', { every: 10, colour: 0.7 }),
  ]),
  S('taco-de-macque', 'D', 'ionian', 'D A', [
    L('piano', 'chords', 'B2-B4', { v: 4, every: 3, step: 1.5, busy: 0.4 }), L('strings', 'swell', 'D3-B4', { v: 4, every: 8 }), L('violins', 'swell', 'D5-B5', { v: 2 }), L('warm', 'drone', 'D3-A4', { v: 3 }),
    L('sub', 'bass', 'A1-B2'), L('piano', 'line', 'D4-F#5', { step: 1.5, every: 4 }), L('air', 'air', 'C3-C7', { every: 8 }),
  ], { hiss: -40 }),
  S('aegina-airlines', 'A', 'ionian', 'A C#', [
    L('piano', 'chords', 'A2-C#5', { v: 4, every: 4.853, step: 1.21, busy: 0.6 }), L('piano', 'line', 'C#4-A5', { step: 1.21, every: 4 }), L('warm', 'drone', 'A2-C#4', { v: 3 }), L('strings', 'swell', 'E3-C#5', { v: 3 }),
    L('sub', 'bass', 'A1-A2'), L('air', 'air', 'C2-C4', { every: 9, colour: 0.6 }), L('air', 'air', 'C6-C8', { every: 10 }),
  ], { hiss: -38 }),
  S('ballade-alain', 'B', 'ionian', 'B F#', [
    L('piano', 'pulse', 'B2-B4', { v: 5, step: 0.697, busy: 0.85, colour: 1, release: 3 }), L('piano', 'chords', 'B1-F#4', { v: 3, every: 5.573, step: 1.39, busy: 0.4 }), L('strings', 'swell', 'D3-F#4', { v: 4, every: 11 }),
    L('violins', 'swell', 'B4-F#6', { v: 3, every: 11 }), L('horn', 'swell', 'B2-B3', { v: 2, every: 12 }), L('sub', 'bass', 'D1-D2'), L('drum', 'hits', 'B0-B0', { every: 23, release: 5 }), L('air', 'air', 'C5-C7'),
  ]),
  S('sometimes', 'D', 'ionian', 'D A', [
    L('piano', 'chords', 'D2-B4', { v: 4, every: 5.457, step: 1.09, busy: 0.7 }), L('piano', 'line', 'E4-A5', { step: 1.09, every: 5 }), L('warm', 'drone', 'A2-A4', { v: 3 }), L('strings', 'swell', 'D3-D5', { v: 3 }),
    L('sub', 'bass', 'D1-D3'), L('air', 'air', 'C5-C7'),
  ], { hiss: -44 }),
  S('caden-cotard', 'A', 'aeolian', 'A C', [
    L('strings', 'drone', 'F2-E4', { v: 5, every: 9 }), L('violins', 'drone', 'E4-E6', { v: 4, every: 9 }), L('horn', 'swell', 'F2-A3', { v: 3 }), L('organ', 'drone', 'A2-C5', { v: 4 }),
    L('saw', 'swell', 'D2-A3', { v: 3 }), L('piano', 'chords', 'A2-C5', { v: 3, every: 4, step: 1.3 }), L('sub', 'bass', 'D1-C3'), L('air', 'air', 'C5-C8'),
  ], { hold: [2.6, 9] }),
  S('bridgets-theme', 'Ab', 'ionian', 'Ab Eb', [
    L('strings', 'drone', 'C#3-F4', { v: 4 }), L('violins', 'drone', 'Eb4-Ab5', { v: 4 }), L('horn', 'swell', 'Ab2-Ab3', { v: 2 }), L('warm', 'drone', 'Ab2-Eb4', { v: 3 }),
    L('choir', 'swell', 'Eb4-Ab4', { v: 3 }), L('sub', 'bass', 'Ab1-Ab2'), L('glass', 'swell', 'Eb5-C6', { v: 2 }), L('air', 'air', 'C5-C7'),
  ]),
  S('shade-wings', 'C', 'aeolian', 'C G', [
    L('piano', 'pulse', 'C4-C6', { v: 8, step: 0.221, busy: 0.85, colour: 1, release: 1.4 }), L('strings', 'drone', 'F2-Eb4', { v: 4, every: 7 }), L('violins', 'drone', 'F4-F5', { v: 3 }),
    L('organ', 'drone', 'C3-C5', { v: 4 }), L('sub', 'bass', 'D1-C3'), L('harp', 'pulse', 'F3-F5', { v: 5, step: 0.442, busy: 0.6, colour: 1 }), L('saw', 'swell', 'C2-C3', { v: 2 }), L('air', 'air', 'C5-C7'),
  ], { hold: [3.53, 3.53] }),
  S('pei', 'G', 'mixolydian', 'G D', [
    L('guitar', 'swell', 'G3-G5', { v: 3, every: 6, attack: 1.2 }), L('guitar', 'pulse', 'G4-D6', { v: 5, step: 0.42, busy: 0.4 }), L('strings', 'drone', 'G2-D4', { v: 4 }), L('bowed', 'drone', 'D4-G5', { v: 3 }),
    L('violins', 'swell', 'G5-A6', { v: 3 }), L('sub', 'bass', 'G1-C3'), L('piano', 'line', 'C4-G5', { step: 1.1, every: 6 }), L('air', 'air', 'C5-C7'),
  ]),
  S('bless-morning', 'Eb', 'aeolian', 'Eb Bb', [
    L('drum', 'hits', 'Eb1-Eb1', { every: 1.2, step: 0.45, busy: 0.7, release: 0.35, colour: 0.35 }), L('sub', 'bass', 'Eb1-Eb3', { step: 0.6, busy: 0.3, attack: 0.02, release: 0.4 }),
    L('guitar', 'pulse', 'Eb3-Bb4', { v: 6, step: 0.3, busy: 0.7 }), L('guitar', 'chords', 'Bb2-F#4', { v: 4, every: 2.4, step: 0.6, busy: 0.6 }), L('organ', 'drone', 'Eb3-F#4', { v: 4 }), L('strings', 'swell', 'Eb3-Eb5', { v: 4, every: 7.2 }),
    L('glock', 'pulse', 'Bb4-Bb5', { v: 3, step: 0.6, busy: 0.3 }), L('air', 'hits', 'C7-C8', { every: 0.6, release: 0.12, attack: 0.002, cut: 9000 }), L('air', 'air', 'C5-C7'),
  ], { hold: [1.8, 4.2] }),
];
