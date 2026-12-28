import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { starts } from './journey/route';
import { Session } from './journey/session';
import { biomeAt, css, mixRgb, paletteOf, placeAt, type Point } from './land/places';
import { UpdateDot } from '../pwa/BuildLabel';
import { Bar } from './ui/Bar';
import { ChordCard } from './ui/ChordCard';
import { Icon } from './ui/icons';
import { barAt, geometry, LandView } from './ui/LandView';
import { PlaceList, SavedList } from './ui/Lists';
import { MapView } from './ui/MapView';
import { PeekCard, RouteList, StopCard } from './ui/RouteList';
import { Sheet, type SheetState } from './ui/Sheet';
import { Reach, SoundPanel } from './ui/SoundPanel';
import { clockText, lengthText, SessionContext, useBack, useSession } from './ui/useSession';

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

/** The evening as a strip of colours. Press anywhere on it to go there. */
function Strip() {
  const s = useSession(), at = starts(s.route), all = s.total;
  return (
    <div className="strip" role="slider" tabIndex={0} aria-label="Tonight" aria-valuemin={0} aria-valuemax={Math.round(all / 60)} aria-valuenow={Math.round(s.time / 60)} aria-valuetext={`${clockText(s.time)} of ${lengthText(all / 60)}`}
      onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); s.seek(((e.clientX - b.left) / b.width) * all); }}
      onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 60 : e.key === 'ArrowLeft' ? -60 : 0; if (d) { e.preventDefault(); s.seek(s.time + d); } }}>
      {s.route.stops.map((q, i) => { const p = paletteOf(biomeAt(q.x, q.y)); return <i key={q.id} style={{ left: `${(at[i] / all) * 100}%`, width: `calc(${((q.min * 60) / all) * 100}% - 2px)`, background: css(mixRgb(p[1], p[6], 0.12)) }} />; })}
      <b style={{ left: `${(s.time / all) * 100}%` }} />
    </div>
  );
}

function LandHead() {
  const s = useSession(), here = s.spot(), q = s.route.stops[s.stop], p = placeAt(q.x, q.y), going = here.to >= 0 && s.playing ? placeAt(s.route.stops[here.to].x, s.route.stops[here.to].y) : null;
  return (
    <div className="land-head">
      <h1>{going ? `To ${going.title}` : p.title}</h1>
      <p><span>{s.starting ? 'Loading the instruments…' : s.failed ? 'The sound didn’t start. Press play again.' : going ? `${Math.round(here.u * 100)}% of the way there` : `${p.sub ? `${p.sub}, ` : ''}${s.keyLabel()}`}</span><span className="when">{clockText(s.time)} of {lengthText(s.total / 60)}</span></p>
      <Strip />
    </div>
  );
}

/** The name of the chord, at the top of the bar. */
function ChordName({ height, wide, onOpen }: { height: number; wide: boolean; onOpen: () => void }) {
  const s = useSession(), ref = useRef<HTMLButtonElement>(null), [w, setW] = useState(0), sym = s.info?.progression[0]?.symbol ?? '';
  useEffect(() => { const el = ref.current?.parentElement; if (!el) return; const o = new ResizeObserver(() => setW(el.clientWidth)); o.observe(el); return () => o.disconnect(); }, []);
  const x = barAt(w || 400), g = geometry(height);
  return <button ref={ref} type="button" className="chord" style={{ left: x, top: g.name, fontSize: wide ? 21 : height < 460 ? 15 : 18, maxWidth: 2 * x - 16 }} onClick={onOpen} aria-label={`Chord now: ${sym}. More about it.`}>{sym}</button>;
}

function PlayButton({ big }: { big?: boolean }) {
  const s = useSession(), on = s.playing || s.starting;
  return <button type="button" className={`play ${big ? 'big' : ''} ${s.starting ? 'wait' : ''}`} onClick={() => s.toggle()} aria-label={on ? 'Pause' : 'Play'}><Icon name={on ? 'pause' : 'play'} size={30} fill={!on} /></button>;
}

type List = 'places' | 'saved' | null;

function Screens() {
  const s = useSession(), wide = useWide();
  const [tab, setTab] = useState<'map' | 'land'>('land'), [sound, setSound] = useState<SheetState>('closed'), [everywhere, setEverywhere] = useState(false), [section, setSection] = useState<'mix' | 'space' | 'app'>('mix');
  const [picked, setPicked] = useState<string | null>(null), [peek, setPeek] = useState<Point | null>(null), [list, setList] = useState<List>(null), [chord, setChord] = useState(false), [quiet, setQuiet] = useState(false);
  const lastList = useRef<List>(null), landBox = useRef<HTMLDivElement>(null), covered = useRef(0), [boxH, setBoxH] = useState(700);
  useEffect(() => { const el = landBox.current; if (!el) return; const o = new ResizeObserver(() => setBoxH(el.clientHeight || 700)); o.observe(el); return () => o.disconnect(); }, [wide]);

  const half = Math.min(430, Math.round(boxH * 0.53));
  /** The part of the landscape no sheet covers. Past half the sheet simply slides over it. */
  const free = useCallback(() => { const h = landBox.current?.clientHeight ?? 700; return wide ? h : h - Math.min(covered.current, Math.min(430, Math.round(h * 0.53))) + (covered.current > 1 ? 18 : 0); }, [wide]);
  const steady = wide || sound === 'closed' ? boxH : boxH - half + 18;

  useBack(sound !== 'closed', () => setSound('closed'));
  useBack(list !== null, () => setList(null));
  useBack(chord, () => setChord(false));
  useBack(picked !== null || peek !== null, () => { setPicked(null); setPeek(null); });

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
  const mayHide = showing && s.prefs.hide && sound === 'closed' && !list && !chord && (wide ? false : tab === 'land');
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
      if (e.key === 'Escape') { setSound('closed'); setList(null); setChord(false); setPicked(null); setPeek(null); }
      if (e.code === 'Space' && !e.repeat && !el.closest('button,input,select,summary,[role=button],[role=slider]')) { e.preventDefault(); s.toggle(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [s]);

  const pick = (id: string | null) => { setPicked(id); if (id) setPeek(null); }, added = (id: string) => { setList(null); setPeek(null); setPicked(id); if (!wide) setTab('map'); };
  const openSound = () => { setSound(wide ? 'full' : 'half'); setPicked(null); if (!wide) setTab('land'); };
  const onHeight = useCallback((px: number) => { covered.current = px; }, []);
  const reach = section !== 'app' || sound === 'half' ? <Reach everywhere={everywhere} onChange={setEverywhere} /> : null;
  const panel = <SoundPanel half={!wide && sound === 'half'} everywhere={everywhere} onMore={() => setSound('full')} section={section} onSection={setSection} onSaved={() => setList('saved')} />;

  const map = useMemo(() => <MapView picked={picked} onPick={pick} peek={peek} onPeek={setPeek} />, [picked, peek, wide]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapSide = (
    <section className="map-side" aria-label="Map" hidden={!wide && tab !== 'map'}>
      {map}
      <div className="map-head"><h1>Tonight</h1><p>{s.route.stops.length} stops, {lengthText(s.total / 60)}</p></div>
      <div className="under">
        {picked && s.route.stops.some((q) => q.id === picked) ? <StopCard id={picked} onBack={() => setPicked(null)} onSound={openSound} /> : peek ? <PeekCard at={peek} onBack={() => setPeek(null)} onAdded={added} /> : <RouteList onOpen={pick} onAdd={() => setList('places')} onSaved={() => setList('saved')} />}
      </div>
    </section>
  );
  const landSide = (
    <section className={`land-side ${quiet ? 'quiet' : ''}`} aria-label="Landscape" ref={landBox} hidden={!wide && tab !== 'land'}
      onClickCapture={(e) => { if (performance.now() - woke.current < 500) { e.stopPropagation(); e.preventDefault(); } }}
      onClick={(e) => { if ((e.target as HTMLElement).classList.contains('land')) { if (sound !== 'closed' && !wide) setSound('closed'); setChord(false); } }}>
      <LandView height={free} notes={s.prefs.notes} />
      <LandHead />
      {s.prefs.notes && <ChordName height={steady} wide={wide} onOpen={() => setChord(true)} />}
      {chord && <ChordCard onClose={() => setChord(false)} />}
    </section>
  );
  const soundButton = <button type="button" className={`sound-button ${sound !== 'closed' ? 'on' : ''}`} aria-label="Sound" aria-expanded={sound !== 'closed'} onClick={() => setSound(sound !== 'closed' ? 'closed' : wide ? 'full' : 'half')}><Icon name="sliders" size={24} />{wide && <span>Sound</span>}<UpdateDot /></button>;
  if (list) lastList.current = list; // a closing sheet keeps what it held until it is gone
  const shown = list ?? lastList.current;
  const lists = <Sheet state={list ? 'full' : 'closed'} onState={(x) => { if (x === 'closed') setList(null); }} half={null} title={shown === 'saved' ? 'Saved evenings' : 'Add a stop'}>{shown === 'saved' ? <SavedList onDone={() => setList(null)} /> : shown === 'places' ? <PlaceList onAdded={added} /> : null}</Sheet>;

  if (wide) {
    return (
      <div className={`app wide ${sound !== 'closed' ? 'with-sound' : ''}`}>
        <div className="left">{mapSide}{lists}</div>
        {landSide}
        {sound !== 'closed' && (
          <aside className="sound-side" aria-label="Sound">
            <div className="card-head"><h2>Sound</h2><button type="button" className="btn round" onClick={() => setSound('closed')} aria-label="Close"><Icon name="close" /></button></div>
            {reach}{panel}
          </aside>
        )}
        <footer className="dock"><div className="dock-time"><Strip /><small>{clockText(s.time)} of {lengthText(s.total / 60)}</small></div><PlayButton big /><div className="dock-end"><button type="button" className="btn round" onClick={() => s.setPrefs({ muted: !s.prefs.muted })} aria-label={s.prefs.muted ? 'Sound on' : 'Mute'}><Icon name={s.prefs.muted ? 'muted' : 'volume'} /></button><Bar label="Volume" color="#f3d79c" value={s.prefs.muted ? 0 : s.prefs.volume} onChange={(volume) => s.setPrefs({ volume, muted: false })} />{soundButton}</div></footer>
      </div>
    );
  }
  return (
    <div className={`app phone ${quiet ? 'quiet' : ''}`}>
      <div className="stage">
        {mapSide}{landSide}
        <Sheet state={sound} onState={setSound} half={half} title="Sound" head={reach} onHeight={onHeight}>{panel}</Sheet>
        {lists}
      </div>
      <nav className="tabs" aria-label="Main">
        <div className="tab-pair">
          <button type="button" className={tab === 'map' ? 'on' : ''} aria-current={tab === 'map' ? 'page' : undefined} onClick={() => { setTab('map'); setSound('closed'); setList(null); setChord(false); }}><Icon name="map" />Map</button>
          <button type="button" className={tab === 'land' ? 'on' : ''} aria-current={tab === 'land' ? 'page' : undefined} onClick={() => { setTab('land'); setList(null); setPicked(null); setPeek(null); }}><Icon name="land" />Landscape</button>
        </div>
        {soundButton}
        <PlayButton />
      </nav>
    </div>
  );
}
