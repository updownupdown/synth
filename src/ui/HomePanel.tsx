import { useEffect, useRef } from 'react';
import { DRY_VOICES } from '../audio/worlds';
import { radiusOf, STILL, WIDE } from '../journey/route';
import { MAX_OWN } from '../journey/session';
import { soundAt } from '../journey/sound';
import { keyAt, placeAt, songsAt, type Point } from '../land/places';
import { Choice } from './Bar';
import { Icon } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

const inText = (sec: number): string => { const m = Math.max(1, Math.round(sec / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
/** A distance in words that need no scale. */
const farText = (far: number): string => { const r = radiusOf(far); return !r ? 'Stays home' : r < 90 ? 'Close by' : r < WIDE ? 'Around here' : r < 560 ? 'Far' : 'Anywhere'; };

/**
 * How far the music may wander: one wide slider for a thumb. It moves with a sideways finger from anywhere on it,
 * so scrolling past changes nothing. The map follows at once and the music when the finger lifts.
 */
function FarSlider() {
  const s = useSession(), el = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number; from: number; on: boolean } | null>(null), v = s.far, KNOB = 17;
  const at = (x: number) => { const b = el.current!.getBoundingClientRect(); return (x - b.left - KNOB) / (b.width - 2 * KNOB); };
  const set = (f: number, done: boolean) => s.setFar(Math.round(Math.max(0, Math.min(1, f)) * 100) / 100, done);
  return (
    <div ref={el} className="far" style={{ '--v': v } as React.CSSProperties} role="slider" tabIndex={0} aria-label="How far the music may wander" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={farText(v)}
      onPointerDown={(e) => {
        if (e.button) return;
        const mouse = e.pointerType === 'mouse', f = at(e.clientX);
        // a mouse takes the knob where it is, or brings it to where it presses
        const hold = Math.abs(f - v) * e.currentTarget.clientWidth < KNOB + 4;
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
      <span>How far</span><b>{farText(v)}</b>
      <i /><em />
    </div>
  );
}

/** Home, how far the music may go from it, and what comes next. */
export function HomePanel({ onAbout, onFind }: { onAbout: () => void; onFind: () => void }) {
  const s = useSession(), q = s.route.stops[s.stop], p = placeAt(q.x, q.y), next = s.next(s.kept ? 12 : 3), first = next[0] && placeAt(next[0].stop.x, next[0].stop.y).title;
  const line = first ? `Then ${first} in ${inText(next[0].sec)}` : s.radius ? 'Wanders close to home and comes back' : 'Stays here';
  const back = s.kept ? s.home : s.before;
  // a new home shows from its top
  const el = useRef<HTMLDivElement>(null), where = s.kept?.id ?? s.home.id;
  useEffect(() => { el.current?.parentElement?.scrollTo(0, 0); }, [where]);
  return (
    <div ref={el} className="home-panel">
      <button type="button" className="now-card" onClick={onAbout} aria-label={`About ${p.title}`}>
        <Still x={q.x} y={q.y} w={88} h={60} />
        <span className="route-text"><strong>{p.title}</strong><small>{line}</small></span>
        <Icon name="right" size={20} />
      </button>
      {!s.kept && <FarSlider />}
      <button type="button" className="finder" onClick={onFind}><Icon name="search" size={20} />Find a song or place</button>
      {next.length > 0 && (
        <>
          <div className="coming"><h3>Coming up</h3>{!s.kept && <button type="button" className="btn plain" onClick={() => s.another()}><Icon name="dice" size={16} />Another way</button>}</div>
          <ul>
            {next.map(({ stop, i, sec }) => {
              const t = placeAt(stop.x, stop.y).title, home = !s.kept && i === 0;
              return (
                <li key={stop.id}>
                  <button type="button" className="route-open" onClick={() => s.go(i)} aria-label={`Go to ${t} now`}><Still x={stop.x} y={stop.y} w={64} h={44} /><span className="route-text"><strong>{t}</strong><small>{home ? 'Home, in' : 'In'} {inText(sec)}</small></span></button>
                  {!s.kept && !home && <button type="button" className="btn" onClick={() => s.swap(i)} aria-label={`Something else than ${t}`}>Swap</button>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {s.kept && !s.endless && <div className="after"><small>After the last stop</small><Choice label="After the last stop" items={[['loop', 'Start again'], ['fade', 'Fade out']]} value={s.prefs.fade ? 'fade' : 'loop'} onChange={(v) => s.setPrefs({ fade: v === 'fade' })} /></div>}
      {back && <button type="button" className="btn plain" onClick={() => s.back()}><Icon name="left" size={18} /><span>Back to {placeAt(back.x, back.y).title}</span></button>}
    </div>
  );
}

const loudest = (x: number, y: number) => { const p = soundAt(x, y); return DRY_VOICES.map((v) => ({ v, n: p[v.key] })).sort((a, b) => b.n - a.n).slice(0, 3).filter((q) => q.n > 0.05); };

/** The place we are at: what it is made of, the parts of a song, and the way to a version of one's own. */
export function PlaceCard({ onBack, onOwn }: { onBack: () => void; onOwn: (id: string) => void }) {
  const s = useSession(), i = s.stop, { x, y } = s.route.stops[i], p = placeAt(x, y), at: Point = [x, y], alone = s.endless && !s.radius, part = alone && p.study ? s.part(i, p.study.sections) : -1;
  return (
    <div className="card-page">
      <div className="card-head"><button type="button" className="btn plain" onClick={onBack}><Icon name="left" size={20} />Back</button></div>
      <Still x={x} y={y} w={380} h={92} className="wide" />
      <div className="card-title"><div><h2>{p.title}</h2><p>{p.sub ? `${p.sub}, ` : ''}{keyAt(...at).label}</p></div></div>
      <div className="makeup">{loudest(x, y).map(({ v, n }) => <span key={v.key} style={{ '--c': v.color, '--v': `${Math.round(n * 100)}%` } as React.CSSProperties}>{v.short}</span>)}</div>
      <p className="about">{p.study ? p.study.about : `Between ${songsAt(x, y).slice(0, 2).map((q) => q.title).join(' and ')}.`}</p>
      {alone && p.study && p.study.sections.length > 1 && (
        <div className="chips" role="group" aria-label="Parts of this piece">
          {p.study.sections.map((c, k) => <button key={c.name + k} type="button" className={`chip ${part === k ? 'on' : ''}`} aria-pressed={part === k} onClick={() => s.goPart(i, p.study!.sections, k)}>{c.name}</button>)}
        </div>
      )}
      <div className="row">
        {(i > 0 || s.kept) && <button type="button" className="btn main" onClick={() => { s.setHome(x, y); onBack(); }}><Icon name="home" size={18} />Make this home</button>}
        {(p.own || s.own.length < MAX_OWN) && <button type="button" className="btn" onClick={() => { const o = p.own ?? s.makeOwn(x, y); if (o) onOwn(o.id); }}><Icon name="sliders" size={18} />{p.own ? 'Change its sound' : 'Make my own version'}</button>}
      </div>
    </div>
  );
}
