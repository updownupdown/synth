import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  Pause,
  Play,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SynthEngine } from './audio/engine';
import { SCALE_LIST, SCALES } from './audio/harmony';
import type { SampleBankState } from './audio/samples';
import { getSongStudyById } from './audio/studies';
import type {
  EngineSource,
  PlannedChordStep,
  ReverbSpace,
  SavedPatch,
  ScaleKey,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  ToneMood,
  VoiceKey,
} from './audio/types';
import { getWorldById, TONE_MOODS, VOICE_CREDITS, WORLDS } from './audio/worlds';
import { LivingStage } from './components/LivingStage';
import { BuildLabel, UpdateDot } from './pwa/BuildLabel';
import { setPlaying } from './pwa/updates';

const STORAGE_KEY = 'synth.patches.v3';
const LEGACY_STORAGE_KEY = 'synth.patches.v2';

type AcousticsPresetKey = 'room' | 'hall' | 'cathedral' | 'infinite' | 'custom';

const ACOUSTICS_PRESETS: Record<
  Exclude<AcousticsPresetKey, 'custom'>,
  {
    label: string;
    reverbSpace: ReverbSpace;
    reverbMix: number;
    shimmer: number;
    tapeWow: number;
    brightness: number;
  }
> = {
  room: {
    label: 'Room',
    reverbSpace: 'room',
    reverbMix: 0.36,
    shimmer: 0.04,
    tapeWow: 0.16,
    brightness: 0.34,
  },
  hall: {
    label: 'Hall',
    reverbSpace: 'hall',
    reverbMix: 0.56,
    shimmer: 0.14,
    tapeWow: 0.24,
    brightness: 0.38,
  },
  cathedral: {
    label: 'Cathedral',
    reverbSpace: 'cathedral',
    reverbMix: 0.74,
    shimmer: 0.28,
    tapeWow: 0.32,
    brightness: 0.34,
  },
  infinite: {
    label: 'Cloud',
    reverbSpace: 'infinite',
    reverbMix: 0.84,
    shimmer: 0.44,
    tapeWow: 0.38,
    brightness: 0.42,
  },
};

function hydrateParams(raw: Partial<SynthParams>, fallback: SynthParams): SynthParams {
  return {
    ...fallback,
    ...raw,
    source: raw.source === 'synth' ? 'synth' : 'hybrid',
    malletMix: typeof raw.malletMix === 'number' ? raw.malletMix : fallback.malletMix,
    xyloMix: typeof raw.xyloMix === 'number' ? raw.xyloMix : fallback.xyloMix,
    bellMix: typeof raw.bellMix === 'number' ? raw.bellMix : fallback.bellMix,
    choirMix: typeof raw.choirMix === 'number' ? raw.choirMix : fallback.choirMix,
    clarinetMix: typeof raw.clarinetMix === 'number' ? raw.clarinetMix : fallback.clarinetMix,
    pluckMix: typeof raw.pluckMix === 'number' ? raw.pluckMix : fallback.pluckMix,
    percMix: typeof raw.percMix === 'number' ? raw.percMix : fallback.percMix,
    foley: typeof raw.foley === 'number' ? raw.foley : fallback.foley,
    toneMood: raw.toneMood ?? 'auto',
    evolveKeys: typeof raw.evolveKeys === 'boolean' ? raw.evolveKeys : true,
    allowedChords: Array.isArray(raw.allowedChords) ? raw.allowedChords : [],
  };
}

function loadPatches(fallback: SynthParams): SavedPatch[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: SavedPatch) => ({
      ...entry,
      params: hydrateParams(entry.params ?? {}, fallback),
    }));
  } catch {
    return [];
  }
}

function savePatches(list: SavedPatch[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

function Fader({
  label,
  hint,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  display,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="fader-row">
      <div className="fader-head">
        <span>{label}</span>
        <span className="fader-val">{display}</span>
      </div>
      <input
        type="range"
        className="fader"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <span className="fader-hint">{hint}</span>}
    </label>
  );
}

const ZERO_VOICE_LEVELS: Record<VoiceKey, number> = {
  droneMix: 0,
  pianoMix: 0,
  malletMix: 0,
  xyloMix: 0,
  bellMix: 0,
  choirMix: 0,
  clarinetMix: 0,
  pluckMix: 0,
  subMix: 0,
  percMix: 0,
};

export default function App() {
  const initialWorld = WORLDS[0]; // Cathedral Strings
  const initialParams = initialWorld.recipes[0].params;

  const [params, setParams] = useState<SynthParams>(() => ({
    ...initialParams,
    allowedChords: [...initialParams.allowedChords],
  }));
  const [acousticsPreset, setAcousticsPreset] = useState<AcousticsPresetKey>(initialParams.reverbSpace);
  const [fineTuningOpen, setFineTuningOpen] = useState(false);
  const [restrictOpen, setRestrictOpen] = useState(false);
  const [savePopoverOpen, setSavePopoverOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);

  // Mute/Unmute state preserving pre-mute volume cleanly
  const [muted, setMuted] = useState(false);
  const preMuteVolRef = useRef<number>(initialParams.master || 0.74);

  // Live Session -> World -> Movement + Song Study state mirrored from SynthEngine
  const [activeWorldId, setActiveWorldId] = useState<string>(initialWorld.id);
  const [activeRecipeIdx, setActiveRecipeIdx] = useState(0);
  const [targetRecipeIdx, setTargetRecipeIdx] = useState(1);
  const [recipeProgress, setRecipeProgress] = useState(0);
  const [chapterElapsedSec, setChapterElapsedSec] = useState(0);
  const [sessionScope, setSessionScope] = useState<SessionScope>('nearby');
  const [instrumentDrift, setInstrumentDrift] = useState(true);
  const [driftSpeed, setDriftSpeed] = useState(1);
  const [sessionArc, setSessionArc] = useState<SessionArcChapter[]>([]);
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null);
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [activeSectionName, setActiveSectionName] = useState('');
  const [manualOverrides, setManualOverrides] = useState<string[]>([]);

  const [autoComposing, setAutoComposing] = useState(false);
  const [activeScaleKey, setActiveScaleKey] = useState<ScaleKey>(initialParams.scaleKey);
  const [progression, setProgression] = useState<PlannedChordStep[]>([]);
  const [stepStartedAt, setStepStartedAt] = useState(0);
  const [stepDurationMs, setStepDurationMs] = useState(8000);
  const [sampleState, setSampleState] = useState<SampleBankState>({
    status: 'idle',
    loaded: 0,
    total: 114,
  });

  const [savedPatches, setSavedPatches] = useState<SavedPatch[]>(() => loadPatches(initialParams));
  const [patchName, setPatchName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<SynthEngine | null>(null);
  const toastTimer = useRef<number | null>(null);
  const suppressNextSyncRef = useRef(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL || './';
    const engine = new SynthEngine(initialParams, baseUrl, initialWorld.id);
    engine.onStateChange = (info) => {
      // an app update waits while anything sounds (docs/PWA.md)
      setPlaying(info.autoComposing || info.frozen || info.recording || info.activeNotes.length > 0);
      setActiveScaleKey(info.activeScaleKey);
      setAutoComposing(info.autoComposing);
      setSampleState(info.sampleState);
      setProgression(info.progression);
      setStepStartedAt(info.stepStartedAt);
      setStepDurationMs(info.stepDurationMs);
      setActiveWorldId(info.activeWorldId);
      setActiveRecipeIdx(info.activeRecipeIdx);
      setTargetRecipeIdx(info.targetRecipeIdx);
      setRecipeProgress(info.recipeProgress);
      setChapterElapsedSec(info.chapterElapsedSec);
      setSessionScope(info.sessionScope);
      setInstrumentDrift(info.instrumentDrift);
      setDriftSpeed(info.driftSpeed);
      setSessionArc(info.sessionArc);
      setActiveStudyId(info.activeStudyId);
      setActiveSectionIdx(info.activeSectionIdx);
      setActiveSectionName(info.activeSectionName);
      setManualOverrides(info.manualOverrides);
    };
    engine.onParamsDrift = (drifted) => {
      suppressNextSyncRef.current = true;
      setParams(drifted);
    };
    engineRef.current = engine;
    setProgression(engine.getProgression());
    setSessionArc(engine.getSessionArc());
    setSampleState(engine.getSampleState());
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (suppressNextSyncRef.current) {
      suppressNextSyncRef.current = false;
      return;
    }
    engineRef.current?.setParams(params, true);
  }, [params]);

  const activeWorld = getWorldById(activeWorldId);
  const activeStudy = activeStudyId ? getSongStudyById(activeStudyId) : null;
  const scale = SCALES[activeScaleKey] ?? SCALES[params.scaleKey];

  const getVoiceLevels = useCallback(
    () => engineRef.current?.getVoiceLevels() ?? ZERO_VOICE_LEVELS,
    []
  );

  const patchParam = <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  /** Adjusts an acoustics slider and automatically marks the acoustics preset as Custom. */
  const patchAcousticSlider = <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setAcousticsPreset('custom');
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  /** Applies one of the 4 curated space presets (Room, Hall, Cathedral, Cloud) cleanly. */
  const handleSelectAcousticsPreset = (key: AcousticsPresetKey) => {
    setAcousticsPreset(key);
    if (key === 'custom') {
      notify('Custom acoustics active');
      return;
    }
    const spec = ACOUSTICS_PRESETS[key];
    setParams((prev) => ({
      ...prev,
      reverbSpace: spec.reverbSpace,
      reverbMix: spec.reverbMix,
      shimmer: spec.shimmer,
      tapeWow: spec.tapeWow,
      brightness: spec.brightness,
    }));
    notify(`Acoustics: ${spec.label}`);
  };

  const handleVoiceChange = (key: VoiceKey, value: number) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleVolumeChange = (vol: number) => {
    if (vol > 0.005) {
      preMuteVolRef.current = vol;
      if (muted) setMuted(false);
    } else {
      setMuted(true);
    }
    patchParam('master', vol);
  };

  const handleToggleMute = () => {
    if (muted || params.master <= 0.005) {
      const restore = Math.max(0.25, preMuteVolRef.current || 0.74);
      setMuted(false);
      patchParam('master', restore);
      notify('Unmuted');
    } else {
      preMuteVolRef.current = params.master;
      setMuted(true);
      patchParam('master', 0);
      notify('Muted');
    }
  };

  const handleSelectWorld = (worldId: string, recipeIdx = 0) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectWorld(worldId, recipeIdx);
    suppressNextSyncRef.current = true;
    setParams(next);
    setAcousticsPreset(next.reverbSpace);
    const w = getWorldById(worldId);
    const r = w.recipes[recipeIdx % w.recipes.length];
    notify(`${w.name} — ${r.name}`);
  };

  const handleSelectRecipe = (recipeIdx: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectRecipe(recipeIdx);
    suppressNextSyncRef.current = true;
    setParams(next);
    setAcousticsPreset(next.reverbSpace);
    const w = getWorldById(activeWorldId);
    notify(`${w.recipes[recipeIdx]?.name ?? ''}`);
  };

  const handleSelectStudy = async (studyId: string | null) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectSongStudy(studyId);
    if (next) {
      suppressNextSyncRef.current = true;
      setParams(next);
      setAcousticsPreset(next.reverbSpace);
    }
    if (studyId) {
      const st = getSongStudyById(studyId);
      if (!autoComposing) {
        await eng.toggleAutoCompose(true);
      }
      if (st) notify(`Study: ${st.title} (${st.artist})`);
    } else {
      notify('Returned to evolving Session');
    }
  };

  const handleJumpStudySection = (sectionIdx: number) => {
    const eng = engineRef.current;
    if (!eng || !activeStudy) return;
    eng.jumpToStudySection(sectionIdx);
    const sec = activeStudy.sections[sectionIdx];
    if (sec) notify(`Section: ${sec.name}`);
  };

  const handleJumpChapter = (idx: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.jumpToSessionChapter(idx);
    if (next) {
      suppressNextSyncRef.current = true;
      setParams(next);
      setAcousticsPreset(next.reverbSpace);
      const chap = sessionArc[idx];
      if (chap) notify(`Shifted to ${chap.worldName}`);
    }
  };

  const handleSelectTone = (tone: ToneMood) => {
    const spec = TONE_MOODS.find((t) => t.id === tone);
    setParams((prev) => {
      const nextScale =
        tone !== 'auto' && spec && !spec.preferredScales.includes(prev.scaleKey)
          ? spec.preferredScales[0]
          : prev.scaleKey;
      return { ...prev, toneMood: tone, scaleKey: nextScale };
    });
    if (spec) notify(`Tone: ${spec.label}`);
  };

  const handleToggleAllowedChord = (idx: number) => {
    setParams((prev) => {
      const cur = prev.allowedChords.length === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : prev.allowedChords;
      const exists = cur.includes(idx);
      let next: number[];
      if (exists) {
        if (cur.length <= 1) return prev;
        next = cur.filter((c) => c !== idx);
      } else {
        next = [...cur, idx].sort((a, b) => a - b);
      }
      return { ...prev, allowedChords: next.length === 8 ? [] : next };
    });
  };

  const handleToggleAuto = async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const on = await eng.toggleAutoCompose();
    notify(on ? (activeStudy ? `Playing ${activeStudy.title}…` : 'Session breathing…') : 'Paused');
  };

  const handleSavePatch = (e: React.FormEvent) => {
    e.preventDefault();
    const name = patchName.trim() || `${activeStudy ? activeStudy.title : activeWorld.short} mix`;
    const entry: SavedPatch = {
      id: `${Date.now()}`,
      name,
      worldId: activeWorld.id,
      params: { ...params, allowedChords: [...params.allowedChords] },
      savedAt: Date.now(),
    };
    const next = [entry, ...savedPatches];
    setSavedPatches(next);
    savePatches(next);
    setPatchName('');
    notify(`Saved "${name}"`);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (savePopoverOpen) setSavePopoverOpen(false);
        if (creditsOpen) setCreditsOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handleToggleAuto();
      }
    };
    window.addEventListener('keydown', down);
    return () => {
      window.removeEventListener('keydown', down);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savePopoverOpen, creditsOpen, activeStudy]);

  const sampleStatusText =
    params.source === 'synth'
      ? 'Pure Web Audio synthesis'
      : sampleState.status === 'ready'
        ? `320kbps studio pack ready (${sampleState.loaded}/${sampleState.total})`
        : sampleState.status === 'loading'
          ? `Loading 320kbps pack (${sampleState.loaded}/${sampleState.total})…`
          : `114 CC0 / Public Domain samples load on play`;

  const sampleDotClass =
    params.source === 'synth' ? 'synth' : sampleState.status === 'ready' ? 'ready' : 'loading';

  /** Inline Acoustics card (zero drawer/modal!) rendered inside Concept 2 workspace & mobile Acoustics tab. */
  const acousticsPanel = (
    <div className="c2-acoustics-inner">
      <div className="c2-acoustics-head">
        <span className="section-title">Acoustics</span>
      </div>

      <div className="c2-acoustics-scroll">
        <div className="seg-row-5" role="group" aria-label="Acoustics space preset">
          {(
            [
              ['room', 'Room'],
              ['hall', 'Hall'],
              ['cathedral', 'Cathedral'],
              ['infinite', 'Cloud'],
              ['custom', 'Custom'],
            ] as Array<[AcousticsPresetKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`seg-btn ${acousticsPreset === key ? 'active' : ''}`}
              onClick={() => handleSelectAcousticsPreset(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="acoustics-sliders">
          <Fader
            label="Reverb Depth"
            value={params.reverbMix}
            display={`${Math.round(params.reverbMix * 100)}%`}
            onChange={(v) => patchAcousticSlider('reverbMix', v)}
          />
          <Fader
            label="High Shimmer"
            value={params.shimmer}
            display={`${Math.round(params.shimmer * 100)}%`}
            onChange={(v) => patchAcousticSlider('shimmer', v)}
          />
          <Fader
            label="Tape Wobble"
            value={params.tapeWow}
            display={`${Math.round(params.tapeWow * 100)}%`}
            onChange={(v) => patchAcousticSlider('tapeWow', v)}
          />
          <Fader
            label="Tone Brightness"
            value={params.brightness}
            display={`${Math.round(params.brightness * 100)}%`}
            onChange={(v) => patchAcousticSlider('brightness', v)}
          />
          <Fader
            label="Chord Speed"
            value={params.pace}
            min={3.2}
            max={18}
            step={0.2}
            display={`${params.pace.toFixed(1)}s`}
            onChange={(v) => patchParam('pace', v)}
          />
        </div>

        {!activeStudy && (
          <div className="acoustics-sub-block">
            <div className="section-head-row">
              <span className="section-title">Emotional Tone</span>
              <button
                type="button"
                className={`prog-mini-btn ${params.evolveKeys ? 'active' : ''}`}
                onClick={() => {
                  const next = !params.evolveKeys;
                  patchParam('evolveKeys', next);
                  notify(next ? 'Auto key evolution on' : `Locked to ${scale.label}`);
                }}
              >
                {params.evolveKeys ? <Unlock size={12} /> : <Lock size={12} />}
                <span>{params.evolveKeys ? 'Auto Keys' : 'Key Locked'}</span>
              </button>
            </div>
            <div className="tone-grid" role="group" aria-label="Emotional tone">
              {TONE_MOODS.map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  className={`tone-pill ${params.toneMood === tm.id ? 'active' : ''}`}
                  onClick={() => handleSelectTone(tm.id)}
                  title={tm.description}
                >
                  {tm.short}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="acoustics-sub-block">
          <button
            type="button"
            className="accordion-trigger"
            onClick={() => setFineTuningOpen((v) => !v)}
            aria-expanded={fineTuningOpen}
          >
            <span className="section-title" style={{ color: 'var(--text)' }}>
              Fine Tuning &amp; Key Lock
            </span>
            {fineTuningOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>

          {fineTuningOpen && (
            <div className="fine-tuning-body">
              <div className="seg-row-2" role="group" aria-label="Voice source">
                {(['hybrid', 'synth'] as EngineSource[]).map((src) => (
                  <button
                    key={src}
                    type="button"
                    className={`seg-btn ${params.source === src ? 'active' : ''}`}
                    onClick={() => {
                      patchParam('source', src);
                      notify(src === 'hybrid' ? 'Hybrid 320kbps Samples' : 'Pure Web Audio Synthesis');
                    }}
                  >
                    {src === 'hybrid' ? 'Hybrid Samples' : 'Pure Synth'}
                  </button>
                ))}
              </div>
              <div className="source-status">
                <span>
                  <span className={`source-dot ${sampleDotClass}`} />
                  {sampleStatusText}
                </span>
              </div>

              <select
                className="select-input"
                value={activeScaleKey}
                onChange={(e) => {
                  const nextKey = e.target.value as ScaleKey;
                  setActiveScaleKey(nextKey);
                  patchParam('scaleKey', nextKey);
                }}
                aria-label="Musical key"
              >
                {SCALE_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="accordion-trigger"
                onClick={() => setRestrictOpen((v) => !v)}
                aria-expanded={restrictOpen}
              >
                <span>
                  Restrict Chords{' '}
                  <span className="mono" style={{ color: 'var(--text-dim)', fontSize: 12 }}>
                    ({params.allowedChords.length === 0 ? 'all 8' : `${params.allowedChords.length}/8`})
                  </span>
                </span>
                {restrictOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>

              {restrictOpen && (
                <div className="restrict-box">
                  <div className="restrict-grid">
                    {scale.chords.map((ch, idx) => {
                      const enabled =
                        params.allowedChords.length === 0 || params.allowedChords.includes(idx);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          className={`seg-btn ${enabled ? 'active' : ''}`}
                          onClick={() => handleToggleAllowedChord(idx)}
                          title={ch.feeling}
                        >
                          {ch.symbol}
                        </button>
                      );
                    })}
                  </div>
                  {params.allowedChords.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => patchParam('allowedChords', [])}
                    >
                      Allow all chords
                    </button>
                  )}
                </div>
              )}

              <Fader
                label="Tape Warmth"
                value={params.warmth}
                display={`${Math.round(params.warmth * 100)}%`}
                onChange={(v) => patchAcousticSlider('warmth', v)}
              />
              <Fader
                label="Stereo Echo"
                value={params.echoMix}
                display={`${Math.round(params.echoMix * 100)}%`}
                onChange={(v) => patchAcousticSlider('echoMix', v)}
              />
              <Fader
                label="String Register"
                value={params.formant}
                display={params.formant < 0.36 ? 'Cello' : params.formant > 0.66 ? 'Violin' : 'Chamber'}
                onChange={(v) => patchParam('formant', v)}
              />
              <Fader
                label="Felt Damping"
                value={params.felt}
                display={`${Math.round(params.felt * 100)}%`}
                onChange={(v) => patchParam('felt', v)}
              />
              <Fader
                label="Key-Bed Foley"
                value={params.foley}
                display={`${Math.round(params.foley * 100)}%`}
                onChange={(v) => patchParam('foley', v)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="shell">
      {/* MAIN CONCEPT 2 WORKSPACE (Persistent Left Library Rail | Session + Instruments + Acoustics | Full-Width Bottom 3D Graph) */}
      <main className="c2-main">
        <LivingStage
          activeWorldId={activeWorldId}
          activeRecipeIdx={activeRecipeIdx}
          targetRecipeIdx={targetRecipeIdx}
          recipeProgress={recipeProgress}
          chapterElapsedSec={chapterElapsedSec}
          sessionScope={sessionScope}
          instrumentDrift={instrumentDrift}
          driftSpeed={driftSpeed}
          sessionArc={sessionArc}
          activeStudyId={activeStudyId}
          activeSectionIdx={activeSectionIdx}
          activeSectionName={activeSectionName}
          manualOverrides={manualOverrides}
          params={params}
          progression={progression}
          activeScaleLabel={scale.label}
          autoComposing={autoComposing}
          stepStartedAt={stepStartedAt}
          stepDurationMs={stepDurationMs}
          analyser={engineRef.current?.getAnalyser() ?? null}
          getVoiceLevels={getVoiceLevels}
          acousticsSlot={acousticsPanel}
          onSelectWorld={handleSelectWorld}
          onSelectRecipe={handleSelectRecipe}
          onSelectStudy={(id) => void handleSelectStudy(id)}
          onJumpStudySection={handleJumpStudySection}
          onJumpChapter={handleJumpChapter}
          onChangeScope={(sc) => {
            engineRef.current?.setSessionScope(sc);
            notify(
              sc === 'stay'
                ? 'Staying in current World'
                : sc === 'nearby'
                  ? 'Drifting gently to neighboring Worlds'
                  : 'Drifting across all 8 Worlds'
            );
          }}
          onChangeDriftSpeed={(m) => {
            engineRef.current?.setDriftSpeed(m);
            notify(`Evolution speed ${m}×`);
          }}
          onRefreshSession={() => {
            engineRef.current?.refreshSessionArc();
            notify('Planned fresh session');
          }}
          onJumpStep={(idx) => void engineRef.current?.jumpToPlannedStep(idx)}
          onRegenerateArc={() => {
            engineRef.current?.regenerateProgression();
            notify('Generated fresh upcoming chords');
          }}
          onChangeVoice={handleVoiceChange}
          onToggleInstrumentDrift={() => {
            const next = !instrumentDrift;
            engineRef.current?.setInstrumentDrift(next);
            notify(next ? 'Auto Drift resumed' : 'Instrument mix locked');
          }}
        />
      </main>

      {/* VERY BOTTOM BAR: Save & Credits LEFT | Wider/Taller Hero Play CENTER | Mute + Volume RIGHT */}
      <footer className="c2-bottom-bar" aria-label="Playback and utility controls">
        {/* LEFT: Inline Non-Modal Save Popover + Polished Credits Trigger */}
        <div className="c2-bar-left">
          <div className="c2-save-anchor">
            <button
              type="button"
              className={`btn btn-sm ${savePopoverOpen ? 'btn-primary' : ''}`}
              onClick={() => setSavePopoverOpen((v) => !v)}
              title="Save or load custom mixes"
              aria-expanded={savePopoverOpen}
            >
              <Bookmark size={14} />
              <span className="c2-bar-label">
                Save{savedPatches.length > 0 ? ` (${savedPatches.length})` : ''}
              </span>
            </button>

            {savePopoverOpen && (
              <div className="c2-save-popover" role="region" aria-label="Saved mixes">
                <div className="c2-popover-head">
                  <span className="section-title" style={{ color: 'var(--text)' }}>
                    Saved Mixes
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setSavePopoverOpen(false)}
                    aria-label="Close saved mixes"
                  >
                    <X size={15} />
                  </button>
                </div>
                <form className="save-row" onSubmit={handleSavePatch}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Name this mix…"
                    value={patchName}
                    onChange={(e) => setPatchName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                </form>
                {savedPatches.length === 0 ? (
                  <p className="helper">Dial in any instrument or acoustics balance and save it here.</p>
                ) : (
                  <div className="patch-list">
                    {savedPatches.map((pt) => (
                      <div key={pt.id} className="patch-item">
                        <button
                          type="button"
                          className="patch-load"
                          onClick={() => {
                            setParams({ ...pt.params, allowedChords: [...pt.params.allowedChords] });
                            setAcousticsPreset('custom');
                            notify(`Loaded "${pt.name}"`);
                            setSavePopoverOpen(false);
                          }}
                        >
                          <span className="patch-name">{pt.name}</span>
                          <span className="patch-meta mono">{SCALES[pt.params.scaleKey]?.label ?? ''}</span>
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete ${pt.name}`}
                          onClick={() => {
                            const next = savedPatches.filter((x) => x.id !== pt.id);
                            setSavedPatches(next);
                            savePatches(next);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setCreditsOpen(true)}
            title="Sample credits and app version"
          >
            <Info size={14} />
            <span className="c2-bar-label">Credits</span>
            <UpdateDot />
          </button>
        </div>

        {/* CENTER: Wider & Taller Tactile Play/Pause Hero Button */}
        <div className="c2-bar-center">
          <button
            type="button"
            className={`c2-play-hero ${autoComposing ? 'playing' : ''}`}
            onClick={() => void handleToggleAuto()}
            title="Play or pause (Space)"
          >
            {autoComposing ? <Pause size={17} /> : <Play size={17} />}
            <span>{autoComposing ? 'Pause' : 'Play'}</span>
          </button>
        </div>

        {/* RIGHT: Mute Toggle + Master Volume Slider */}
        <div className="c2-bar-right">
          <div className="volume-cluster">
            <button
              type="button"
              className={`icon-btn ${muted || params.master <= 0.005 ? 'active' : ''}`}
              onClick={handleToggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted || params.master <= 0.005 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <input
              type="range"
              className="fader volume-slider c2-vol-slider"
              min={0}
              max={1}
              step={0.01}
              value={params.master}
              aria-label="Master volume"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
            />
            <span className="volume-pct mono">{Math.round(params.master * 100)}%</span>
          </div>
        </div>
      </footer>

      {/* POLISHED STUDIO SAMPLE & DSP CREDITS MODAL */}
      {creditsOpen && (
        <div
          className="library-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Studio sample and DSP credits"
          onClick={() => setCreditsOpen(false)}
        >
          <div className="c2-credits-modal" onClick={(e) => e.stopPropagation()}>
            <div className="c2-credits-head">
              <div>
                <div className="c2-credits-title-row">
                  <span className="c2-credits-dot" />
                  <h2 className="c2-credits-title serif">Studio Sample &amp; DSP Credits</h2>
                </div>
                <p className="c2-credits-sub">
                  114 bundled 320kbps stereo samples · 100% CC0-1.0 &amp; Public Domain · Zero copyrighted audio
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCreditsOpen(false)}
                aria-label="Close sample credits"
              >
                <X size={17} />
              </button>
            </div>

            <div className="c2-credits-body">
              <div className="c2-credits-stats">
                <div className="c2-stat-card">
                  <span className="c2-stat-val mono" style={{ color: 'var(--accent)' }}>
                    114
                  </span>
                  <span className="c2-stat-lbl">320kbps Stereo Zones</span>
                </div>
                <div className="c2-stat-card">
                  <span className="c2-stat-val mono" style={{ color: '#87c49a' }}>
                    100% CC0
                  </span>
                  <span className="c2-stat-lbl">Public Domain Verified</span>
                </div>
                <div className="c2-stat-card">
                  <span className="c2-stat-val mono" style={{ color: '#7fc8d6' }}>
                    Offline PWA
                  </span>
                  <span className="c2-stat-lbl">Local Web Audio DSP</span>
                </div>
              </div>

              <div className="c2-credits-grid">
                {VOICE_CREDITS.map((vc) => (
                  <div key={vc.id} className="c2-credit-card">
                    <div className="c2-credit-top">
                      <span className="credit-name">{vc.name}</span>
                      <span className="c2-credit-badge mono">
                        {vc.kind === 'synthesis' ? 'Original DSP' : 'CC0 / PD'}
                      </span>
                    </div>
                    <span className="credit-lic mono">{vc.license}</span>
                    <span className="credit-notes">{vc.notes}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="c2-credits-foot">
              <BuildLabel />
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
