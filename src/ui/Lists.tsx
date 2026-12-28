import { useMemo, useState } from 'react';
import { endless, MAX_STOPS } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { Icon } from './icons';
import { Still } from './Still';
import { lengthText, useSession } from './useSession';

/** One place: a press on it adds it, and the button at its end plays nothing but it. */
function PlaceRow({ x, y, title, sub, onAdd, onStay }: { x: number; y: number; title: string; sub: string; onAdd: () => void; onStay: () => void }) {
  return (
    <div className="saved">
      <button type="button" className="place" onClick={onAdd} aria-label={`Add ${title} as a stop`}><Still x={x} y={y} w={84} h={48} /><span><strong>{title}</strong><small>{sub}</small></span><Icon name="plus" size={20} /></button>
      <button type="button" className="btn stay" onClick={onStay} aria-label={`Stay at ${title}`}><Icon name="play" size={16} fill />Stay</button>
    </div>
  );
}

/** Every world, movement and song, to add as a stop or to stay at. */
export function PlaceList({ onAdded, onStay, onOwn }: { onAdded: (id: string) => void; onStay: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), [q, setQ] = useState(''), find = q.trim().toLowerCase(), full = s.route.stops.length >= MAX_STOPS;
  const worlds = useMemo(() => WORLD_SPOTS.filter((w) => !find || `${w.world.name} ${w.world.lineage} ${w.world.recipes.map((r) => r.name).join(' ')}`.toLowerCase().includes(find)), [find]);
  const songs = useMemo(() => SONG_SPOTS.filter(({ study: t }) => !find || `${t.title} ${t.artist} ${t.album} ${t.about}`.toLowerCase().includes(find)), [find]);
  const add = (x: number, y: number) => { if (!full) onAdded(s.addStop(x, y)); }, stay = (x: number, y: number) => { s.stay(x, y); onStay(); };
  const mine = s.own.filter((o) => !find || o.name.toLowerCase().includes(find));
  return (
    <div className="panel">
      <label className="find"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a place, song or artist" aria-label="Find a place, song or artist" /></label>
      <p className="about">{full ? `An evening holds ${MAX_STOPS} stops, so remove one to add another.` : 'Press a place to add it as a stop.'} Stay plays only that place, for as long as you like.</p>
      {!find && !full && (
        <div className="surprise" role="group" aria-label="Let the app choose">
          <small>Or let the app choose</small>
          <div className="chips">
            {([['near', 'Close by'], ['far', 'Somewhere new'], ['mix', 'A blend']] as const).map(([k, n]) => <button key={k} type="button" className="chip" onClick={() => onAdded(s.quick(k))}>{n}</button>)}
          </div>
        </div>
      )}
      {(mine.length > 0 || !find) && <h3>Your own worlds</h3>}
      {mine.map((o) => (
        <div key={o.id} className="world">
          <PlaceRow x={o.x} y={o.y} title={o.name} sub="Your own world" onAdd={() => add(o.x, o.y)} onStay={() => stay(o.x, o.y)} />
          <div className="chips"><button type="button" className="chip" onClick={() => onOwn(o.id)}><Icon name="sliders" size={16} />Change its sound</button></div>
        </div>
      ))}
      {!find && s.own.length < MAX_OWN && <button type="button" className="line" onClick={() => { const p = s.route.stops[s.stop], o = s.makeOwn(p.x, p.y); if (o) onOwn(o.id); }}><Icon name="plus" size={20} /><span>Make a world of your own</span><small>Starts as a copy of where you are</small></button>}
      {worlds.length > 0 && <h3>Worlds</h3>}
      {worlds.map((w) => (
        <div key={w.world.id} className="world">
          <PlaceRow x={w.x} y={w.y} title={w.world.name} sub={w.world.subtitle.replace(/ & /g, ' and ')} onAdd={() => add(w.x, w.y)} onStay={() => stay(w.x, w.y)} />
          <div className="chips">{MOVE_SPOTS.filter((m) => m.world.id === w.world.id && m.index > 0).map((m) => <button key={m.recipe.id} type="button" className="chip" onClick={() => add(m.x, m.y)}>{m.recipe.name}</button>)}</div>
        </div>
      ))}
      {songs.length > 0 && <h3>Close to a song</h3>}
      {songs.map(({ study: t, x, y }) => (
        <PlaceRow key={t.id} x={x} y={y} title={t.title} sub={`${t.artist}, ${t.key}`} onAdd={() => add(x, y)} onStay={() => stay(x, y)} />
      ))}
      {!worlds.length && !songs.length && !mine.length && <p className="about">Nothing here matches “{q.trim()}”.</p>}
    </div>
  );
}

/** Evenings kept on this device. */
export function SavedList({ onDone }: { onDone: () => void }) {
  const s = useSession(), [name, setName] = useState(''), day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return (
    <div className="panel">
      <form className="find" onSubmit={(e) => { e.preventDefault(); s.save(name.trim() || `Evening of ${day(Date.now())}`); setName(''); }}>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name tonight’s evening" aria-label="Name tonight’s evening" maxLength={60} />
        <button type="submit" className="btn main">Save</button>
      </form>
      {s.saved.map((e) => (
        <div key={e.id} className="saved">
          <button type="button" className="place" onClick={() => { s.load(e.id); onDone(); }}><Still x={e.route.stops[0].x} y={e.route.stops[0].y} w={84} h={48} /><span><strong>{e.name}</strong><small>{endless(e.route) ? 'One place' : `${e.route.stops.length} stops, ${lengthText(e.route.stops.reduce((a, q) => a + q.min, 0))}`}, saved {day(e.savedAt)}</small></span></button>
          <button type="button" className="btn round" aria-label={`Delete ${e.name}`} onClick={() => s.forget(e.id)}><Icon name="trash" size={20} /></button>
        </div>
      ))}
      {!s.saved.length && <p className="about">Saved evenings keep their stops and times. Opening one replaces tonight’s.</p>}
    </div>
  );
}
