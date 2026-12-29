/**
 * The harmonies as parts that move: which notes stay when the chord changes, and which one steps. A held note
 * runs flat, however many chords pass under it; James loves the pieces where the bass walks down below one.
 * The notes are the ones that sound. Their octaves are tidied, so that every part goes to the nearest note it can.
 */
import { pitchName } from '../audio/naming';
import { keyHasSharps, type ScoredChord } from './score';

/** A part during one chord. `from` is the note it came from, null when it only now begins; `stays` counts the chords it has held its note. */
export interface Voice { id: number; bass: boolean; midi: number; from: number | null; stays: number }
const mod = (n: number): number => ((n % 12) + 12) % 12;
const LOW = 34, HIGH_BASS = 48, MIDDLE = 64;
/** The nearest pitch of a note, up or down. */
const nearest = (pc: number, to: number): number => { const d = mod(pc - to); return to + (d > 6 ? d - 12 : d); };
/** Every way to give the parts that are free the notes that are left, the shortest way first. */
function hand(parts: Voice[], notes: number[]): Map<Voice, number> {
  let best = new Map<Voice, number>(), least = Infinity;
  const go = (i: number, left: number[], sum: number, got: Array<[Voice, number]>) => {
    if (sum >= least) return;
    if (i === parts.length || !left.length) { least = sum; best = new Map(got); return; }
    const spare = parts.length - i > left.length;
    left.forEach((pc, k) => { const to = nearest(pc, parts[i].midi); go(i + 1, left.filter((_, j) => j !== k), sum + Math.abs(to - parts[i].midi) ** 1.5, [...got, [parts[i], to]]); });
    if (spare) go(i + 1, left, sum + 0.01, got);
  };
  go(0, notes, 0, []);
  return best;
}

/** The parts of every chord, one after the other. */
export function partsOf(chords: ScoredChord[]): Voice[][] {
  let id = 0, was: Voice[] = [];
  return chords.map(({ step }) => {
    const [low, ...rest] = [...new Set(step.notes.map(mod))], old = was.find((v) => v.bass), above = was.filter((v) => !v.bass);
    let b = old ? nearest(low, old.midi) : LOW + mod(low - LOW);
    if (b < LOW - 2) b += 12; else if (b > HIGH_BASS) b -= 12;
    const now: Voice[] = [{ id: old?.id ?? id++, bass: true, midi: b, from: old?.midi ?? null, stays: old && old.midi === b ? old.stays + 1 : 1 }];
    // a note that was there stays with its part, also when the bass now plays it too
    const kept = above.filter((v) => rest.includes(mod(v.midi)) || mod(v.midi) === low);
    for (const v of kept) now.push({ ...v, from: v.midi, stays: v.stays + 1 });
    let left = rest.filter((pc) => !kept.some((v) => mod(v.midi) === pc)).slice(0, 6);
    for (const [v, midi] of hand(above.filter((q) => !kept.includes(q)).slice(0, 5), left.slice(0, 5))) {
      let to = midi;
      if (to < 51) to += 12; else if (to > 81) to -= 12;
      now.push({ id: v.id, bass: false, midi: to, from: v.midi, stays: 1 });
      left = left.filter((pc) => pc !== mod(midi));
    }
    for (const pc of left) { // new parts find room between the others
      const free = [nearest(pc, MIDDLE), nearest(pc, MIDDLE) - 12, nearest(pc, MIDDLE) + 12].filter((m) => m > 50 && m < 82), room = (m: number) => Math.min(9, ...now.filter((v) => !v.bass).map((v) => Math.abs(v.midi - m)));
      const midi = free.sort((p, q) => room(q) - room(p) - (Math.abs(q - MIDDLE) - Math.abs(p - MIDDLE)) * 0.12)[0] ?? nearest(pc, MIDDLE);
      now.push({ id: id++, bass: false, midi, from: null, stays: 1 });
    }
    return (was = now);
  });
}

const list = (l: string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** What the last change of chord did, in plain words, and the name for it when a note has been held for long. */
export function tell(voices: Voice[], key: string): { change: string; pedal: string } {
  const sharps = keyHasSharps(key), name = (m: number) => pitchName(mod(m), sharps), up = [...voices].sort((a, b) => a.midi - b.midi);
  const moved = up.filter((v) => v.from !== null && v.from !== v.midi), held = up.filter((v) => v.from === v.midi), fresh = up.filter((v) => v.from === null);
  const stay = held.some((v) => v.bass) && held.length === 1 ? 'the bass stays' : held.length ? `${list([...new Set(held.map((v) => name(v.midi)))])} ${new Set(held.map((v) => mod(v.midi))).size > 1 ? 'stay' : 'stays'}` : '';
  const way = (v: Voice, one: boolean): string => { const d = v.midi - v.from!; return Math.abs(d) <= 2 ? `step${one ? 's' : ''} ${d > 0 ? 'up' : 'down'}` : d > 0 ? `rise${one ? 's' : ''}` : `drop${one ? 's' : ''}`; };
  const who = (v: Voice): string => (v.bass ? 'the bass' : name(v.from!));
  let does = '';
  if (moved.length === 1) does = `${who(moved[0])} ${way(moved[0], true)} to ${name(moved[0].midi)}`;
  else if (moved.length && moved.length < 4 && new Set(moved.map((v) => way(v, false))).size === 1) { const m = [...moved].sort((a, b) => a.from! - b.from!); does = `${list(m.map(who))} ${way(m[0], false)} to ${list(m.map((v) => name(v.midi)))}`; }
  else if (moved.length) { const b = moved.find((v) => v.bass); does = b ? `the bass ${way(b, true)}, and ${COUNT[moved.length - 1]} other${moved.length > 2 ? 's move' : ' moves'}` : `${COUNT[moved.length]} notes move`; }
  else if (fresh.length && held.length) does = `${list(fresh.map((v) => name(v.midi)))} join${fresh.length > 1 ? '' : 's'}`;
  const s = !held.length && !moved.length ? '' : !held.length ? (does && !does.includes(',') && !does.includes('notes') ? `${does}, and nothing stays` : 'every note moves') : does ? `${does} while ${stay}` : `${stay}, and nothing moves`;
  const long = held.filter((v) => v.stays >= 4).sort((a, b) => b.stays - a.stays)[0];
  return { change: s && `${s[0].toUpperCase()}${s.slice(1)}.`, pedal: long && moved.length ? `${name(long.midi)} has stayed through ${COUNT[long.stays] ?? long.stays} chords. That is a pedal point.` : '' };
}
