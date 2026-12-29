/**
 * Names for what the harmony does, at the moments where it plainly does it. They only describe: nothing here
 * reaches the music. One at a time, the rarer one first, and nothing where nothing stands out.
 */
import { pitchName } from '../audio/naming';
import type { Voice } from './parts';
import { keyHasSharps, type ScoredChord } from './score';

/** A term and what it means here, in one short sentence. */
export interface Idea { term: string; says: string }
const mod = (n: number): number => ((n % 12) + 12) % 12;
/** The root of a chord, read from its symbol. */
export function rootOf(symbol: string): number {
  const m = /^([A-G])([♭♯]?)/.exec(symbol);
  return m ? mod('C.D.EF.G.A.B'.indexOf(m[1]) + (m[2] === '♯' ? 1 : m[2] === '♭' ? -1 : 0)) : -1;
}
const has = (q: ScoredChord, pc: number): boolean => q.step.notes.some((n) => mod(n) === mod(pc));
const same = (a: ScoredChord, b: ScoredChord): boolean => a.step.notes.map(mod).sort().join() === b.step.notes.map(mod).sort().join() && mod(a.step.notes[0]) === mod(b.step.notes[0]);
const isStep = (v: Voice): boolean => v.from !== null && v.from !== v.midi && Math.abs(v.midi - v.from) <= 2;

function ideaAt(chords: ScoredChord[], parts: Voice[][], i: number): Idea | null {
  const q = chords[i], was = chords[i - 1], now = parts[i];
  if (!q || !was || was.key !== q.key || same(q, was)) return null;
  const name = (n: number) => pitchName(mod(n), keyHasSharps(q.key)), root = rootOf(q.symbol), low = now.find((v) => v.bass)!, above = now.filter((v) => !v.bass), moved = above.filter((v) => v.from !== null && v.from !== v.midi);

  // a note that kept the third away gives way to it, over the same root
  if (rootOf(was.symbol) === root && !has(was, root + 3) && !has(was, root + 4)) {
    const v = moved.find((m) => isStep(m) && [3, 4].includes(mod(m.midi - root)) && [2, 5].includes(mod(m.from! - root)) && !has(q, m.from!));
    if (v) return { term: 'Suspension', says: `${name(v.from!)} kept the chord open, and now settles to ${name(v.midi)}.` };
  }
  // home again
  if (root === q.tonic && mod(q.step.notes[0]) === q.tonic && rootOf(was.symbol) !== q.tonic) {
    let n = 1;
    while (chords[i - n - 1] && chords[i - n - 1].key === q.key && rootOf(chords[i - n - 1].symbol) !== q.tonic) n++;
    if (rootOf(was.symbol) === mod(q.tonic + 7) && has(was, q.tonic + 11)) return { term: 'Cadence', says: 'a tense chord leads home.' };
    if (n >= 4) return { term: 'Resolution', says: 'the music is back on its home chord.' };
  }
  // the bass goes the same way by steps, three times or more
  if (isStep(low)) {
    const way = Math.sign(low.midi - low.from!);
    let n = 0;
    for (let k = i; k > 0 && chords[k].key === q.key; k--) { const b = parts[k].find((v) => v.bass)!; if (b.from === b.midi) continue; if (!isStep(b) || Math.sign(b.midi - b.from!) !== way) break; n++; }
    if (n >= 3) return { term: way < 0 ? 'Descending bass' : 'Rising bass', says: `it steps ${way < 0 ? 'down' : 'up'}, chord after chord.` };
    const others = Math.sign(moved[0] ? moved[0].midi - moved[0].from! : 0);
    if (moved.length && moved.every((v) => isStep(v) && Math.sign(v.midi - v.from!) === others)) {
      if (others === -way) return { term: 'Contrary motion', says: `the bass steps ${way < 0 ? 'down' : 'up'} while ${moved.length > 1 ? 'the others step' : 'another part steps'} ${way < 0 ? 'up' : 'down'}.` };
      if (moved.length >= 2 && moved.length === above.length && moved.every((v) => v.midi - v.from! === low.midi - low.from!)) return { term: 'Parallel motion', says: `the whole chord slides ${way < 0 ? 'down' : 'up'} together.` };
    }
  }
  // a note stays while the harmony moves on under or over it, also where it doesn't belong to the chord
  const held = now.filter((v) => v.stays >= 4).find((v) => {
    const pc = mod(v.midi), span = chords.slice(i - v.stays + 1, i + 1), roots = new Set(span.map((c) => rootOf(c.symbol)));
    return roots.size >= 3 && span.some((c) => { const r = rootOf(c.symbol); return ![0, 3, 4, 7].includes(mod(pc - r)) && (has(c, r + 3) || has(c, r + 4)); });
  });
  if (held) return { term: 'Pedal point', says: `${held.bass ? `the bass stays on ${name(held.midi)}` : `${name(held.midi)} stays`} while the chords change around it.` };
  // a chord on its third or fifth
  const on = mod(q.step.notes[0] - root);
  if (q.symbol.includes('/') && !was.symbol.includes('/') && [3, 4, 7].includes(on)) return { term: 'Inversion', says: `the chord stands on its ${on === 7 ? 'fifth' : 'third'}, so it feels less settled.` };
  return null;
}

/** An idea with the time it is shown. */
export interface Told extends Idea { at: number; until: number }
const AGAIN = 90, SHORT = 9, LONG = 16;
/** The ideas of an evening: long enough to read, never two at once, and none told again soon after. */
export function ideasOf(chords: ScoredChord[], parts: Voice[][]): Told[] {
  const out: Told[] = [], last = new Map<string, number>();
  for (let i = 1; i < chords.length; i++) {
    const { at, sec } = chords[i], before = out[out.length - 1];
    if (before && at < before.until + 1) continue;
    const idea = ideaAt(chords, parts, i);
    if (!idea || at - (last.get(idea.term) ?? -1e9) < AGAIN) continue;
    last.set(idea.term, at);
    out.push({ ...idea, at, until: at + Math.max(SHORT, Math.min(LONG, sec)) });
  }
  return out;
}
