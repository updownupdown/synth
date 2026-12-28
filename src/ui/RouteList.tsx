import { useMemo, useRef, useState } from 'react';
import { MAX_STOPS, MAX_STRAY } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { soundAt } from '../journey/sound';
import { keyAt, placeAt, songsAt, type Point } from '../land/places';
import { DRY_VOICES } from '../audio/worlds';
import { Bar, Choice } from './Bar';
import { Icon } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

/** The evening as a list. Each row has a handle to move it, a button to play it and one to remove it. The rest of the row opens its options. */
export function RouteList({ onOpen, onAdd, onSaved }: { onOpen: (id: string) => void; onAdd: () => void; onSaved: () => void }) {
  const s = useSession(), { stops } = s.route, now = s.stop, list = useRef<HTMLOListElement>(null), [held, setHeld] = useState<{ from: number; to: number; dy: number } | null>(null), [asking, setAsking] = useState(false);
  const grab = useRef<{ i: number; y: number; h: number } | null>(null);
  const down = (e: React.PointerEvent, i: number) => {
    if (e.button) return;
    grab.current = { i, y: e.clientY, h: list.current!.children[0].getBoundingClientRect().height };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setHeld({ from: i, to: i, dy: 0 });
  };
  const move = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const dy = e.clientY - g.y;
    setHeld({ from: g.i, to: Math.max(0, Math.min(stops.length - 1, g.i + Math.round(dy / g.h))), dy });
  };
  const up = () => { const h = held; grab.current = null; setHeld(null); if (h && h.to !== h.from) s.reorder(h.from, h.to); };
  const keys = useMemo(() => stops.map((q) => keyAt(q.x, q.y)), [stops]);
  const full = stops.length >= MAX_STOPS;
  return (
    <div className="route">
      <ol ref={list}>
        {stops.map((q, i) => {
          const p = placeAt(q.x, q.y), h = held, shift = h && i !== h.from ? (i > h.from && i <= h.to ? -100 : i < h.from && i >= h.to ? 100 : 0) : 0;
          return (
            <li key={q.id} id={`stop-${q.id}`} className={`${i === now ? 'now' : i < now ? 'past' : ''} ${h?.from === i ? 'held' : ''}`} style={h ? { transform: h.from === i ? `translateY(${h.dy}px)` : `translateY(${shift}%)` } : undefined}>
              <button type="button" className="grip" title="Drag to move" aria-label={`Move ${p.title}. Use the up and down arrow keys.`} onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d && stops[i + d]) { e.preventDefault(); s.reorder(i, i + d); } }}>
                <Icon name="grip" size={20} />
              </button>
              <button type="button" className="route-open" onClick={() => onOpen(q.id)} aria-label={`Options for ${p.title}, stop ${i + 1}`}>
                <Still x={q.x} y={q.y} w={64} h={44} />
                <span className="route-text">
                  <strong>{p.title}</strong>
                  <small>{s.endless ? 'Endless' : `${q.min} min`}, {keys[i].label}</small>
                </span>
              </button>
              <button type="button" className="route-act" title="Play from here" onClick={() => s.go(i)} aria-label={`Play ${p.title} now`}><Icon name="play" size={20} fill /></button>
              <button type="button" className="route-act dim" title="Remove" disabled={stops.length < 2} onClick={() => s.removeStop(q.id)} aria-label={`Remove ${p.title}`}><Icon name="trash" size={20} /></button>
            </li>
          );
        })}
      </ol>
      {s.removed && (
        <div className="undo" role="status"><span>Removed {placeAt(s.removed.stop.x, s.removed.stop.y).title}</span><button type="button" className="btn" onClick={() => s.putBack()}>Undo</button></div>
      )}
      {full ? <p className="about full">An evening holds {MAX_STOPS} stops. Remove one to add another.</p> : (
        <button type="button" className="btn main add" onClick={onAdd}><Icon name="plus" size={22} />Add a stop</button>
      )}
      {s.endless ? <div className="alone"><StrayBar id={stops[0].id} /><p className="about">The music stays here for as long as you like{stops[0].stray < 10 ? '' : ', strays inside the ring on the map and comes back'}. Add a stop to make it a journey.</p></div> : <div className="after"><small>After the last stop</small><Choice label="After the last stop" items={[['loop', 'Start again'], ['fade', 'Fade out']]} value={s.prefs.fade ? 'fade' : 'loop'} onChange={(v) => s.setPrefs({ fade: v === 'fade' })} /></div>}
      {s.endless && s.aside && <button type="button" className="line back" onClick={() => s.resume()}><Icon name="left" size={18} /><span>Back to your journey</span><small>{s.aside.stops.length} stops</small></button>}
      {asking ? (
        <div className="ask" ref={(el) => el?.scrollIntoView({ block: 'end' })} role="group" aria-label="Plan a new evening">
          <p>This replaces tonight’s stops. Save them first if you want them back.</p>
          <div className="row">
            <button type="button" className="btn main" onClick={() => { s.newEvening(true); setAsking(false); }}>Stay close by</button>
            <button type="button" className="btn main" onClick={() => { s.newEvening(false); setAsking(false); }}>Go anywhere</button>
          </div>
          <button type="button" className="btn plain" onClick={() => setAsking(false)}>Keep tonight as it is</button>
        </div>
      ) : (
        <div className="route-foot">
          <button type="button" className="btn plain" onClick={() => setAsking(true)}><Icon name="dice" size={16} />New evening</button>
          <button type="button" className="btn plain" onClick={onSaved}><Icon name="save" size={16} />Saved evenings</button>
        </div>
      )}
    </div>
  );
}

const loudest = (x: number, y: number) => { const p = soundAt(x, y); return DRY_VOICES.map((v) => ({ v, n: p[v.key] })).sort((a, b) => b.n - a.n).slice(0, 3).filter((q) => q.n > 0.05); };
function Makeup({ x, y }: { x: number; y: number }) {
  const songs = songsAt(x, y), p = placeAt(x, y);
  return (
    <>
      <div className="makeup">{loudest(x, y).map(({ v, n }) => <span key={v.key} style={{ '--c': v.color, '--v': `${Math.round(n * 100)}%` } as React.CSSProperties}>{v.short}</span>)}</div>
      {p.study ? <p className="about">{p.study.about}</p> : <p className="about">Between {songs.slice(0, 2).map((q) => q.title).join(' and ')}.</p>}
    </>
  );
}

/** How far the music may stray, in words that need no scale. */
const strayText = (v: number): string => (v < 10 ? 'Stays put' : v < 50 ? 'A little' : v < 95 ? 'Nearby' : 'Far');
export function StrayBar({ id }: { id: string }) {
  const s = useSession(), q = s.route.stops.find((k) => k.id === id);
  return q ? <Bar label="Stray" color="#f3d79c" value={q.stray} min={0} max={MAX_STRAY} step={2} show={strayText} onChange={(v) => s.setStray(id, v, false)} onDone={() => s.setStray(id, s.route.stops.find((k) => k.id === id)!.stray)} /> : null;
}

/** One stop, opened. */
export function StopCard({ id, onBack, onOwn }: { id: string; onBack: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), i = s.route.stops.findIndex((q) => q.id === id), q = s.route.stops[i];
  if (!q) return null;
  const p = placeAt(q.x, q.y), here = s.stop === i, part = here && p.study ? s.part(i, p.study.sections) : -1;
  return (
    <div className="card-page">
      <div className="card-head">
        <button type="button" className="btn plain" onClick={onBack}><Icon name="left" size={20} />{s.endless ? 'Back' : 'All stops'}</button>
        {s.route.stops.length > 1 && <button type="button" className="btn plain" onClick={() => { s.removeStop(id); onBack(); }}><Icon name="trash" size={18} />Remove</button>}
      </div>
      <Still x={q.x} y={q.y} w={380} h={92} className="wide" />
      <div className="card-title">
        <div>
          <h2>{p.title}</h2>
          <p>{p.sub ? `${p.sub}, ` : ''}{keyAt(q.x, q.y).label}</p>
        </div>
        {!s.endless && <div className="stepper" role="group" aria-label="Minutes here">
          <button type="button" onClick={() => s.setMinutes(id, q.min - 1)} aria-label="One minute less"><Icon name="minus" size={20} /></button>
          <span>{q.min} min</span>
          <button type="button" onClick={() => s.setMinutes(id, q.min + 1)} aria-label="One minute more"><Icon name="plus" size={20} /></button>
        </div>}
      </div>
      <StrayBar id={id} />
      <p className="about">{q.stray < 10 ? 'The music stays right here.' : 'The music wanders inside the ring on the map and keeps coming back.'}</p>
      <div className="row">
        <button type="button" className="btn main" onClick={() => s.go(i)}>{here && s.playing ? 'Start it again' : 'Play from here'}</button>
        {!s.endless && <button type="button" className="btn" onClick={() => { s.stay(q.x, q.y); onBack(); }}>Stay only here</button>}
      </div>
      <Makeup x={q.x} y={q.y} />
      {here && p.study && p.study.sections.length > 1 && q.stray < 10 && (
        <div className="chips" role="group" aria-label="Parts of this piece">
          {p.study.sections.map((c, k) => <button key={c.name + k} type="button" className={`chip ${part === k ? 'on' : ''}`} aria-pressed={part === k} onClick={() => s.goPart(i, p.study!.sections, k)}>{c.name}</button>)}
        </div>
      )}
      <Mine x={q.x} y={q.y} stop={id} onOwn={onOwn} />
    </div>
  );
}

/** The way to a world of one's own: opens it, or makes one from this place. */
function Mine({ x, y, stop, onOwn }: { x: number; y: number; stop?: string; onOwn: (id: string) => void }) {
  const s = useSession(), own = placeAt(x, y).own;
  if (!own && s.own.length >= MAX_OWN) return null;
  return <button type="button" className="btn" onClick={() => { const o = own ?? s.makeOwn(x, y, stop); if (o) onOwn(o.id); }}><Icon name="sliders" size={18} />{own ? 'Change its sound' : 'Make my own version'}</button>;
}

/** A spot on the map that is not a stop yet. */
export function PeekCard({ at, onBack, onAdded, onOwn }: { at: Point; onBack: () => void; onAdded: (id: string) => void; onOwn: (id: string) => void }) {
  const s = useSession(), [x, y] = at, p = placeAt(x, y), full = s.route.stops.length >= MAX_STOPS;
  return (
    <div className="card-page">
      <div className="card-head"><button type="button" className="btn plain" onClick={onBack}><Icon name="left" size={20} />Back</button></div>
      <Still x={x} y={y} w={380} h={92} className="wide" />
      <div className="card-title"><div><h2>{p.title}</h2><p>{p.sub ? `${p.sub}, ` : ''}{keyAt(x, y).label}</p></div></div>
      <div className="row">
        <button type="button" className="btn main" onClick={() => onAdded(s.stay(x, y))}><Icon name="play" size={18} fill />Stay here</button>
        {!full && <button type="button" className="btn" onClick={() => onAdded(s.addStop(x, y))}><Icon name="plus" size={18} />Add as a stop</button>}
      </div>
      <Makeup x={x} y={y} />
      <Mine x={x} y={y} onOwn={onOwn} />
    </div>
  );
}
