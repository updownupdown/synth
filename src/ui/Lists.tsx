import { useRef, useState } from 'react';
import { endless } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { MOVE_SPOTS, placeAt, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { Choice } from './Bar';
import { Icon } from './icons';
import { Still } from './Still';
import { lengthText, useSession } from './useSession';

/** One place. A press makes it home. */
function PlaceRow({ x, y, title, sub, onGo }: { x: number; y: number; title: string; sub: string; onGo: (x: number, y: number) => void }) {
  return <button type="button" className="place" onClick={() => onGo(x, y)}><Still x={x} y={y} w={84} h={48} /><span><strong>{title}</strong><small>{sub}</small></span></button>;
}

type Tab = 'worlds' | 'songs' | 'custom';
/** Every world and song and the listener's own worlds, to go to. It opens where the music is now. */
export function PlaceList({ onGone, onOwn }: { onGone: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), here = s.route.stops[s.stop], el = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>(() => { const { kind } = placeAt(here.x, here.y); return kind === 'song' ? 'songs' : kind === 'own' ? 'custom' : 'worlds'; });
  const go = (x: number, y: number) => { s.setHome(x, y); onGone(); };
  return (
    <div ref={el} className="panel places">
      <div className="places-tabs"><Choice<Tab> label="What to choose from" items={[['worlds', 'Worlds'], ['songs', 'Songs'], ['custom', 'Custom']]} value={tab} onChange={(t) => { setTab(t); el.current?.parentElement?.scrollTo(0, 0); }} /></div>
      {tab === 'worlds' && WORLD_SPOTS.map((w) => (
        <div key={w.world.id} className="world">
          <PlaceRow x={w.x} y={w.y} title={w.world.name} sub={w.world.subtitle.replace(/ & /g, ' and ')} onGo={go} />
          <div className="chips">{MOVE_SPOTS.filter((m) => m.world.id === w.world.id && m.index > 0).map((m) => <button key={m.recipe.id} type="button" className="chip" onClick={() => go(m.x, m.y)}>{m.recipe.name}</button>)}</div>
        </div>
      ))}
      {tab === 'songs' && SONG_SPOTS.map(({ study: t, x, y }) => <PlaceRow key={t.id} x={x} y={y} title={t.title} sub={`${t.artist}, ${t.key}`} onGo={go} />)}
      {tab === 'custom' && (
        <>
          {s.own.map((o) => (
            <div key={o.id} className="world">
              <PlaceRow x={o.x} y={o.y} title={o.name} sub="Your own world" onGo={go} />
              <div className="chips"><button type="button" className="chip" onClick={() => onOwn(o.id)}><Icon name="sliders" size={16} />Change its sound</button></div>
            </div>
          ))}
          <p className="about">{s.own.length < MAX_OWN ? 'A world of your own starts as a copy of the place you’re at. Then you set its instruments and its room.' : `There is room for ${MAX_OWN} worlds of your own. Delete one to make another.`}</p>
          {s.own.length < MAX_OWN && <button type="button" className="btn main" onClick={() => { const o = s.makeOwn(here.x, here.y); if (o) onOwn(o.id); }}><Icon name="plus" size={20} />Make one from here</button>}
        </>
      )}
    </div>
  );
}

/** Evenings of stops, from when the app had them. They play as they were. */
export function SavedList({ onDone }: { onDone: () => void }) {
  const s = useSession(), [asking, setAsking] = useState(''), day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return (
    <div className="panel">
      <p className="about">{s.saved.length ? 'These are from when an evening had stops. They play with the places and times you gave them.' : 'There are none.'}</p>
      {s.saved.map((e) => (
        <div key={e.id} className="saved">
          <button type="button" className="place" onClick={() => { s.load(e.id); onDone(); }}><Still x={e.route.stops[0].x} y={e.route.stops[0].y} w={84} h={48} /><span><strong>{e.name}</strong><small>{endless(e.route) ? 'One place' : `${e.route.stops.length} stops, ${lengthText(e.route.stops.reduce((a, q) => a + q.min, 0))}`}, saved {day(e.savedAt)}</small></span></button>
          {asking === e.id ? <button type="button" className="btn main" onClick={() => { s.forget(e.id); setAsking(''); }}>Delete</button> : <button type="button" className="btn round" aria-label={`Delete ${e.name}`} onClick={() => setAsking(e.id)}><Icon name="trash" size={20} /></button>}
        </div>
      ))}
    </div>
  );
}
