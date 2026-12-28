import type { PlannedChord } from './core/conductor';
import { keyName, nameChord, numeral, usesSharps } from './naming';
import type { PlannedChordStep } from './types';

/** The harmony as the screens draw it. Every field comes from the notes that sound. */
export function describeChord(c: PlannedChord, before: PlannedChord | null): PlannedChordStep {
  const sharps = usesSharps(c.tonic, c.scale);
  // without anything playing the bass, the lowest note of the harmony stands in for it
  const bass = c.sounding.includes(c.bass) ? c.bass : c.sounding[0];
  const { symbol, root } = nameChord(bass, c.sounding, sharps);
  const mod = (n: number) => ((n % 12) + 12) % 12;
  // average place on the circle of fifths, seen from the key: sharper is brighter
  const fifths = c.sounding.map((n) => { const f = mod((n - c.tonic) * 7); return f > 6 ? f - 12 : f; });
  const bright = fifths.reduce((a, b) => a + b, 0) / fifths.length;
  let last = 36 + bass + (bass < 4 ? 12 : 0);
  const midi = [last];
  for (const n of c.sounding.filter((x) => x !== bass).sort((a, b) => mod(a - bass) - mod(b - bass))) {
    last += mod(n - last) || 12;
    if (midi.length === 1 && last - midi[0] < 7) last += 12;
    midi.push(last);
  }
  return {
    uid: c.tag ?? `c${c.id}`, key: keyName(c.tonic, c.scale), roman: numeral(root, c.tonic, c.sounding), symbol, short: symbol.replace(/\((?!no3|maj)[^)]*\)/g, ''), notes: [bass, ...c.sounding.filter((n) => n !== bass)], bass,
    elevation: Math.round(Math.max(4, Math.min(96, 50 + bright * 11))), midi, seconds: c.dur,
    isModulation: before !== null && (before.tonic !== c.tonic || before.scale.join() !== c.scale.join()),
  };
}
