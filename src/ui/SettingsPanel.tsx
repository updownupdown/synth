import { VOICE_CREDITS } from '../audio/worlds';
import { BuildLabel } from '../pwa/BuildLabel';
import { Bar, Toggle } from './Bar';
import { Icon } from './icons';
import { useSession } from './useSession';

/** What belongs to the app and not to the music. */
export function SettingsPanel({ onSaved }: { onSaved: () => void }) {
  const s = useSession(), { prefs } = s, i = s.info?.sampleState;
  return (
    <div className="panel">
      <div className="row volume">
        <button type="button" className="btn round" onClick={() => s.setPrefs({ muted: !prefs.muted })} aria-label={prefs.muted ? 'Sound on' : 'Mute'}><Icon name={prefs.muted ? 'muted' : 'volume'} /></button>
        <Bar label="Volume" color="#f3d79c" value={prefs.muted ? 0 : prefs.volume} onChange={(volume) => s.setPrefs({ volume, muted: false })} />
      </div>
      <Toggle label="Show the notes" hint="The bar with its letters, and the notes around the moon" on={prefs.notes} onChange={(notes) => s.setPrefs({ notes })} />
      <Toggle label="Keep the screen on" hint="While music plays. The land slows down to save battery" on={prefs.awake} onChange={(awake) => s.setPrefs({ awake })} />
      <Toggle label="Hide controls after a while" hint="Touch the land to bring them back" on={prefs.hide} onChange={(hide) => s.setPrefs({ hide })} />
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
    </div>
  );
}
