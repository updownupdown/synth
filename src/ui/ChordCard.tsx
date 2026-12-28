import { useMemo } from 'react';
import { explainChordTheory } from '../audio/theory';
import { pitchName } from '../audio/naming';
import { keyHasSharps } from '../land/score';
import { Icon } from './icons';
import { useSession } from './useSession';

/** What sounds now, in words, and what comes next. */
export function ChordCard({ onClose }: { onClose: () => void }) {
  const s = useSession(), now = s.chord()?.step, next = s.coming(5), t = useMemo(() => (now ? explainChordTheory(now.symbol, now.midi) : null), [now?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now || !t) return null;
  const sharps = keyHasSharps(now.key);
  return (
    <div className="chord-card" role="dialog" aria-label={`About ${now.symbol}`}>
      <div className="card-head"><h2>{now.symbol}</h2><button type="button" className="btn round" onClick={onClose} aria-label="Close"><Icon name="close" size={20} /></button></div>
      <p>{t.qualityName} in {now.key}. Notes: {now.notes.map((n) => pitchName(n, sharps)).join(', ')}.</p>
      <p>{t.whyItSounds}</p>
      <p>The small worlds around the moon are its notes. Those on the circle belong to the home chord, and the others are as far out as they are from home. The moon itself is full on the home chord.</p>
      <h3>Coming up</h3>
      <div className="chips">
        {next.map((c) => <button key={c.uid} type="button" className="chip" onClick={() => s.visit(c.at + 0.05)} aria-label={`Go to ${c.symbol} now`}>{c.step.short ?? c.symbol}</button>)}
        <button type="button" className="chip" onClick={() => s.reseed()}><Icon name="dice" size={16} />Other chords</button>
      </div>
    </div>
  );
}
