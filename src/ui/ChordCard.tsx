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
      <p>The twelve notes circle the moon, and the ones in this chord come close and light up. Golden notes are the home chord, with the home note on top. The moon is full at home and thins as the music moves away.</p>
      <p>Each hill is a group of instruments, from the bass in front to the high sounds at the back. It rises and sinks with how loud they are, and lies flat where they are silent.</p>
      <p>The planet is the room the music sounds in: the bigger it is, the bigger the room, the wider its rings, the longer the echo, and the more small stars wink around it, the more the sound shimmers.</p>
      <h3>Coming up</h3>
      <div className="chips">
        {next.map((c) => <button key={c.uid} type="button" className="chip" onClick={() => s.visit(c.at + 0.05)} aria-label={`Go to ${c.symbol} now`}>{c.step.short ?? c.symbol}</button>)}
        <button type="button" className="chip" onClick={() => s.reseed()}><Icon name="swap" size={16} />Other chords</button>
      </div>
    </div>
  );
}
