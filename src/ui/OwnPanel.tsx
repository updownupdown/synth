import { useState } from 'react';
import type { ChordMode, ChordWalk, ReverbSpace, SynthParams, VoiceKey } from '../audio/types';
import { SONG_STUDIES } from '../audio/studies';
import { SINGLE_VOICES, WORLDS } from '../audio/worlds';
import { placeAt } from '../land/places';
import { Bar, Choice } from './Bar';
import { Icon, VOICE_ICON } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

const SPACES: Array<[ReverbSpace, string]> = [['room', 'Small'], ['hall', 'Hall'], ['cathedral', 'Cathedral'], ['infinite', 'Cloud']];
const LEVELS: Array<[keyof SynthParams, string, string]> = [['reverbMix', 'Depth', '#b9a7e8'], ['shimmer', 'Shimmer', '#9fd4e6'], ['brightness', 'Brightness', '#f0cf8d'], ['echoMix', 'Echo', '#8fc7b0'], ['tapeWow', 'Tape wobble', '#d9a07c'], ['warmth', 'Tape warmth', '#d08f6e'], ['felt', 'Piano softness', '#e6d5b8']];

const MODES: Array<[ChordMode, string, string]> = [
  ['song', 'As in the songs', 'The chords the songs have.'], ['major', 'Bright', 'Major: warm and settled.'], ['lydian', 'Floating', 'Lydian: major with one note raised, weightless.'], ['mixolydian', 'Open', 'Mixolydian: major without the pull home.'],
  ['dorian', 'Cool', 'Dorian: minor with a lighter side.'], ['minor', 'Sad', 'Minor: quiet and heavy.'], ['phrygian', 'Dark', 'Phrygian: minor that leans down, uneasy.'],
];
const WALKS: Array<[ChordWalk, string]> = [['song', 'As in the songs'], ['slow', 'Slowly'], ['pedal', 'Over a held note']];
/** Seconds a chord lasts when they move slowly and the time is left alone. */
const SLOW = 12;
/** How loud an instrument comes in when it is added. */
const ADDED = 0.6;

/** A world of the listener's own: its name, its instruments and its space. */
export function OwnPanel({ id, onGone }: { id: string; onGone: () => void }) {
  const s = useSession(), o = s.own.find((q) => q.id === id), [asking, setAsking] = useState(false);
  /** The instruments with a slider: those that sound, and those added since. One turned down to nothing stays until the panel opens again. */
  const playing = () => { const w = s.own.find((q) => q.id === id), v = w && s.soundOfOwn(w); return v ? SINGLE_VOICES.filter((q) => v[q.key] > 0.02).map((q) => q.key) : []; }, [listed, setListed] = useState<VoiceKey[]>(playing);
  if (!o) return null;
  const p = s.soundOfOwn(o), here = s.isHere(id) && s.playing, land = placeAt(o.x, o.y).world.name, own = s.soundOfOwn({ ...o, set: {} }).pace;
  const set = <K extends keyof SynthParams>(k: K) => (v: SynthParams[K]) => s.tune(id, k, v);
  return (
    <div className="panel own">
      <Still x={o.x} y={o.y} w={380} h={92} className="wide" />
      <label className="find"><input type="text" defaultValue={o.name} key={id} onBlur={(e) => { if (e.target.value.trim()) s.renameOwn(id, e.target.value.trim()); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label="Name of this world" maxLength={40} /></label>
      {here ? <p className="about">You hear every change as you make it. The land is from {land}, the closest match.</p> : (
        <div className="row"><button type="button" className="btn main" onClick={() => s.setHome(o.x, o.y)}><Icon name="play" size={18} fill />Play it to hear changes</button></div>
      )}
      <label className="again">Start again from
        <select value="" onChange={(e) => { s.restart(id, e.target.value); setListed(playing()); }}>
          <option value="" disabled>Choose a world or song</option>
          {WORLDS.map((w) => <optgroup key={w.id} label={w.name}>{w.recipes.map((r, i) => <option key={r.id} value={`move:${w.id}/${r.id}`}>{i ? r.name : w.name}</option>)}</optgroup>)}
          <optgroup label="Songs">{SONG_STUDIES.map((q) => <option key={q.id} value={`song:${q.song.id}`}>{q.title}</option>)}</optgroup>
        </select>
      </label>
      <h3>Instruments</h3>
      {SINGLE_VOICES.filter((v) => listed.includes(v.key)).map((v) => <Bar key={v.key} label={v.short} icon={VOICE_ICON[v.key]} color={v.color} value={p[v.key]} onChange={set(v.key)} />)}
      {listed.length < SINGLE_VOICES.length && (
        <div className="add" role="group" aria-label="Add an instrument">
          <span>Add</span>
          {SINGLE_VOICES.filter((v) => !listed.includes(v.key)).map((v) => <button key={v.key} type="button" className="chip" aria-label={`Add ${v.label}`} onClick={() => { setListed([...listed, v.key]); set(v.key)(ADDED); }}><Icon name={VOICE_ICON[v.key]} size={17} />{v.short}</button>)}
        </div>
      )}
      <h3>Chord mood</h3>
      <div className="add" role="group" aria-label="Chord mood">{MODES.map(([k, n]) => <button key={k} type="button" className={`chip ${p.mode === k ? 'on' : ''}`} aria-pressed={p.mode === k} onClick={() => set('mode')(k)}>{n}</button>)}</div>
      <p className="about">{MODES.find(([k]) => k === p.mode)?.[2]}</p>
      <h3>How the chords move</h3>
      <Choice label="How the chords move" items={WALKS} value={p.walk} onChange={set('walk')} />
      <Bar label="Time per chord" color="#c9c2d6" value={p.pace} min={3.2} max={18} step={0.2} show={(v) => (p.walk === 'slow' ? `about ${Math.round((v * SLOW) / own)} s` : `${v.toFixed(1)} s`)} onChange={set('pace')} />
      <h3>Space</h3>
      <Choice label="Room" items={SPACES} value={p.reverbSpace} onChange={set('reverbSpace')} />
      {LEVELS.map(([k, n, c]) => <Bar key={k} label={n} color={c} value={p[k] as number} onChange={set(k) as (v: number) => void} />)}
      {asking ? (
        <div className="row"><button type="button" className="btn main" onClick={() => { s.removeOwn(id); onGone(); }}>Delete {o.name}</button><button type="button" className="btn" onClick={() => setAsking(false)}>Keep it</button></div>
      ) : <button type="button" className="btn plain" onClick={() => setAsking(true)}><Icon name="trash" size={18} />Delete this world</button>}
    </div>
  );
}
