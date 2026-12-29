import { useState } from 'react';
import type { ReverbSpace, SynthParams } from '../audio/types';
import { SONG_STUDIES } from '../audio/studies';
import { DRY_VOICES, WORLDS } from '../audio/worlds';
import { placeAt } from '../land/places';
import { Bar, Choice } from './Bar';
import { Icon, VOICE_ICON } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

const SPACES: Array<[ReverbSpace, string]> = [['room', 'Small'], ['hall', 'Hall'], ['cathedral', 'Cathedral'], ['infinite', 'Cloud']];
const LEVELS: Array<[keyof SynthParams, string, string]> = [['reverbMix', 'Depth', '#b9a7e8'], ['shimmer', 'Shimmer', '#9fd4e6'], ['brightness', 'Brightness', '#f0cf8d'], ['echoMix', 'Echo', '#8fc7b0'], ['tapeWow', 'Tape wobble', '#d9a07c'], ['warmth', 'Tape warmth', '#d08f6e'], ['felt', 'Piano softness', '#e6d5b8']];

/** A world of the listener's own: its name, its instruments and its space. */
export function OwnPanel({ id, onGone }: { id: string; onGone: () => void }) {
  const s = useSession(), o = s.own.find((q) => q.id === id), [asking, setAsking] = useState(false);
  if (!o) return null;
  const p = s.soundOfOwn(o), here = s.isHere(id) && s.playing, land = placeAt(o.x, o.y).world.name;
  const set = <K extends keyof SynthParams>(k: K) => (v: SynthParams[K]) => s.tune(id, k, v);
  return (
    <div className="panel own">
      <Still x={o.x} y={o.y} w={380} h={92} className="wide" />
      <label className="find"><input type="text" defaultValue={o.name} key={id} onBlur={(e) => { if (e.target.value.trim()) s.renameOwn(id, e.target.value.trim()); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label="Name of this world" maxLength={40} /></label>
      {here ? <p className="about">You hear every change as you make it. The land is from {land}, the closest match.</p> : (
        <div className="row"><button type="button" className="btn main" onClick={() => s.setHome(o.x, o.y)}><Icon name="play" size={18} fill />Play it to hear changes</button></div>
      )}
      <label className="again">Start again from
        <select value="" onChange={(e) => s.restart(id, e.target.value)}>
          <option value="" disabled>Choose a world or song</option>
          {WORLDS.map((w) => <optgroup key={w.id} label={w.name}>{w.recipes.map((r, i) => <option key={r.id} value={`move:${w.id}/${r.id}`}>{i ? r.name : w.name}</option>)}</optgroup>)}
          <optgroup label="Songs">{SONG_STUDIES.map((q) => <option key={q.id} value={`song:${q.song.id}`}>{q.title}</option>)}</optgroup>
        </select>
      </label>
      <h3>Instruments</h3>
      {DRY_VOICES.map((v) => <Bar key={v.key} label={v.short} icon={VOICE_ICON[v.key]} color={v.color} value={p[v.key]} onChange={set(v.key)} />)}
      <h3>Space</h3>
      <Choice label="Room" items={SPACES} value={p.reverbSpace} onChange={set('reverbSpace')} />
      {LEVELS.map(([k, n, c]) => <Bar key={k} label={n} color={c} value={p[k] as number} onChange={set(k) as (v: number) => void} />)}
      <Bar label="Time per chord" color="#c9c2d6" value={p.pace} min={3.2} max={18} step={0.2} show={(v) => `${v.toFixed(1)} s`} onChange={set('pace')} />
      {asking ? (
        <div className="row"><button type="button" className="btn main" onClick={() => { s.removeOwn(id); onGone(); }}>Delete {o.name}</button><button type="button" className="btn" onClick={() => setAsking(false)}>Keep it</button></div>
      ) : <button type="button" className="btn plain" onClick={() => setAsking(true)}><Icon name="trash" size={18} />Delete this world</button>}
    </div>
  );
}
