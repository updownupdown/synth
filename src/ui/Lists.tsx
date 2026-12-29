import { useRef, useState, type ReactNode } from 'react';
import { endless } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { placeAt, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { Choice } from './Bar';
import { Icon } from './icons';
import { Still } from './Still';
import { lengthText, useSession } from './useSession';

/** One place. A press makes it home. */
function PlaceRow({ x, y, title, sub, onGo }: { x: number; y: number; title: string; sub: string; onGo: () => void }) {
  return <button type="button" className="place" onClick={onGo}><Still x={x} y={y} w={84} h={48} /><span><strong>{title}</strong><small>{sub}</small></span></button>;
}

/** A row that can be deleted. The question lies over the row, so nothing goes at one press. */
function Deletable({ name, onDelete, children }: { name: string; onDelete: () => void; children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="saved" onKeyDown={(e) => { if (asking && e.key === 'Escape') { e.stopPropagation(); setAsking(false); } }}>
      {children}
      <button type="button" className="btn round ghost" aria-label={`Delete ${name}`} onClick={() => setAsking(true)}><Icon name="trash" size={20} /></button>
      {asking && (
        <div className="ask" role="alertdialog" aria-label={`Delete ${name}?`}>
          <span>Delete <strong>{name}</strong>?</span>
          <button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>Keep</button>
          <button type="button" className="btn main" onClick={onDelete}>Delete</button>
        </div>
      )}
    </div>
  );
}

type Tab = 'worlds' | 'songs' | 'custom';
/** Every world and song and the listener's own worlds, to go to. It opens where the music is now. */
export function PlaceList({ onGone, onOwn }: { onGone: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), here = s.route.stops[s.stop], el = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>(() => { const { kind } = placeAt(here.x, here.y); return kind === 'song' ? 'songs' : kind === 'own' ? 'custom' : 'worlds'; });
  const go = (x: number, y: number) => () => { s.setHome(x, y); onGone(); };
  return (
    <div ref={el} className="panel places">
      <div className="places-tabs"><Choice<Tab> label="What to choose from" items={[['worlds', 'Worlds'], ['songs', 'Songs'], ['custom', 'Custom']]} value={tab} onChange={(t) => { setTab(t); el.current?.parentElement?.scrollTo(0, 0); }} /></div>
      {tab === 'worlds' && WORLD_SPOTS.map((w) => <PlaceRow key={w.world.id} x={w.x} y={w.y} title={w.world.name} sub={w.world.subtitle.replace(/ & /g, ' and ')} onGo={go(w.x, w.y)} />)}
      {tab === 'songs' && SONG_SPOTS.map(({ study: t, x, y }) => <PlaceRow key={t.id} x={x} y={y} title={t.title} sub={`${t.artist}, ${t.key}`} onGo={go(x, y)} />)}
      {tab === 'custom' && (
        <>
          {s.own.map((o) => (
            <Deletable key={o.id} name={o.name} onDelete={() => s.removeOwn(o.id)}>
              <PlaceRow x={o.x} y={o.y} title={o.name} sub="Your own world" onGo={go(o.x, o.y)} />
              <button type="button" className="btn round ghost" aria-label={`Change the sound of ${o.name}`} title="Change its sound" onClick={() => onOwn(o.id)}><Icon name="sliders" size={20} /></button>
            </Deletable>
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
  const s = useSession(), day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return (
    <div className="panel">
      <p className="about">{s.saved.length ? 'These are from when an evening had stops. They play with the places and times you gave them.' : 'There are none.'}</p>
      {s.saved.map((e) => (
        <Deletable key={e.id} name={e.name} onDelete={() => s.forget(e.id)}>
          <PlaceRow x={e.route.stops[0].x} y={e.route.stops[0].y} title={e.name} sub={`${endless(e.route) ? 'One place' : `${e.route.stops.length} stops, ${lengthText(e.route.stops.reduce((a, q) => a + q.min, 0))}`}, saved ${day(e.savedAt)}`} onGo={() => { s.load(e.id); onDone(); }} />
        </Deletable>
      ))}
    </div>
  );
}
