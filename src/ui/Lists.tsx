import { useMemo, useState } from 'react';
import { MAX_STOPS } from '../journey/route';
import { MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { Icon } from './icons';
import { Still } from './Still';
import { lengthText, useSession } from './useSession';

/** Every world, movement and song, to add as a stop. */
export function PlaceList({ onAdded }: { onAdded: (id: string) => void }) {
  const s = useSession(), [q, setQ] = useState(''), find = q.trim().toLowerCase(), full = s.route.stops.length >= MAX_STOPS;
  const worlds = useMemo(() => WORLD_SPOTS.filter((w) => !find || `${w.world.name} ${w.world.lineage} ${w.world.recipes.map((r) => r.name).join(' ')}`.toLowerCase().includes(find)), [find]);
  const songs = useMemo(() => SONG_SPOTS.filter(({ study: t }) => !find || `${t.title} ${t.artist} ${t.album} ${t.about}`.toLowerCase().includes(find)), [find]);
  const add = (x: number, y: number) => onAdded(s.addStop(x, y));
  if (full) return <p className="about">An evening holds {MAX_STOPS} stops. Remove one to add another.</p>;
  return (
    <div className="panel">
      <label className="find"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a place, song or artist" aria-label="Find a place, song or artist" /></label>
      {!find && (
        <div className="surprise" role="group" aria-label="Let the app choose">
          <small>Or let the app choose</small>
          <div className="chips">
            {([['near', 'Close by'], ['far', 'Somewhere new'], ['mix', 'A blend']] as const).map(([k, n]) => <button key={k} type="button" className="chip" onClick={() => onAdded(s.quick(k))}>{n}</button>)}
          </div>
        </div>
      )}
      {worlds.length > 0 && <h3>Worlds</h3>}
      {worlds.map((w) => (
        <div key={w.world.id} className="world">
          <button type="button" className="place" onClick={() => add(w.x, w.y)}><Still x={w.x} y={w.y} w={84} h={48} /><span><strong>{w.world.name}</strong><small>{w.world.subtitle.replace(/ & /g, ' and ')}</small></span><Icon name="plus" size={20} /></button>
          <div className="chips">{MOVE_SPOTS.filter((m) => m.world.id === w.world.id && m.index > 0).map((m) => <button key={m.recipe.id} type="button" className="chip" onClick={() => add(m.x, m.y)}>{m.recipe.name}</button>)}</div>
        </div>
      ))}
      {songs.length > 0 && <h3>Close to a song</h3>}
      {songs.map(({ study: t, x, y }) => (
        <button key={t.id} type="button" className="place" onClick={() => add(x, y)}><Still x={x} y={y} w={84} h={48} /><span><strong>{t.title}</strong><small>{t.artist}, {t.key}</small></span><Icon name="plus" size={20} /></button>
      ))}
      {!worlds.length && !songs.length && <p className="about">Nothing here matches “{q.trim()}”.</p>}
    </div>
  );
}

/** Evenings kept on this device. */
export function SavedList({ onDone }: { onDone: () => void }) {
  const s = useSession(), old = useMemo(() => s.oldMixes(), [s]), [name, setName] = useState(''), day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return (
    <div className="panel">
      <form className="find" onSubmit={(e) => { e.preventDefault(); s.save(name.trim() || `Evening of ${day(Date.now())}`); setName(''); }}>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name tonight’s evening" aria-label="Name tonight’s evening" maxLength={60} />
        <button type="submit" className="btn main">Save</button>
      </form>
      {s.saved.map((e) => (
        <div key={e.id} className="saved">
          <button type="button" className="place" onClick={() => { s.load(e.id); onDone(); }}><Still x={e.route.stops[0].x} y={e.route.stops[0].y} w={84} h={48} /><span><strong>{e.name}</strong><small>{e.route.stops.length} stops, {lengthText(e.route.stops.reduce((a, q) => a + q.min, 0))}, saved {day(e.savedAt)}</small></span></button>
          <button type="button" className="btn round" aria-label={`Delete ${e.name}`} onClick={() => s.forget(e.id)}><Icon name="trash" size={20} /></button>
        </div>
      ))}
      {!s.saved.length && <p className="about">Saved evenings keep their stops, times and sound. Opening one replaces tonight’s.</p>}
      {old.length > 0 && <><h3>Mixes from the old version</h3>{old.map((m) => <button key={m.id} type="button" className="line" onClick={() => { s.useOldMix(m.params); onDone(); }}><span>{m.name}</span><small>Use all evening</small></button>)}</>}
    </div>
  );
}
