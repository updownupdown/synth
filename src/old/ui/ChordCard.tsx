import { useMemo } from 'react';
import { explainChordTheory } from '../../audio/theory';
import { pitchName } from '../../audio/naming';
import { keyHasSharps } from '../land/score';
import { Icon } from './icons';
import { useSession } from './useSession';

/** What sounds now, in words, and what comes next. */
export function ChordCard({ onClose }: { onClose: () => void }) {
  const s = useSession(), [now, ...next] = s.info?.progression ?? [], t = useMemo(() => (now ? explainChordTheory(now.symbol, now.midi) : null), [now?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now || !t) return null;
  const sharps = keyHasSharps(now.key);
  return (
    <div className="chord-card" role="dialog" aria-label={`About ${now.symbol}`}>
      <div className="card-head"><h2>{now.symbol}</h2><button type="button" className="btn round" onClick={onClose} aria-label="Close"><Icon name="close" size={20} /></button></div>
      <p>{t.qualityName} in {now.key}. Notes: {now.notes.map((n) => pitchName(n, sharps)).join(', ')}.</p>
      <p>{t.whyItSounds}</p>
      <h3>Coming up</h3>
      <div className="chips">
        {next.slice(0, 5).map((c, i) => <button key={c.uid} type="button" className="chip" onClick={() => s.engine.jumpToPlannedStep(i + 1)} disabled={!s.playing} aria-label={`Go to ${c.symbol} now`}>{c.symbol}</button>)}
        <button type="button" className="chip" onClick={() => s.engine.regenerateProgression()}><Icon name="dice" size={16} />Other chords</button>
      </div>
    </div>
  );
}
