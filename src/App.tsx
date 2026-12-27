import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Lock,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
  Unlock,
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

const STORAGE_KEY = 'synth.patches.v3';
const LEGACY_STORAGE_KEY = 'synth.patches.v2';

function hydrateParams(raw: Partial<SynthParams>, fallback: SynthParams): SynthParams {
  return {
    ...fallback,
    ...raw,
    source: raw.source === 'synth' ? 'synth' : 'hybrid',
    malletMix: typeof raw.malletMix === 'number' ? raw.malletMix : fallback.malletMix,
    clarinetMix: typeof raw.clarinetMix === 'number' ? raw.clarinetMix : fallback.clarinetMix,
    pluckMix: typeof raw.pluckMix === 'number' ? raw.pluckMix : fallback.pluckMix,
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
  clarinetMix: 0,
  pluckMix: 0,
  subMix: 0,
};

export default function App() {
  const initialWorld = WORLDS[0]; // Cathedral Strings
  const initialParams = initialWorld.recipes[0].params;

  const [params, setParams] = useState<SynthParams>(() => ({
    ...initialParams,
    allowedChords: [...initialParams.allowedChords],
  }));
  const [railOpen, setRailOpen] = useState(false);
  const [fineTuningOpen, setFineTuningOpen] = useState(false);
  const [restrictOpen, setRestrictOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);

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
  const [manualOverrides, setManualOverrides] = useState<string[]>([]);

  const [autoComposing, setAutoComposing] = useState(false);
  const [activeScaleKey, setActiveScaleKey] = useState<ScaleKey>(initialParams.scaleKey);
  const [progression, setProgression] = useState<PlannedChordStep[]>([]);
  const [stepStartedAt, setStepStartedAt] = useState(0);
  const [stepDurationMs, setStepDurationMs] = useState(8000);
  const [sampleState, setSampleState] = useState<SampleBankState>({
    status: 'idle',
    loaded: 0,
    total: 80,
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
  const accentColor = activeStudy ? activeStudy.accent : activeWorld.accent;
  const scale = SCALES[activeScaleKey] ?? SCALES[params.scaleKey];

  const getVoiceLevels = useCallback(
    () => engineRef.current?.getVoiceLevels() ?? ZERO_VOICE_LEVELS,
    []
  );

  const patchParam = <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleVoiceChange = (key: VoiceKey, value: number) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectWorld = (worldId: string, recipeIdx = 0) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectWorld(worldId, recipeIdx);
    suppressNextSyncRef.current = true;
    setParams(next);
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

  const handleJumpChapter = (idx: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.jumpToSessionChapter(idx);
    if (next) {
      suppressNextSyncRef.current = true;
      setParams(next);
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
    const name = patchName.trim() || `${activeWorld.short} mix`;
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
      if (e.key === 'Escape' && railOpen) {
        setRailOpen(false);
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
  }, [railOpen, activeStudy]);

  const sampleStatusText =
    params.source === 'synth'
      ? 'Pure Web Audio synthesis'
      : sampleState.status === 'ready'
        ? `320kbps studio pack ready (${sampleState.loaded}/${sampleState.total})`
        : sampleState.status === 'loading'
          ? `Loading 320kbps studio pack (${sampleState.loaded}/${sampleState.total})…`
          : `80 studio 320kbps samples load on play`;

  const sampleDotClass =
    params.source === 'synth' ? 'synth' : sampleState.status === 'ready' ? 'ready' : 'loading';

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke={accentColor} strokeOpacity="0.45" strokeWidth="1.4" />
              <path d="M4 13 Q8 6 12 12 T20 11" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="brand-title">synth</h1>
          <span className="brand-sub">Evolving Ambient &amp; Chamber Worlds</span>
        </div>

        <div className="topbar-center">
          <button
            type="button"
            className={`btn btn-listen ${autoComposing ? 'btn-primary' : ''}`}
            onClick={() => void handleToggleAuto()}
            title="Start or pause playback (Space)"
          >
            {autoComposing ? <Pause size={14} /> : <Play size={14} />}
            <span>{autoComposing ? 'Pause' : 'Listen'}</span>
          </button>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              engineRef.current?.releaseAll();
              void engineRef.current?.toggleAutoCompose(false);
              notify('Fading to silence');
            }}
            title="Fade all voices to silence"
            aria-label="Silence"
          >
            <VolumeX size={17} />
          </button>
          <button
            type="button"
            className={`icon-btn mobile-rail-toggle ${railOpen ? 'active' : ''}`}
            onClick={() => setRailOpen((v) => !v)}
            aria-label="Toggle Sound Controls"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <main className="main-stage">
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
            manualOverrides={manualOverrides}
            params={params}
            progression={progression}
            activeScaleLabel={scale.label}
            autoComposing={autoComposing}
            stepStartedAt={stepStartedAt}
            stepDurationMs={stepDurationMs}
            analyser={engineRef.current?.getAnalyser() ?? null}
            getVoiceLevels={getVoiceLevels}
            onSelectWorld={handleSelectWorld}
            onSelectRecipe={handleSelectRecipe}
            onSelectStudy={(id) => void handleSelectStudy(id)}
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

        {railOpen && <div className="rail-backdrop" onClick={() => setRailOpen(false)} />}

        <aside className={`rail ${railOpen ? 'open' : ''}`} aria-label="Sound and space controls">
          <div className="rail-head-single">
            <span className="rail-head-title">
              <SlidersHorizontal size={14} /> Sound &amp; Space
            </span>
            <button
              type="button"
              className="rail-close-btn"
              onClick={() => setRailOpen(false)}
              aria-label="Close controls drawer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="rail-scroll">
            {/* 1. Emotional Tone (Session Mode) */}
            {!activeStudy && (
              <section className="section">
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
                    title={params.evolveKeys ? 'Auto-modulating across related keys' : 'Key locked'}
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
              </section>
            )}

            {/* 2. Room Acoustics & Character (Every control works immediately & stays locked when edited!) */}
            <section className="section">
              <span className="section-title">Room Acoustics &amp; Tone</span>
              <div className="seg-row" role="group" aria-label="Room acoustics">
                {(['room', 'hall', 'cathedral', 'infinite'] as ReverbSpace[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`seg-btn ${params.reverbSpace === sp ? 'active' : ''}`}
                    onClick={() => {
                      patchParam('reverbSpace', sp);
                      notify(`Room acoustics: ${sp === 'infinite' ? 'Cloud' : sp[0].toUpperCase() + sp.slice(1)}`);
                    }}
                  >
                    {sp === 'infinite' ? 'Cloud' : sp[0].toUpperCase() + sp.slice(1)}
                  </button>
                ))}
              </div>

              <Fader
                label="Reverb Depth"
                hint="How dry & intimate vs. cavernous the room feels"
                value={params.reverbMix}
                display={`${Math.round(params.reverbMix * 100)}%`}
                onChange={(v) => patchParam('reverbMix', v)}
              />
              <Fader
                label="High Shimmer"
                hint="Soft octave-up glassy halo in the reverb tail"
                value={params.shimmer}
                display={`${Math.round(params.shimmer * 100)}%`}
                onChange={(v) => patchParam('shimmer', v)}
              />
              <Fader
                label="Tape Wobble"
                hint="Vintage analog pitch drift & wow/flutter"
                value={params.tapeWow}
                display={`${Math.round(params.tapeWow * 100)}%`}
                onChange={(v) => patchParam('tapeWow', v)}
              />
              <Fader
                label="Tone Brightness"
                hint="Dark & velvet ↔ Bright & airy"
                value={params.brightness}
                display={`${Math.round(params.brightness * 100)}%`}
                onChange={(v) => patchParam('brightness', v)}
              />
              <Fader
                label="Chord Speed"
                hint="How long each chord breathes before moving on"
                value={params.pace}
                min={3.2}
                max={18}
                step={0.2}
                display={`${params.pace.toFixed(1)}s`}
                onChange={(v) => patchParam('pace', v)}
              />
              <Fader
                label="Volume"
                hint="Overall listening loudness"
                value={params.master}
                display={`${Math.round(params.master * 100)}%`}
                onChange={(v) => patchParam('master', v)}
              />
            </section>

            {/* 3. Collapsible Fine Tuning & Harmony Lock */}
            <section className="section">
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
                          notify(
                            src === 'hybrid'
                              ? 'Hybrid 320kbps Studio Samples'
                              : 'Pure Web Audio Synthesis'
                          );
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
                            params.allowedChords.length === 0 ||
                            params.allowedChords.includes(idx);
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

                  <Fader label="Attack Swell" value={params.attack} min={0.05} max={10} step={0.05} display={`${params.attack.toFixed(1)}s`} onChange={(v) => patchParam('attack', v)} />
                  <Fader label="Release Tail" value={params.release} min={0.6} max={14} step={0.1} display={`${params.release.toFixed(1)}s`} onChange={(v) => patchParam('release', v)} />
                  <Fader label="Body (Horn/Cello → Viola)" value={params.formant} display={`${Math.round(params.formant * 100)}%`} onChange={(v) => patchParam('formant', v)} />
                  <Fader label="Ensemble Detune" value={params.detune} min={2} max={26} step={0.5} display={`${params.detune.toFixed(1)}¢`} onChange={(v) => patchParam('detune', v)} />
                  <Fader label="Felt Openness" value={params.felt} display={`${Math.round(params.felt * 100)}%`} onChange={(v) => patchParam('felt', v)} />
                  <Fader label="Key-Bed Foley" value={params.foley} display={`${Math.round(params.foley * 100)}%`} onChange={(v) => patchParam('foley', v)} />
                  <Fader label="Dark Tape Echo" value={params.echoMix} display={`${Math.round(params.echoMix * 100)}%`} onChange={(v) => patchParam('echoMix', v)} />
                  <Fader label="Tape Saturation" value={params.warmth} display={`${Math.round(params.warmth * 100)}%`} onChange={(v) => patchParam('warmth', v)} />
                  <Fader label="Room Air / Floor" value={params.airMix} display={`${Math.round(params.airMix * 100)}%`} onChange={(v) => patchParam('airMix', v)} />
                </div>
              )}
            </section>

            {/* 4. Save Custom Mix */}
            <section className="section">
              <span className="section-title">Save Custom Mix</span>
              <form onSubmit={handleSavePatch} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="text-input"
                  placeholder="e.g. Late Solaris Felt"
                  value={patchName}
                  onChange={(e) => setPatchName(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">
                  <Bookmark size={13} /> Save
                </button>
              </form>

              {savedPatches.map((sp) => (
                <div key={sp.id} className="saved-item">
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      cursor: 'pointer',
                      padding: 0,
                      flex: 1,
                    }}
                    onClick={() => {
                      setParams(hydrateParams(sp.params, initialParams));
                      notify(`Loaded "${sp.name}"`);
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{sp.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                      {SCALES[sp.params.scaleKey]?.label ?? sp.params.scaleKey} · {sp.params.reverbSpace}
                    </div>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={() => {
                      const next = savedPatches.filter((p) => p.id !== sp.id);
                      setSavedPatches(next);
                      savePatches(next);
                    }}
                    aria-label="Delete saved mix"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </section>

            {/* 5. Open-License Sample Credits */}
            <section className="section">
              <button
                type="button"
                className="accordion-trigger"
                onClick={() => setCreditsOpen((v) => !v)}
                aria-expanded={creditsOpen}
              >
                <span className="section-title" style={{ color: 'var(--text-muted)' }}>
                  Sample Credits (80 · CC0 / CC-BY)
                </span>
                {creditsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>

              {creditsOpen && (
                <div className="fine-tuning-body">
                  {VOICE_CREDITS.map((v) => (
                    <div key={v.id} className="note-card">
                      <div className="note-card-head">
                        <h3 style={{ fontSize: 13.5 }}>{v.name}</h3>
                        <span className={`badge ${v.kind === 'hybrid-sample-live' ? 'badge-hybrid' : 'badge-high'}`}>
                          {v.kind === 'hybrid-sample-live' ? 'Live Pack' : 'DSP'}
                        </span>
                      </div>
                      <p>{v.notes}</p>
                      <p className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                        {v.license}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </aside>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
