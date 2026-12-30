/**
 * Names harmonies from the notes that sound. The name is built from the pitch classes, never
 * looked up, so what the screen says and what the ear gets cannot drift apart.
 */
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const mod = (a: number): number => ((a % 12) + 12) % 12;

const MODES: Array<[string, number[]]> = [
  ['major', [0, 2, 4, 5, 7, 9, 11]], ['minor', [0, 2, 3, 5, 7, 8, 10]], ['Dorian', [0, 2, 3, 5, 7, 9, 10]], ['Lydian', [0, 2, 4, 6, 7, 9, 11]],
  ['Mixolydian', [0, 2, 4, 5, 7, 9, 10]], ['Phrygian', [0, 1, 3, 5, 7, 8, 10]], ['harmonic minor', [0, 2, 3, 5, 7, 8, 11]],
];

/** True when the key is usually written with sharps. */
export function usesSharps(tonic: number, scale: number[]): boolean {
  const parent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].find((p) => MODES[0][1].every((i) => scale.includes(mod(p + i)))) ?? mod(tonic + 3);
  const fifths = mod(parent * 7); // sharps in the key signature
  return fifths < 6 || (fifths === 6 && tonic === 6);
}

const FIFTHS = [0, 7, 2, 9, 4, -1, 6, 1, 8, 3, 10, 5]; // where the plain and the sharp names lie on the line of fifths
/**
 * The names of the twelve notes in a key, given its home note: the ones nearest to it, so B♭ and not A♯ in G Mixolydian,
 * F♯ and not G♭ in C. White keys keep their plain names. A note has one name for as long as the key lasts.
 */
export function namesAround(home: string): string[] {
  const flat = home.includes('♭'), at = FIFTHS[(flat ? FLAT : SHARP).indexOf(home)] - (flat ? 12 : 0);
  return SHARP.map((name, pc) => (name.length > 1 && FIFTHS[pc] - at > 6 ? FLAT[pc] : name));
}
export const namesIn = (tonic: number, scale: number[]): string[] => namesAround((usesSharps(tonic, scale) ? SHARP : FLAT)[mod(tonic)]);

export function keyName(tonic: number, scale: number[]): string {
  const rel = scale.map((s) => mod(s - tonic)).sort((a, b) => a - b).join();
  const mode = MODES.find((m) => m[1].join() === rel)?.[0] ?? '';
  return `${namesIn(tonic, scale)[mod(tonic)]} ${mode}`.trim();
}

interface Reading { symbol: string; cost: number; root: number }

function read(root: number, bass: number, pcs: number[], names: string[]): Reading {
  const has = (i: number) => pcs.includes(mod(root + i));
  let cost = root === bass ? 0 : 2.6;
  const extra: string[] = [];
  let fifth = '';
  if (!has(7)) {
    if (has(6) && !has(4)) fifth = '♭5';
    else if (has(8) && has(4) && !has(6)) { fifth = '♯5'; cost += 2; } else cost += 0.8;
  } else if (has(6)) extra.push('♯11');
  if (!has(7) && has(6) && (fifth !== '♭5' || !has(3))) { fifth = ''; extra.push('♯11'); }
  if (has(7) && has(8)) extra.push('♭13');
  if (!has(7) && has(8) && fifth === '' && !extra.includes('♭13')) { extra.push('♭13'); cost += 1.4; } // without its fifth that is another chord standing on its third
  const third = has(4) ? 'M' : has(3) ? 'm' : '';
  if (has(4) && has(3)) { extra.push('♯9'); cost += 3; }
  const seventh = has(11) ? 'maj7' : has(10) ? '7' : '';
  if (has(11) && has(10)) { extra.push('♭7'); cost += 3; }
  if (has(1)) { extra.push('♭9'); cost += 1.5; }
  let nine = has(2);
  let four = has(5);
  const six = has(9);
  let s = '';
  if (!third) {
    cost += has(7) ? 1.2 : 3.2;
    if (four) { s = 'sus4'; four = false; } else if (nine) { s = 'sus2'; nine = false; } else if (!seventh && !six && !extra.length) {
      return { symbol: `${names[root]}5${root === bass ? '' : `/${names[bass]}`}`, cost: cost + (has(7) ? 0 : 1), root };
    } else { s = 'no3'; cost += 4; }
    const core = seventh === 'maj7' ? 'maj7' : seventh;
    s = s === 'no3' ? `${core || (six ? '6' : '')}(no3)` : `${core || (six ? '6' : '')}${s}`;
    if (six) cost += 1.2;
    if (six && seventh) extra.push('13');
    if (nine) extra.push('9');
  } else {
    const m = third === 'm' ? 'm' : '';
    if (fifth === '♭5' && third === 'm') {
      s = seventh === '7' ? 'ø7' : seventh === 'maj7' ? 'm(maj7)' : 'dim';
      if (seventh === 'maj7') extra.push('♭5');
      if (has(8)) { extra.push('♭13'); cost += 1.5; }
      cost += 0.6;
      if (nine) extra.push('9');
      if (six) extra.push('13');
    } else if (seventh) {
      const top = four && nine && m ? '11' : nine ? '9' : '7';
      if (top === '11') four = false;
      s = seventh === 'maj7' ? (m ? `m(maj${top})` : `maj${top}`) : `${m}${top}`;
      if (seventh === 'maj7' && m) cost += 1.4;
      if (seventh === '7' && !m) cost += 0.6;
      if (six) extra.push('13');
      if (fifth) extra.push(fifth);
    } else {
      s = six ? `${m}6` : m;
      if (six) cost += 0.7;
      if (nine) { if (six) s += '/9'; else extra.push('add9'); }
      if (fifth) extra.push(fifth);
    }
  }
  if (four) { extra.push(seventh ? '11' : 'add4'); cost += third === 'M' ? 1.6 : 0.4; }
  cost += extra.length * 0.7;
  const tail = extra.length ? `(${extra.join(',')})` : '';
  return { symbol: `${names[root]}${s}${tail}${root === bass ? '' : `/${names[bass]}`}`, cost, root };
}

/** Names the harmony of a bass note and the pitch classes above it. */
export function nameChord(bass: number, notes: number[], names = FLAT): { symbol: string; root: number } {
  const pcs = [...new Set([bass, ...notes].map(mod))];
  let best: Reading | null = null;
  for (const r of pcs) {
    const q = read(r, mod(bass), pcs, names);
    if (!best || q.cost < best.cost - 1e-9) best = q;
  }
  return { symbol: best!.symbol, root: best!.root };
}

/** Pitch classes a symbol stands for, used to check names against sound. The fifth may be silent. */
export function notesOfSymbol(symbol: string): number[] {
  const [, name, tail, , slash] = /^([A-G][♭♯]?)([^/]*(?:\/9)?[^/]*)(\/([A-G][♭♯]?))?$/.exec(symbol)!.slice(0, 5).map((x) => x ?? '');
  const pc = (n: string) => Math.max(FLAT.indexOf(n), SHARP.indexOf(n));
  const root = pc(name);
  const got = new Set<number>([0]);
  let t = tail.replace('/9', '!');
  const paren = [...t.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const inMinorMaj = paren.find((p) => p.startsWith('maj'));
  t = t.replace(/\([^)]*\)/g, '');
  if (inMinorMaj) t = `m${inMinorMaj}`.replace('mmaj', 'M~');
  const no3 = paren.includes('no3');
  if (t === '5') { got.add(7); } else {
    if (/ø7/.test(t)) [3, 6, 10].forEach((x) => got.add(x));
    else if (/dim/.test(t)) [3, 6].forEach((x) => got.add(x));
    else {
      const minor = /^m(?!aj)/.test(t) || t.startsWith('M~');
      if (/sus4/.test(t)) got.add(5); else if (/sus2/.test(t)) got.add(2); else if (!no3) got.add(minor ? 3 : 4);
      got.add(7);
      const maj = /maj|M~/.test(t);
      if (/7|9|11/.test(t)) got.add(maj ? 11 : 10);
      if (/9|11/.test(t)) got.add(2);
      if (/11/.test(t)) got.add(5);
      if (/6/.test(t)) got.add(9);
      if (/!/.test(t)) got.add(2);
    }
  }
  for (const p of paren.flatMap((x) => x.split(','))) {
    const v: Record<string, number> = { '♯11': 6, '♭13': 8, '♯9': 3, '♭7': 10, '♭9': 1, 13: 9, 9: 2, add9: 2, 11: 5, add4: 5, '♭5': 6, '♯5': 8 };
    if (p in v) got.add(v[p]);
    if (p === '♭5' || p === '♯5') got.delete(7);
  }
  if (slash) got.add(mod(pc(slash) - root));
  return [...got].map((x) => mod(x + root)).sort((a, b) => a - b);
}

const NUMERALS = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
/** Roman numeral of a chord root in a key: lower case for minor-type chords. */
export function numeral(root: number, tonic: number, pcs: number[]): string {
  const n = NUMERALS[mod(root - tonic)];
  const minor = pcs.includes(mod(root + 3)) && !pcs.includes(mod(root + 4));
  return minor ? n.toLowerCase() : n;
}
