import { useMemo } from 'react';
import { explainChordTheory } from '../audio/theory';
import { Icon } from './icons';
import { PartsView } from './PartsView';
import { useSession } from './useSession';

const AWAY = ['the home chord', 'one step from home', 'two steps from home', 'three steps from home', 'four steps from home', 'five steps from home', 'as far from home as it gets'];

/** What sounds now, in words, how its notes move, and what comes next. */
export function ChordCard({ onClose }: { onClose: () => void }) {
  const s = useSession(), chord = s.chord(), now = chord?.step, next = s.coming(5), t = useMemo(() => (now ? explainChordTheory(now.symbol, now.midi) : null), [now?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!chord || !now || !t) return null;
  const idea = s.land.score.idea(s.clock()), [root, ...kind] = t.qualityName.split(' ');
  return (
    <div className="land-card" role="dialog" aria-label={`About ${now.symbol}`}>
      <div className="card-head"><h2>{now.symbol}</h2><button type="button" className="btn round ghost" onClick={onClose} aria-label="Close"><Icon name="close" size={20} /></button></div>
      <PartsView />
      <p className="idea" key={idea?.at}>{idea && <><strong>{idea.term}:</strong> {idea.says}</>}</p>
      <div className="chips">
        {next.map((c) => <button key={c.uid} type="button" className="chip" onClick={() => s.visit(c.at + 0.05)} aria-label={`Go to ${c.symbol} now`}>{c.step.short ?? c.symbol}</button>)}
        <button type="button" className="chip" onClick={() => s.reseed()}><Icon name="swap" size={16} />Other chords</button>
      </div>
      <details>
        <summary>More about it</summary>
        <p>{root} {kind.join(' ').toLowerCase()}, {AWAY[chord.away]}. {t.whyItSounds}</p>
        <p>In the picture a held note runs flat, and one that moves steps up or down in a brighter line. Their octaves are tidied so you can follow them.</p>
        <p>A full golden letter is a note of the home chord, here and around the moon. An outlined one is not. The moon is full at home, and its shadow grows as the music moves away. Its light comes from above in a major chord, from below in a minor one, from the right in an open one, and from the left when the chord is tense. A small light over the hills shows where the chord will change, golden where it comes home.</p>
      </details>
    </div>
  );
}

const sized = (v: number, words: string[]): string => words[v < 0.05 ? 0 : 1 + Math.min(words.length - 2, Math.floor(v * (words.length - 1)))];
/** The room the music sounds in. */
export function SpaceCard({ onClose }: { onClose: () => void }) {
  const s = useSession(), t = s.clock(), r = s.land.players.room(t), q = s.land.players.space(t);
  const rows: Array<[string, number, string]> = [
    ['Size', r.big, sized(r.big, ['Small room', 'Small room', 'Room', 'Hall', 'Large hall', 'Cathedral'])], ['Echo', r.long, `${q.decay < 10 ? q.decay.toFixed(1) : Math.round(q.decay)} seconds`],
    ['Shimmer', r.shine, sized(r.shine, ['None', 'A little', 'Some', 'A lot'])], ['Depth', r.much, sized(r.much, ['Dry', 'Close', 'Set back', 'Deep in the room'])],
  ];
  return (
    <div className="land-card" role="dialog" aria-label="The space">
      <div className="card-head"><h2>{rows[0][2]}</h2><button type="button" className="btn round ghost" onClick={onClose} aria-label="Close"><Icon name="close" size={20} /></button></div>
      <p>The space this place sounds in. It stays the same until the music moves on.</p>
      <dl className="meters">{rows.map(([name, v, words]) => <div key={name}><dt>{name}</dt><dd>{words}</dd><i style={{ '--v': `${Math.round(Math.max(0.02, v) * 100)}%` } as React.CSSProperties} /></div>)}</dl>
      <p className="about">The sky shows it too. Low clouds grow with the size, and thin high clouds come with shimmer.</p>
    </div>
  );
}
