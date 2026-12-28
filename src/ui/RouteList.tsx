import { useMemo, useRef, useState } from 'react';
import { spotAt } from '../journey/route';
import { soundAt } from '../journey/session';
import { keyAt, keyChange, placeAt, songsAt, type Point } from '../land/places';
import { DRY_VOICES } from '../audio/worlds';
import { Icon } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

/** The evening as a list. A row opens its stop, its picture plays from there, its handle moves it. */
export function RouteList({ onOpen, onAdd, onSaved }: { onOpen: (id: string) => void; onAdd: () => void; onSaved: () => void }) {
  const s = useSession(), { stops } = s.route, now = spotAt(s.route, s.time, false).i, list = useRef<HTMLOListElement>(null), [held, setHeld] = useState<{ from: number; to: number; dy: number } | null>(null), [asking, setAsking] = useState(false);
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
  return (
    <div className="route">
      <ol ref={list}>
        {stops.map((q, i) => {
          const p = placeAt(q.x, q.y), h = held, shift = h && i !== h.from ? (i > h.from && i <= h.to ? -100 : i < h.from && i >= h.to ? 100 : 0) : 0;
          return (
            <li key={q.id} className={`${i === now ? 'now' : ''} ${h?.from === i ? 'held' : ''}`} style={h ? { transform: h.from === i ? `translateY(${h.dy}px)` : `translateY(${shift}%)` } : undefined}>
              <button type="button" className="route-open" onClick={() => onOpen(q.id)} aria-label={`Open stop ${i + 1}, ${p.title}`}>
                <span className="num">{i + 1}</span>
                <span className="route-text">
                  <strong>{p.title}</strong>
                  <small>{q.min} min, {i ? keyChange(keys[i - 1], keys[i]) : keys[i].label}</small>
                </span>
              </button>
              <button type="button" className="route-go" onClick={() => s.go(i)} aria-label={`Play from stop ${i + 1}`}>
                <Still x={q.x} y={q.y} w={84} h={48} />
                <Icon name="play" size={18} fill />
              </button>
              <button type="button" className="grip" aria-label={`Move stop ${i + 1}. Use the up and down arrow keys.`} onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d && stops[i + d]) { e.preventDefault(); s.reorder(i, i + d); } }}>
                <Icon name="grip" size={22} />
              </button>
            </li>
          );
        })}
      </ol>
      {asking ? (
        <div className="ask" role="group" aria-label="Plan a new evening">
          <p>This replaces tonight’s stops. Save them first if you want them back.</p>
          <div className="row">
            <button type="button" className="btn main" onClick={() => { s.newEvening(true); setAsking(false); }}>Stay close by</button>
            <button type="button" className="btn main" onClick={() => { s.newEvening(false); setAsking(false); }}>Go anywhere</button>
          </div>
          <button type="button" className="btn plain" onClick={() => setAsking(false)}>Keep tonight as it is</button>
        </div>
      ) : (
        <div className="row route-foot">
          <button type="button" className="btn" onClick={onAdd}><Icon name="plus" size={18} />Add a stop</button>
          <button type="button" className="btn" onClick={() => setAsking(true)}><Icon name="dice" size={18} />New evening</button>
          <button type="button" className="btn" onClick={onSaved}><Icon name="save" size={18} />Saved</button>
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

/** One stop, opened. */
export function StopCard({ id, onBack, onSound }: { id: string; onBack: () => void; onSound: () => void }) {
  const s = useSession(), i = s.route.stops.findIndex((q) => q.id === id), q = s.route.stops[i];
  if (!q) return null;
  const p = placeAt(q.x, q.y), here = spotAt(s.route, s.time, false).i === i, changed = Object.keys(q.set).length > 0;
  return (
    <div className="card-page">
      <div className="card-head">
        <button type="button" className="btn plain" onClick={onBack}><Icon name="left" size={20} />All stops</button>
        {s.route.stops.length > 1 && <button type="button" className="btn plain" onClick={() => { s.removeStop(id); onBack(); }}><Icon name="trash" size={18} />Remove</button>}
      </div>
      <Still x={q.x} y={q.y} w={380} h={92} className="wide" />
      <div className="card-title">
        <div>
          <h2>{p.title}</h2>
          <p>{p.sub ? `${p.sub}, ` : ''}{keyAt(q.x, q.y).label}</p>
        </div>
        <div className="stepper" role="group" aria-label="Minutes here">
          <button type="button" onClick={() => s.setMinutes(id, q.min - 1)} aria-label="One minute less"><Icon name="minus" size={20} /></button>
          <span>{q.min} min</span>
          <button type="button" onClick={() => s.setMinutes(id, q.min + 1)} aria-label="One minute more"><Icon name="plus" size={20} /></button>
        </div>
      </div>
      <Makeup x={q.x} y={q.y} />
      {here && s.info?.activeStudyId && p.study?.id === s.info.activeStudyId && (
        <div className="chips" role="group" aria-label="Parts of this piece">
          {p.study.sections.map((c, k) => <button key={c.name + k} type="button" className={`chip ${s.info!.activeSectionIdx === k ? 'on' : ''}`} aria-pressed={s.info!.activeSectionIdx === k} onClick={() => s.engine.jumpToStudySection(k)}>{c.name}</button>)}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn main" onClick={() => s.go(i)}>{here && s.playing ? 'Start this stop again' : 'Play from here'}</button>
        <button type="button" className="btn" onClick={() => { if (!here) s.go(i, false); onSound(); }}>{changed ? 'Sound here, changed' : 'Sound here'}</button>
      </div>
    </div>
  );
}

/** A spot on the map that is not a stop yet. */
export function PeekCard({ at, onBack, onAdded }: { at: Point; onBack: () => void; onAdded: (id: string) => void }) {
  const s = useSession(), [x, y] = at, p = placeAt(x, y);
  return (
    <div className="card-page">
      <div className="card-head"><button type="button" className="btn plain" onClick={onBack}><Icon name="left" size={20} />All stops</button></div>
      <Still x={x} y={y} w={380} h={92} className="wide" />
      <div className="card-title"><div><h2>{p.title}</h2><p>{p.sub ? `${p.sub}, ` : ''}{keyAt(x, y).label}</p></div></div>
      <Makeup x={x} y={y} />
      <div className="row">
        <button type="button" className="btn main" onClick={() => { const i = spotAt(s.route, s.time, false).i; const id = s.addStop(x, y, i); s.go(i + 1); onAdded(id); }}>Play here now</button>
        <button type="button" className="btn" onClick={() => onAdded(s.addStop(x, y))}>Add to the end</button>
      </div>
    </div>
  );
}
