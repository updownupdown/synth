import { useMemo, useState } from 'react';
import { endless } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { Icon } from './icons';
import { Still } from './Still';
import { lengthText, useSession } from './useSession';

/** One place. A press makes it home. */
function PlaceRow({ x, y, title, sub, onGo }: { x: number; y: number; title: string; sub: string; onGo: (x: number, y: number) => void }) {
  return <button type="button" className="place" onClick={() => onGo(x, y)}><Still x={x} y={y} w={84} h={48} /><span><strong>{title}</strong><small>{sub}</small></span></button>;
}

/** Every world, movement and song, to go to. */
export function PlaceList({ onGone, onOwn }: { onGone: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), [q, setQ] = useState(''), find = q.trim().toLowerCase();
  const worlds = useMemo(() => WORLD_SPOTS.filter((w) => !find || `${w.world.name} ${w.world.lineage} ${w.world.recipes.map((r) => r.name).join(' ')}`.toLowerCase().includes(find)), [find]);
  const songs = useMemo(() => SONG_SPOTS.filter(({ study: t }) => !find || `${t.title} ${t.artist} ${t.album} ${t.about}`.toLowerCase().includes(find)), [find]);
  const go = (x: number, y: number) => { s.setHome(x, y); onGone(); };
  const mine = s.own.filter((o) => !find || o.name.toLowerCase().includes(find));
  return (
    <div className="panel">
      <label className="find"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a place, song or artist" aria-label="Find a place, song or artist" /></label>
      <p className="about">Press a place to make it home. The music goes there.</p>
      {(mine.length > 0 || !find) && <h3>Your own worlds</h3>}
      {mine.map((o) => (
        <div key={o.id} className="world">
          <PlaceRow x={o.x} y={o.y} title={o.name} sub="Your own world" onGo={go} />
          <div className="chips"><button type="button" className="chip" onClick={() => onOwn(o.id)}><Icon name="sliders" size={16} />Change its sound</button></div>
        </div>
      ))}
      {!find && s.own.length < MAX_OWN && <button type="button" className="line" onClick={() => { const p = s.route.stops[s.stop], o = s.makeOwn(p.x, p.y); if (o) onOwn(o.id); }}><Icon name="plus" size={20} /><span>Make a world of your own</span><small>From here</small></button>}
      {worlds.length > 0 && <h3>Worlds</h3>}
      {worlds.map((w) => (
        <div key={w.world.id} className="world">
          <PlaceRow x={w.x} y={w.y} title={w.world.name} sub={w.world.subtitle.replace(/ & /g, ' and ')} onGo={go} />
          <div className="chips">{MOVE_SPOTS.filter((m) => m.world.id === w.world.id && m.index > 0).map((m) => <button key={m.recipe.id} type="button" className="chip" onClick={() => go(m.x, m.y)}>{m.recipe.name}</button>)}</div>
        </div>
      ))}
      {songs.length > 0 && <h3>Close to a song</h3>}
      {songs.map(({ study: t, x, y }) => (
        <PlaceRow key={t.id} x={x} y={y} title={t.title} sub={`${t.artist}, ${t.key}`} onGo={go} />
      ))}
      {!worlds.length && !songs.length && !mine.length && <p className="about">Nothing here matches “{q.trim()}”.</p>}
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
