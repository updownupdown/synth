import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { starts, stopAt } from './journey/route';
import { Session } from './journey/session';
import { biomeAt, css, mixRgb, paletteOf, placeAt } from './land/places';
import { UpdateDot } from './pwa/BuildLabel';
import { Volume } from './ui/Bar';
import { ChordCard, SpaceCard } from './ui/ChordCard';
import { ChordName } from './ui/ChordName';
import { Icon } from './ui/icons';
import { LandView, type Look } from './ui/LandView';
import type { ScoredChord } from './land/score';
import { PlaceList, SavedList } from './ui/Lists';
import { MapView } from './ui/MapView';
import { HomePanel } from './ui/HomePanel';
import { Sheet } from './ui/Sheet';
import { TuneSheet } from './ui/TuneSheet';
import { SettingsPanel } from './ui/SettingsPanel';
import { clockText, lengthText, SessionContext, useBack, useSession } from './ui/useSession';

/** How much the buttons under the land take on a computer. */
const DOCK = 84;
const WIDE = '(min-width: 900px)';
function useWide(): boolean {
  const [wide, set] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => { const m = window.matchMedia(WIDE), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return wide;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const s = new Session(import.meta.env.BASE_URL || './');
    setSession(s);
    return () => s.dispose();
  }, []);
  return session && <SessionContext.Provider value={session}><Screens /></SessionContext.Provider>;
}

/** The evening as a strip of colours. Press or drag along it to go there; what lies there shows while you look. */
function Strip() {
  const s = useSession(), at = starts(s.route), all = s.total, [look, setLook] = useState<number | null>(null), held = useRef(false);
  const read = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * all; };
  const there = look === null ? null : s.route.stops[stopAt(s.route, look)];
  return (
    <div className="strip" role="slider" tabIndex={0} aria-label="Where the music is" aria-valuemin={0} aria-valuemax={Math.round(all / 60)} aria-valuenow={Math.round(s.time / 60)} aria-valuetext={s.endless ? clockText(s.time) : `${clockText(s.time)} of ${lengthText(all / 60)}`}
      onPointerDown={(e) => { if (e.button) return; held.current = true; e.currentTarget.setPointerCapture(e.pointerId); setLook(read(e)); }}
      onPointerMove={(e) => { if (held.current || e.pointerType === 'mouse') setLook(read(e)); }}
      onPointerUp={(e) => { if (!held.current) return; held.current = false; s.seek(read(e)); if (e.pointerType !== 'mouse') setLook(null); }}
      onPointerCancel={() => { held.current = false; setLook(null); }} onPointerLeave={() => { if (!held.current) setLook(null); }}
      onKeyDown={(e) => { const t = e.key === 'ArrowRight' ? s.time + 60 : e.key === 'ArrowLeft' ? s.time - 60 : e.key === 'Home' ? 0 : e.key === 'End' ? all - 30 : null; if (t !== null) { e.preventDefault(); s.seek(t); } }}>
      {s.route.stops.map((q, i) => { const p = paletteOf(biomeAt(q.x, q.y)); return <i key={q.id} className={at[i + 1] <= s.time ? 'past' : ''} style={{ left: `${(at[i] / all) * 100}%`, width: `calc(${((at[i + 1] - at[i]) / all) * 100}% - 2px)`, background: css(mixRgb(p[1], p[6], 0.12)) }} />; })}
      <b style={{ left: `${(s.time / all) * 100}%` }} />
      {look !== null && there && <><b className="look" style={{ left: `${(look / all) * 100}%` }} /><span className="tip" style={{ left: `${Math.max(12, Math.min(88, (look / all) * 100))}%` }}>{placeAt(there.x, there.y).title}<span className="quietly"> at {clockText(look)}</span></span></>}
    </div>
  );
}

function LandHead({ card, onCard, onTune }: { card: Card; onCard: (c: Card) => void; onTune: () => void }) {
  const s = useSession(), here = s.spot(), q = s.route.stops[s.stop], p = placeAt(q.x, q.y), going = here.to >= 0 && s.playing ? placeAt(s.route.stops[here.to].x, s.route.stops[here.to].y) : null;
  return (
    <div className={`land-head ${card ? 'open' : ''}`}>
      <h1>{going && <span className="quietly">To </span>}{(going ?? p).title}</h1>
      <p><span>{s.starting ? 'Loading the instruments…' : s.failed ? 'The sound didn’t start. Press play again.' : going ? `${Math.round(here.u * 100)}% of the way there` : `${p.sub ? `${p.sub}, ` : ''}${s.keyLabel()}${s.isChanged(s.here) ? ', changed' : ''}`}</span></p>
      <div className="land-tools">
        <button type="button" className="btn round ghost" aria-label="Change the sound" title="Change the sound" onClick={onTune}><Icon name="sliders" size={22} /></button>
        {([['chord', 'parts', 'The chord and its notes'], ['space', 'room', 'The space']] as const).map(([k, icon, label]) => <button key={k} type="button" className={`btn round ghost ${card === k ? 'on' : ''}`} aria-label={label} title={label} aria-expanded={card === k} onClick={() => onCard(card === k ? null : k)}><Icon name={icon} size={22} /></button>)}
      </div>
    </div>
  );
}

const FAR = ['Home chord', '1 step from home', '2 steps from home', '3 steps from home', '4 steps from home', '5 steps from home', 'Farthest from home'];
/** The land with the chord's name beside the moon and its notes. */
function Land({ height, open, onChord }: { height: () => number; open: () => boolean; onChord: () => void }) {
  const s = useSession(), moon = useRef<HTMLButtonElement>(null), look = useRef<HTMLDivElement>(null), [chord, setChord] = useState<ScoredChord | null>(null), [there, setThere] = useState<Look | null>(null);
  const sec = there ? Math.round(there.ahead) : 0;
  return (
    <>
      <LandView height={height} notes={s.prefs.notes} open={open} moon={moon} look={look} onChord={setChord} onLook={setThere} />
      {s.prefs.notes && chord && (
        <button ref={moon} type="button" className="moon" onClick={onChord} aria-label={`Chord now: ${chord.symbol}, ${FAR[chord.away]}. More about it.`}>
          <ChordName name={chord.symbol.length > 13 ? chord.step.short ?? chord.symbol : chord.symbol} />
        </button>
      )}
      <div ref={look} className="look-tip" hidden={!there}>{there?.chord ? <><strong>{there.chord.step.short ?? there.chord.symbol}</strong><small>{Math.abs(sec) < 1 ? 'about now' : sec > 0 ? `in ${sec} s` : `${-sec} s back`}</small></> : there && <strong>{sec > 0 ? 'Skipping ahead' : 'Going back'} {clockText(Math.abs(sec))}</strong>}</div>
    </>
  );
}

function PlayButton({ big }: { big?: boolean }) {
  const s = useSession(), on = s.playing || s.starting;
  return <button type="button" className={`play ${big ? 'big' : ''} ${s.starting ? 'wait' : ''}`} onClick={() => s.toggle()} aria-label={on ? 'Pause' : 'Play'}><Icon name={on ? 'pause' : 'play'} size={30} fill={!on} /></button>;
}

type Card = 'chord' | 'space' | null;
type List = 'places' | 'saved' | null;

function Screens() {
  const s = useSession(), wide = useWide();
  const [tab, setTab] = useState<'map' | 'land'>('land'), [settings, setSettings] = useState(false), [tuned, setTuned] = useState(s.here), [tuning, setTuning] = useState<false | 'look' | 'save'>(false);
  const [list, setList] = useState<List>(null), [card, setCard] = useState<Card>(null), [quiet, setQuiet] = useState(false);
  const lastList = useRef<List>(null), landBox = useRef<HTMLDivElement>(null);
  /** The part of the land that nothing covers: on a computer the ground runs on behind the buttons. */
  const height = useCallback(() => (landBox.current?.clientHeight ?? 700) - (wide ? DOCK : 0), [wide]);

  useBack(settings, () => setSettings(false));
  useBack(list !== null, () => setList(null));
  useBack(tuning !== false, () => setTuning(false));
  useBack(card !== null, () => setCard(null));

  // the screen stays on, and the controls step back after a while
  const showing = (wide || tab === 'land') && s.playing;
  useEffect(() => {
    if (!s.prefs.awake || !s.playing || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, over = false;
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (over) void l.release(); else lock = l; }, () => { /* the phone said no, for example when the battery is low */ }); };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [s.prefs.awake, s.playing]);
  const mayHide = showing && s.prefs.hide && !settings && !list && !tuning && !card && (wide ? false : tab === 'land');
  const woke = useRef(0);
  useEffect(() => {
    if (!mayHide) { setQuiet(false); return; }
    let t = window.setTimeout(() => setQuiet(true), 25_000);
    const stir = () => { setQuiet((q) => { if (q) woke.current = performance.now(); return false; }); window.clearTimeout(t); t = window.setTimeout(() => setQuiet(true), 25_000); };
    for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, stir);
    return () => { window.clearTimeout(t); for (const e of ['pointerdown', 'keydown'] as const) window.removeEventListener(e, stir); };
  }, [mayHide]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === 'Escape') { setSettings(false); setList(null); setTuning(false); setCard(null); }
      if (e.code === 'Space' && !e.repeat && !el.closest('button,input,select,summary,[role=button],[role=slider]')) { e.preventDefault(); s.toggle(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [s]);

  /** Opens the sound of a place, or of the one that plays, to change it or to save it. */
  const tune = (at = s.here, save = false) => { setTuned(at); setTuning(save ? 'save' : 'look'); setList(null); setCard(null); if (!wide) setSettings(false); };
  /** A press on the land goes there, unless it only wakes the controls or closes something. */
  const shut = useRef(false);
  shut.current = settings || (!wide && (list !== null || tuning !== false)) || card !== null;
  const travel = useCallback(() => !shut.current && performance.now() - woke.current > 600, []);

  const map = useMemo(() => <MapView />, []);
  const mapSide = (
    <section className="map-side" aria-label="Map" hidden={!wide && tab !== 'map'}>
      {map}
      <div className="under"><HomePanel onTune={(save) => tune(s.here, save)} /></div>
      <button type="button" className="finder" onClick={() => setList('places')}><Icon name="land" size={22} /><span>Worlds and songs</span><Icon name="up" size={20} /></button>
    </section>
  );
  const landSide = (
    <section className={`land-side ${quiet ? 'quiet' : ''}`} aria-label="Landscape" ref={landBox} hidden={!wide && tab !== 'land'}
      onClickCapture={(e) => { if (performance.now() - woke.current < 500) { e.stopPropagation(); e.preventDefault(); } }}
      onClick={(e) => { if ((e.target as HTMLElement).classList.contains('land')) { setCard(null); setSettings(false); } }}>
      <Land height={height} open={travel} onChord={() => setCard('chord')} />
      <LandHead card={card} onCard={setCard} onTune={() => tune()} />
      {card === 'chord' && <ChordCard onClose={() => setCard(null)} />}
      {card === 'space' && <SpaceCard onClose={() => setCard(null)} />}
    </section>
  );
  const button = <button type="button" className={`sound-button ${settings ? 'on' : ''}`} aria-label="Settings" aria-expanded={settings} onClick={() => { setSettings(!settings); if (!wide) { setList(null); setTuning(false); } }}><Icon name="gear" size={24} />{wide && <span>Settings</span>}<UpdateDot /></button>;
  if (list) lastList.current = list; // a closing sheet keeps what it held until it is gone
  const shown = list ?? lastList.current;
  const lists = (
    <Sheet state={list ? 'full' : 'closed'} onState={(x) => { if (x === 'closed') setList(null); }} title={shown === 'saved' ? 'Saved evenings' : 'Choose a place'}>
      {shown === 'saved' ? <SavedList onDone={() => setList(null)} /> : shown === 'places' ? <PlaceList onGone={() => { setList(null); }} onTune={tune} /> : null}
    </Sheet>
  );
  const sound = <TuneSheet at={tuned} open={tuning !== false} saving={tuning === 'save'} onClose={() => setTuning(false)} onSaved={setTuned} />;
  const panel = <SettingsPanel volume={!wide} onSaved={() => { setList('saved'); if (!wide) setSettings(false); }} />;

  if (wide) {
    return (
      <div className="app wide">
        <div className="left">{mapSide}{lists}{sound}</div>
        <div className="right">
          {landSide}
          <footer className="dock"><PlayButton big /><Strip /><Volume />{button}</footer>
          {settings && (
            <aside className="sound-side" aria-label="Settings">
              <div className="card-head"><h2>Settings</h2><button type="button" className="btn round ghost" onClick={() => setSettings(false)} aria-label="Close"><Icon name="close" /></button></div>
              {panel}
            </aside>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className={`app phone on-${tab} ${quiet ? 'quiet' : ''}`}>
      <div className="stage">
        {mapSide}{landSide}
        <div className="sheets">
          <Sheet state={settings ? 'full' : 'closed'} onState={(x) => { if (x === 'closed') setSettings(false); }} title="Settings">{panel}</Sheet>
          {lists}{sound}
        </div>
      </div>
      <nav className="tabs" aria-label="Main">
        <Strip />
        <div className="tab-pair">
          <button type="button" className={tab === 'map' ? 'on' : ''} aria-current={tab === 'map' ? 'page' : undefined} onClick={() => { setTab('map'); setSettings(false); setList(null); setTuning(false); setCard(null); }}><Icon name="map" />Map</button>
          <button type="button" className={tab === 'land' ? 'on' : ''} aria-current={tab === 'land' ? 'page' : undefined} onClick={() => { setTab('land'); setSettings(false); setList(null); setTuning(false); }}><Icon name="land" />Landscape</button>
        </div>
        {button}
        <PlayButton />
      </nav>
    </div>
  );
}
