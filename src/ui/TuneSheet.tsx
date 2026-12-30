import { useEffect, useRef, useState } from 'react';
import type { ChordMode, ChordWalk, ReverbSpace, SynthParams, VoiceKey } from '../audio/types';
import { SINGLE_VOICES } from '../audio/worlds';
import { KIND } from '../audio/core/model';
import { MAX_OWN } from '../journey/session';
import { madeAt, soundAt } from '../journey/sound';
import { keyAt, placeAt, pointOf, type Point } from '../land/places';
import { Bar } from './Bar';
import { Icon, VOICE_ICON, type IconName } from './icons';
import { Sheet } from './Sheet';
import { useSession } from './useSession';

type Tab = 'instruments' | 'mood' | 'space' | 'tone';
const TABS: Array<[Tab, string, IconName]> = [['instruments', 'Instruments', 'piano'], ['mood', 'Mood', 'mood'], ['space', 'Space', 'room'], ['tone', 'Tone', 'tone']];
/** From dark to bright: each has one raised note more than the one before it. */
const MODES: Array<[ChordMode, string, string, string]> = [
  ['phrygian', 'Dark', 'Phrygian. Minor that leans down, uneasy.', '#4b4570'], ['minor', 'Sad', 'Minor. Quiet and heavy.', '#4c5a8a'], ['dorian', 'Cool', 'Dorian. Minor with a lighter side.', '#4a7d8c'],
  ['mixolydian', 'Open', 'Mixolydian. Major without the pull home.', '#a5795a'], ['major', 'Bright', 'Major. Warm and settled.', '#c79a5b'], ['lydian', 'Floating', 'Lydian. Major with one note raised, weightless.', '#d9c39a'],
];
const WALKS: Array<[ChordWalk, string, IconName, string]> = [['song', 'As written', 'walk1', 'The chords move the way this place has them.'], ['slow', 'Slowly', 'walk2', 'Each chord lasts about twelve seconds.'], ['pedal', 'Held note', 'walk3', 'The chords change over one low note that stays.']];
const SPACES: Array<[ReverbSpace, string, IconName]> = [['room', 'Small', 'room1'], ['hall', 'Hall', 'room2'], ['cathedral', 'Cathedral', 'room3'], ['infinite', 'Cloud', 'room4']];
type Level = [keyof SynthParams, string, string, IconName];
const ROOM: Level[] = [['reverbMix', 'Depth', '#b9a7e8', 'depth'], ['echoMix', 'Echo', '#8fc7b0', 'echo'], ['shimmer', 'Shimmer', '#9fd4e6', 'shine']];
const TONE: Level[] = [['brightness', 'Brightness', '#f0cf8d', 'bright'], ['felt', 'Piano softness', '#e6d5b8', 'piano'], ['warmth', 'Tape warmth', '#d08f6e', 'tape'], ['tapeWow', 'Tape wobble', '#d9a07c', 'wobble']];
/** Seconds a chord lasts when they move slowly and the time is left alone. */
const SLOW = 12;
/** How loud an instrument comes in when it is pressed. */
const ADDED = 0.6;

/** Changes the place that plays, heard at once. Nothing is saved until Save is pressed. */
export function TuneSheet({ at, open, saving, onClose, onSaved }: { /** The place, as changes know it. */ at: string; open: boolean; /** Opened to give it a name. */ saving: boolean; onClose: () => void; /** It is a world of its own from now on. */ onSaved: (at: string) => void }) {
  const s = useSession(), [tab, setTab] = useState<Tab>('instruments'), [naming, setNaming] = useState(false), tabs = useRef<HTMLDivElement>(null), from = useRef<Element | null>(null);
  const p: Point = pointOf(at) ?? [s.home.x, s.home.y], place = placeAt(...p);
  // the keyboard goes into the sheet with it, and back to where it was
  useEffect(() => {
    setNaming(open && saving);
    if (!open) return;
    from.current = document.activeElement;
    tabs.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true });
    return () => { if (from.current instanceof HTMLElement && from.current.isConnected) from.current.focus({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = s.isChanged(at), here = s.isHere(at);
  const row = (
    <div ref={tabs} className="tune-tabs" role="tablist" aria-label="What to change" onKeyDown={(e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const k = (TABS.findIndex((t) => t[0] === tab) + d + TABS.length) % TABS.length;
      setTab(TABS[k][0]);
      (e.currentTarget.children[k] as HTMLElement).focus();
    }}>
      {TABS.map(([k, name, icon]) => <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={k === tab} aria-controls="tune-page" tabIndex={k === tab ? 0 : -1} onClick={() => setTab(k)}><Icon name={icon} size={21} />{name}</button>)}
    </div>
  );
  return (
    <Sheet state={open ? 'full' : 'closed'} onState={(x) => { if (x === 'closed') onClose(); }} title={place.title} note={changed ? <span className="changed">Changed, not saved</span> : place.own ? 'Your own world' : place.sub || keyAt(...p).label} tabs={row} page={`${at} ${tab}`} foot={open && <Foot at={at} naming={naming} setNaming={setNaming} onSaved={onSaved} />}>
      {open && (
        <div className="tune" id="tune-page" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {!here && <button type="button" className="btn main" onClick={() => { const i = s.route.stops.findIndex((_, k) => s.keyOf(k) === at); if (i >= 0) s.go(i); else s.setHome(...p); }}><Icon name="play" size={18} fill />Play it to hear changes</button>}
          <Page key={`${at} ${tab}`} at={at} tab={tab} p={p} />
        </div>
      )}
    </Sheet>
  );
}

function Page({ at, tab, p: [x, y] }: { at: string; tab: Tab; p: Point }) {
  const s = useSession(), v = soundAt(x, y), made = madeAt(x, y);
  const set = <K extends keyof SynthParams>(k: K) => (q: SynthParams[K]) => s.tune(at, k, q);
  const level = ([k, name, color, icon]: Level) => <Bar key={k} label={name} icon={icon} color={color} value={v[k] as number} mark={made[k] as number} onChange={set(k) as (q: number) => void} />;
  if (tab === 'instruments') return <Instruments at={at} v={v} made={made} set={(k, q) => set(k)(q)} />;
  if (tab === 'mood') {
    const mood = MODES.find((m) => m[0] === v.mode), walk = WALKS.find((w) => w[0] === v.walk)!;
    return (
      <>
        <h3>Feeling</h3>
        <button type="button" className="tile wide-tile" aria-pressed={!mood} onClick={() => set('mode')('song')}><strong>As written</strong></button>
        <div className="moods" role="group" aria-label="Feeling, from dark to bright">
          {MODES.map(([k, name, , c]) => <button key={k} type="button" className="tile" aria-pressed={v.mode === k} style={{ '--c': c } as React.CSSProperties} onClick={() => set('mode')(k)}><strong>{name}</strong></button>)}
        </div>
        <p className="about">{mood?.[2] ?? 'The chords this place was written with.'}</p>
        <h3>Movement</h3>
        <div className="thirds" role="group" aria-label="How the chords move">
          {WALKS.map(([k, name, icon]) => <button key={k} type="button" className="tile tall" aria-pressed={v.walk === k} onClick={() => set('walk')(k)}><Icon name={icon} size={30} /><strong>{name}</strong></button>)}
        </div>
        <p className="about">{walk[3]}</p>
        <Bar label="Time per chord" icon="time" color="#c9c2d6" value={v.pace} mark={made.pace} min={3.2} max={18} step={0.2} show={(q) => (v.walk === 'slow' ? `about ${Math.round((q * SLOW) / made.pace)} s` : `${q.toFixed(1)} s`)} onChange={set('pace')} />
      </>
    );
  }
  if (tab === 'space') return (
    <>
      <div className="fourths" role="group" aria-label="Size of the space">
        {SPACES.map(([k, name, icon]) => <button key={k} type="button" className="tile tall" aria-pressed={v.reverbSpace === k} onClick={() => set('reverbSpace')(k)}><Icon name={icon} size={44} /><strong>{name}</strong></button>)}
      </div>
      {ROOM.map(level)}
    </>
  );
  return <>{TONE.map(level)}</>;
}

/** Everyone who plays with a dial each, and everyone else to press in. */
function Instruments({ at, v, made, set }: { at: string; v: SynthParams; made: SynthParams; set: (k: VoiceKey, q: number) => void }) {
  const s = useSession();
  const plays = (k: VoiceKey) => v[k] > 0.02 || made[k] > 0.02, all = SINGLE_VOICES.map((q) => q.key);
  // in the order they came; one turned down to nothing keeps its dial, until Original is pressed or the page opens again
  const [came, setCame] = useState<VoiceKey[]>(() => all.filter(plays)), keeps = !s.canBringBack(at);
  const keys = [...came.filter((k) => plays(k) || keeps), ...all.filter((k) => plays(k) && !came.includes(k))], on = keys.map((k) => SINGLE_VOICES.find((q) => q.key === k)!), off = SINGLE_VOICES.filter((q) => !keys.includes(q.key));
  const loud = s.playing ? s.engine.getLayers().filter((l) => l.loud > 0.02).map((l) => KIND[l.inst]) : [];
  return (
    <>
      <div className="dials">
        {on.map((q) => <Bar key={q.key} label={q.short} icon={VOICE_ICON[q.key]} color={q.color} value={v[q.key]} mark={made[q.key]} dim={s.playing && !loud.includes(q.key)} onChange={(n) => { setCame(keys); set(q.key, n); }} />)}
      </div>
      {off.length > 0 && (
        <>
          <h3>Bring in</h3>
          <div className="bring">{off.map((q) => <button key={q.key} type="button" className="tile" aria-label={`Bring in ${q.label}`} onClick={() => { setCame([...keys, q.key]); set(q.key, ADDED); }}><Icon name={VOICE_ICON[q.key]} size={20} /><strong>{q.short}</strong></button>)}</div>
        </>
      )}
    </>
  );
}

/** Back to the place as it was made, and saving, which nothing else does. */
function Foot({ at, naming, setNaming, onSaved }: { at: string; naming: boolean; setNaming: (on: boolean) => void; onSaved: (at: string) => void }) {
  const s = useSession(), p = pointOf(at), place = p && placeAt(...p), own = place?.own, input = useRef<HTMLInputElement>(null), full = s.own.length >= MAX_OWN;
  useEffect(() => { if (naming) input.current?.select(); }, [naming]);
  if (!place) return null;
  const save = (fresh: boolean) => {
    const name = input.current?.value.trim() ?? '';
    if (!name) { input.current?.focus(); return; }
    setNaming(false);
    if (own && !fresh) { s.update(own.id, name); return; }
    const o = s.saveAs(at, name);
    if (o) onSaved(`own:${o.id}`);
  };
  if (naming) return (
    <form className="naming" onSubmit={(e) => { e.preventDefault(); save(!own); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(false); } }}>
      <div className="row"><input ref={input} type="text" defaultValue={own ? own.name : `My ${place.title}`} aria-label="Name of this world" maxLength={40} autoComplete="off" enterKeyHint="done" /><button type="button" className="btn round ghost" aria-label="Don’t save" onClick={() => setNaming(false)}><Icon name="close" size={20} /></button></div>
      <div className="row">
        {own && !full && <button type="button" className="btn" onClick={() => save(true)}>Save as new</button>}
        <button type="submit" className="btn main">{own ? 'Save' : 'Save to your worlds'}</button>
      </div>
    </form>
  );
  if (s.isChanged(at)) return (
    <div className="row">
      <button type="button" className="btn" onClick={() => s.putBack(at)}><Icon name="undo" size={19} />Original</button>
      <button type="button" className="btn main" disabled={full && !own} onClick={() => setNaming(true)}>{full && !own ? 'Your worlds are full' : 'Save'}</button>
    </div>
  );
  if (s.canBringBack(at)) return <div className="row"><button type="button" className="btn" onClick={() => s.bringBack()}><Icon name="redo" size={19} />Bring my changes back</button></div>;
  return own ? <div className="row"><button type="button" className="btn" onClick={() => setNaming(true)}>Rename</button></div> : <p className="about">Nothing is saved until you press Save.</p>;
}
