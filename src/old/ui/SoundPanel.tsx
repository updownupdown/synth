import { useState } from 'react';
import { SCALE_LIST } from '../../audio/harmony';
import type { ReverbSpace, SynthParams, VoiceKey } from '../../audio/types';
import { DRY_VOICES, TONE_MOODS, VOICE_CREDITS } from '../../audio/worlds';
import type { Prefs } from '../journey/session';
import { placeAt } from '../land/places';
import { BuildLabel, UpdateDot } from '../../pwa/BuildLabel';
import { Bar, Choice, Toggle } from './Bar';
import { Icon } from './icons';
import { lengthText, useSession } from './useSession';

type Section = 'mix' | 'space' | 'app';
const SPACES: Array<[ReverbSpace, string]> = [['room', 'Small'], ['hall', 'Hall'], ['cathedral', 'Cathedral'], ['infinite', 'Cloud']];
const LEVELS: Array<[keyof SynthParams, string, string]> = [['reverbMix', 'Depth', '#b9a7e8'], ['shimmer', 'Shimmer', '#9fd4e6'], ['brightness', 'Brightness', '#f0cf8d'], ['echoMix', 'Echo', '#8fc7b0'], ['tapeWow', 'Tape wobble', '#d9a07c'], ['warmth', 'Tape warmth', '#d08f6e'], ['felt', 'Piano softness', '#e6d5b8']];

/** Where a change counts, in words: the stop's own name against the whole evening. */
export function Reach({ everywhere, onChange }: { everywhere: boolean; onChange: (e: boolean) => void }) {
  const s = useSession(), i = s.stop, q = s.route.stops[i], name = placeAt(q.x, q.y).title, changed = Object.keys(s.changedAt(everywhere)).length > 0;
  return (
    <div className="reach">
      <Choice label="Where changes count" items={[['stop', `Only at stop ${i + 1}`], ['all', 'All evening']]} value={everywhere ? 'all' : 'stop'} onChange={(v) => onChange(v === 'all')} />
      <p>
        {everywhere ? 'What you change now stays changed at every stop.' : `What you change now counts at ${name} and ends when you leave.`}
        {changed && <button type="button" className="link" onClick={() => s.resetSound(everywhere)}>Undo changes</button>}
      </p>
    </div>
  );
}

export function SoundPanel({ half, everywhere, onMore, section, onSection, onSaved }: { half: boolean; everywhere: boolean; onMore: () => void; section: Section; onSection: (s: Section) => void; onSaved: () => void }) {
  const s = useSession(), p = s.params, i = s.stop, own = { ...s.route.all, ...s.route.stops[i]?.set };
  const set = <K extends keyof SynthParams>(k: K) => (v: SynthParams[K]) => s.setSound(k, v, everywhere);
  const voice = (key: VoiceKey) => { const v = DRY_VOICES.find((q) => q.key === key)!; return <Bar key={key} label={v.short} icon={key} color={v.color} value={p[key]} onChange={set(key)} changed={key in own} />; };
  const [heard, setHeard] = useState<VoiceKey[] | null>(null);
  const now = DRY_VOICES.map((v) => v.key).filter((k) => p[k] >= 0.05 || k in own).sort((a, b) => p[b] - p[a]).slice(0, 5);
  // keep the order while a finger is on a bar, or the bars would swap under it
  const list = DRY_VOICES.map((v) => v.key).filter((k) => (heard ?? now).includes(k));
  if (half) {
    return (
      <div className="panel few" style={{ '--h': `${Math.min(60, Math.floor(252 / Math.max(1, list.length)) - 7)}px` } as React.CSSProperties} onPointerDown={() => setHeard(list)} onPointerUp={() => setHeard(null)} onPointerCancel={() => setHeard(null)}>
        {list.map(voice)}
        <div className="row spread"><small>{10 - list.length} more are quiet here</small><button type="button" className="btn" onClick={onMore}>All settings<Icon name="up" size={18} /><UpdateDot /></button></div>
      </div>
    );
  }
  return (
    <div className="panel">
      <Choice label="Settings" items={[['mix', 'Instruments'], ['space', 'Space'], ['app', 'App']]} value={section} onChange={onSection} />
      {section === 'mix' && (
        <>
          {DRY_VOICES.map((v) => voice(v.key))}
          <Toggle label="Let the music stroll" hint="It wanders a little around each stop, so a long stay keeps changing" on={s.prefs.drift} onChange={(drift) => s.setPrefs({ drift })} />
        </>
      )}
      {section === 'space' && (
        <>
          <h3>Room</h3>
          <Choice label="Room" items={SPACES} value={p.reverbSpace} onChange={set('reverbSpace')} />
          {LEVELS.map(([k, n, c]) => <Bar key={k} label={n} color={c} value={p[k] as number} onChange={set(k) as (v: number) => void} changed={k in own} />)}
          <Bar label="Time per chord" color="#c9c2d6" value={p.pace} min={3.2} max={18} step={0.2} show={(v) => `${v.toFixed(1)} s`} onChange={set('pace')} changed={'pace' in own} />
          <h3>Mood and key, all evening</h3>
          <div className="chips">
            {TONE_MOODS.map((m) => <button key={m.id} type="button" className={`chip ${s.prefs.mood === m.id ? 'on' : ''}`} aria-pressed={s.prefs.mood === m.id} onClick={() => s.setPrefs({ mood: m.id })}>{m.id === 'auto' ? 'Follow the place' : m.short}</button>)}
          </div>
          <label className="pick">
            <span>Key</span>
            <select value={s.prefs.key} onChange={(e) => s.setPrefs({ key: e.target.value as Prefs['key'] })}>
              <option value="auto">Follow the place ({s.keyLabel()})</option>
              <option value="stay">Stay in the key of now</option>
              {SCALE_LIST.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
        </>
      )}
      {section === 'app' && <AppSettings onSaved={onSaved} />}
    </div>
  );
}

function AppSettings({ onSaved }: { onSaved: () => void }) {
  const s = useSession(), { prefs } = s, i = s.info?.sampleState;
  return (
    <>
      <div className="row volume">
        <button type="button" className="btn round" onClick={() => s.setPrefs({ muted: !prefs.muted })} aria-label={prefs.muted ? 'Sound on' : 'Mute'}><Icon name={prefs.muted ? 'muted' : 'volume'} /></button>
        <Bar label="Volume" color="#f3d79c" value={prefs.muted ? 0 : prefs.volume} onChange={(volume) => s.setPrefs({ volume, muted: false })} />
      </div>
      <Toggle label="Fade to silence at the end" hint={prefs.fade ? `Tonight ends after ${lengthText(s.total / 60)}` : 'The evening starts again from stop 1'} on={prefs.fade} onChange={(fade) => s.setPrefs({ fade })} />
      <Toggle label="Keep the screen on" hint="While music plays. The land slows down to save battery" on={prefs.awake} onChange={(awake) => s.setPrefs({ awake })} />
      <Toggle label="Hide controls after a while" hint="Touch the land to bring them back" on={prefs.hide} onChange={(hide) => s.setPrefs({ hide })} />
      <Toggle label="Show the notes" hint="The bar with the chord and its letters" on={prefs.notes} onChange={(notes) => s.setPrefs({ notes })} />
      <h3>How fast the evening passes</h3>
      <Choice label="How fast the evening passes" items={[['1', 'Real time'], ['4', '4 times'], ['12', '12 times']]} value={String(prefs.speed) as '1' | '4' | '12'} onChange={(v) => s.setPrefs({ speed: Number(v) })} />
      <button type="button" className="line" onClick={onSaved}><span>Saved evenings</span><small>{s.saved.length || 'None yet'}</small><Icon name="right" size={18} /></button>
      <details className="credits">
        <summary className="line"><span>Credits</span><small>Free recordings</small><Icon name="down" size={18} /></summary>
        <p>Every recording in the app is in the public domain or free to use. The notes are always new.</p>
        {VOICE_CREDITS.map((c) => <div key={c.id}><strong>{c.name}</strong><small>{c.license}</small><p>{c.notes}</p></div>)}
      </details>
      <div className="version">
        <BuildLabel />
        <small>{i?.status === 'loading' ? `Loading instruments, ${i.loaded} of ${i.total}` : i?.status === 'error' ? 'Some instruments could not load' : i?.status === 'ready' ? `${i.loaded} instruments ready` : 'Instruments load when you press play'}</small>
      </div>
    </>
  );
}
