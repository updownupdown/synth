import { useEffect, useRef, useState } from 'react';
import type { SongStudyDef } from '../audio/studies';
import { SINGLE_VOICES } from '../audio/worlds';
import { STILL } from '../journey/route';
import { piecesOf } from '../journey/pieces';
import { soundAt } from '../journey/sound';
import { keyAt, MOVE_SPOTS, placeAt, songsAt, type Point } from '../land/places';
import { Choice } from './Bar';
import { Icon, VOICE_ICON } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

const inText = (sec: number): string => { const m = Math.max(1, Math.round(sec / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
const farText = (far: number): string => (far < STILL ? 'Stays here' : far < 0.75 ? 'Close by' : 'Far and wide');

/** What a spot is made of, in words. */
const made = (x: number, y: number): string => { const l = songsAt(x, y).slice(0, 2).map((q) => q.title); return l.length > 1 ? `Between ${l.join(' and ')}.` : `Made from ${l[0]}.`; };
/**
 * How far the music may wander: one wide slider for a thumb, on the map below the land. It moves with a sideways finger from
 * anywhere on it. The ring on the map follows at once; the music follows when the finger lifts.
 */
export function FarSlider() {
  const s = useSession(), el = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number; from: number; on: boolean } | null>(null), v = s.far, KNOB = 18;
  const at = (x: number) => { const b = el.current!.getBoundingClientRect(); return (x - b.left - KNOB) / (b.width - 2 * KNOB); };
  const set = (f: number, done: boolean) => s.setFar(Math.round(Math.max(0, Math.min(1, f)) * 100) / 100, done);
  return (
    <div className="far">
      <span aria-hidden="true">Wander radius</span>
      <div ref={el} className="far-line" style={{ '--v': v } as React.CSSProperties} role="slider" tabIndex={0} aria-label="Wander radius" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={farText(v)}
        onPointerDown={(e) => {
          if (e.button) return;
          const mouse = e.pointerType === 'mouse', f = at(e.clientX);
          // a mouse takes the knob where it is, or brings it to where it presses
          const hold = Math.abs(f - v) * e.currentTarget.clientWidth < KNOB;
          grab.current = { x: e.clientX, y: e.clientY, from: mouse && !hold ? f : v, on: mouse };
          if (mouse) { e.currentTarget.setPointerCapture(e.pointerId); if (!hold) set(f, false); }
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          if (!g.on) { if (Math.abs(e.clientX - g.x) < 6) return; g.on = true; g.x = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); return; }
          set(g.from + (e.clientX - g.x) / (e.currentTarget.clientWidth - 2 * KNOB), false);
        }}
        onPointerUp={(e) => { const g = grab.current; grab.current = null; if (!g) return; if (g.on) s.setFar(s.far); else if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) set(at(e.clientX), true); }}
        onPointerCancel={() => { const g = grab.current; grab.current = null; if (g?.on) s.setFar(s.far); }}
        onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 4, PageDown: -4 }[e.key], to = d ? v + d * STILL : e.key === 'Home' ? 0 : e.key === 'End' ? 1 : null; if (to !== null) { e.preventDefault(); set(to, true); } }}>
        <i /><em />
      </div>
    </div>
  );
}

/** Where the music is, and what comes next. */
export function HomePanel({ onTune }: { onTune: (save?: boolean) => void }) {
  const s = useSession(), q = s.route.stops[s.stop], p = placeAt(q.x, q.y), next = s.next(s.kept ? 12 : 3), [open, setOpen] = useState(false), home = !s.kept && s.stop === 0;
  // a new home shows from its top
  const el = useRef<HTMLDivElement>(null), where = s.kept?.id ?? s.home.id;
  useEffect(() => { el.current?.parentElement?.scrollTo(0, 0); }, [where]);
  return (
    <div ref={el} className="home-panel">
      <div className={`now ${open ? 'open' : ''}`}>
        <div className="now-top">
          <button type="button" className="now-card" onClick={() => setOpen(!open)} aria-expanded={open}>
            <Still x={q.x} y={q.y} w={88} h={60} />
            <span className="route-text"><small>{home && <Icon name="home" size={17} />}{home ? 'Home' : 'Now'}</small><strong>{p.title}</strong></span>
            <Icon name="down" size={20} />
          </button>
          <button type="button" className="btn round" onClick={() => onTune()} aria-label="Change the sound" title="Change the sound"><Icon name="sliders" size={21} /></button>
        </div>
        {s.isChanged(s.here) && (
          <div className="unsaved"><span className="changed">Changed, not saved</span><button type="button" className="btn plain" onClick={() => s.putBack(s.here)}><Icon name="undo" size={18} />Original</button><button type="button" className="btn plain" onClick={() => onTune(true)}>Save</button></div>
        )}
        {open && <PlaceInfo />}
      </div>
      {next.length > 0 && (
        <>
          <div className="coming"><h3>Coming up<small>{s.fades ? `, ends in ${inText(s.total - s.time)}` : `, round trip ${inText(s.plan.stops.reduce((a, t) => a + t.min * 60, 0))}`}</small></h3>{!s.kept && <button type="button" className="btn plain" onClick={() => s.another()}><Icon name="swap" size={18} />Swap all</button>}</div>
          <ul>
            {next.map(({ stop, i, sec }) => {
              const t = placeAt(stop.x, stop.y).title, back = !s.kept && i === 0;
              return (
                <li key={stop.id}>
                  <button type="button" className="route-open" onClick={() => s.go(i)} aria-label={`Go to ${t} now`}><Still x={stop.x} y={stop.y} w={64} h={44} /><span className="route-text"><strong>{back && <Icon name="home" size={17} />}{t}</strong><small className="quietly">in {inText(sec)}</small></span></button>
                  {!s.kept && !back && <button type="button" className="btn round ghost" onClick={() => s.swap(i)} aria-label={`Swap ${t} for another place`} title="Swap for another place"><Icon name="swap" size={20} /></button>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {s.kept && !s.endless && <div className="after"><small>After the last stop</small><Choice label="After the last stop" items={[['loop', 'Start again'], ['fade', 'Fade out']]} value={s.prefs.fade ? 'fade' : 'loop'} onChange={(v) => s.setPrefs({ fade: v === 'fade' })} /></div>}
    </div>
  );
}

const loudest = (x: number, y: number) => { const p = soundAt(x, y); return SINGLE_VOICES.map((v) => ({ v, n: p[v.key] })).sort((a, b) => b.n - a.n).slice(0, 3).filter((q) => q.n > 0.05); };

/** A song as one line one plays along: as wide as its parts are long, as high as they are full. Only the part that plays is named. */
function Piece({ study, part, go }: { study: SongStudyDef; part: number; go: (k: number) => void }) {
  const list = piecesOf(study), on = list.findLastIndex((q) => q.first <= part);
  return (
    <>
      <h3 className="piece-head">Parts of this piece<span>{list[on]?.name}</span></h3>
      <div className="piece" role="group" aria-label="Parts of this piece">
        {list.map((q, k) => <button key={q.first} type="button" title={q.name} aria-label={q.name} className={k === on ? 'on' : ''} aria-pressed={k === on} onClick={() => go(q.first)} style={{ flexGrow: q.sec, '--shape': q.shape } as React.CSSProperties} />)}
      </div>
    </>
  );
}

/** What the place we are at is made of, and its variations or parts. */
function PlaceInfo() {
  const s = useSession(), i = s.stop, { x, y } = s.route.stops[i], p = placeAt(x, y), at: Point = [x, y], alone = s.endless && !s.radius, part = alone && p.study ? s.part(i, p.study.sections) : -1;
  const kin = p.move && !s.kept && i === 0 ? MOVE_SPOTS.filter((m) => m.world.id === p.world.id) : [];
  return (
    <div className="now-info">
      <p className="about">{p.sub ? `${p.sub}, ` : ''}{keyAt(...at).label}. {p.study ? p.study.about : made(x, y)}</p>
      <div className="makeup">{loudest(x, y).map(({ v, n }) => <span key={v.key} style={{ '--c': v.color, '--v': `${Math.round(n * 100)}%` } as React.CSSProperties}><Icon name={VOICE_ICON[v.key]} size={18} />{v.short}</span>)}</div>
      {(i > 0 || s.kept) && <div className="row"><button type="button" className="btn main" onClick={() => s.setHome(x, y)}><Icon name="home" size={18} />Make this home</button></div>}
      {kin.length > 1 && (
        <>
          <h3>Variations</h3>
          <div className="chips" role="group" aria-label="Variations of this world">
            {kin.map((m) => <button key={m.recipe.id} type="button" className={`chip ${m === p.move ? 'on' : ''}`} aria-pressed={m === p.move} onClick={() => s.setHome(m.x, m.y)}>{m.index ? m.recipe.name : 'The world itself'}</button>)}
          </div>
        </>
      )}
      {alone && p.study && p.study.sections.length > 1 && (
        <>
          <Piece study={p.study} part={part} go={(k) => s.goPart(i, p.study!.sections, k)} />
        </>
      )}
    </div>
  );
}
