import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Circle,
  Pause,
  Play,
  SlidersHorizontal,
  Snowflake,
  Square,
  Trash2,
  VolumeX,
  X,
} from 'lucide-react';
import { SynthEngine } from './audio/engine';
import { buildKeyboardNotes, SCALE_LIST, SCALES, voiceLeadChord } from './audio/harmony';
import type { SampleBankState } from './audio/samples';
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
import { HarmonicArcGraph } from './components/HarmonicArcGraph';
import { InstrumentRadar } from './components/InstrumentRadar';
import { WorldStage } from './components/WorldStage';

const STORAGE_KEY = 'synth.patches.v3';
const LEGACY_STORAGE_KEY = 'synth.patches.v2';

const KEY_MAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
};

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
  value,
  min = 0,
  max = 1,
  step = 0.01,
  display,
  onChange,
}: {
  label: string;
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
    </label>
  );
}

export default function App() {
  const initialWorld = WORLDS[0]; // Cathedral Strings
  const initialParams = initialWorld.recipes[0].params;

  const [params, setParams] = useState<SynthParams>(() => ({
    ...initialParams,
    allowedChords: [...initialParams.allowedChords],
  }));
  const [railTab, setRailTab] = useState<'sound' | 'notes'>('sound');
  const [railOpen, setRailOpen] = useState(false);
  const [fineTuningOpen, setFineTuningOpen] = useState(false);
  const [restrictOpen, setRestrictOpen] = useState(false);

  // Live Session -> World -> Recipe state mirrored from SynthEngine
  const [activeWorldId, setActiveWorldId] = useState<string>(initialWorld.id);
  const [activeRecipeIdx, setActiveRecipeIdx] = useState(0);
  const [targetRecipeIdx, setTargetRecipeIdx] = useState(1);
  const [recipeProgress, setRecipeProgress] = useState(0);
  const [chapterElapsedSec, setChapterElapsedSec] = useState(0);
  const [sessionScope, setSessionScope] = useState<SessionScope>('nearby');
  const [instrumentDrift, setInstrumentDrift] = useState(true);
  const [driftSpeed, setDriftSpeed] = useState(1);
  const [sessionArc, setSessionArc] = useState<SessionArcChapter[]>([]);

  const [autoComposing, setAutoComposing] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [activeChordRoman, setActiveChordRoman] = useState('');
  const [activeScaleKey, setActiveScaleKey] = useState<ScaleKey>(initialParams.scaleKey);
  const [progression, setProgression] = useState<PlannedChordStep[]>([]);
  const [stepStartedAt, setStepStartedAt] = useState(0);
  const [stepDurationMs, setStepDurationMs] = useState(8000);
  const [sampleState, setSampleState] = useState<SampleBankState>({
    status: 'idle',
    loaded: 0,
    total: 41,
  });

  const [activeNotes, setActiveNotes] = useState<number[]>([]);
  const [pressedKeys, setPressedKeys] = useState<Set<number>>(new Set());
  const [savedPatches, setSavedPatches] = useState<SavedPatch[]>(() => loadPatches(initialParams));
  const [patchName, setPatchName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<SynthEngine | null>(null);
  const lastChordRef = useRef<number[] | null>(null);
  const toastTimer = useRef<number | null>(null);
  const railScrollRef = useRef<HTMLDivElement | null>(null);
  // Prevent echo loop when Auto-Drift updates React params
  const suppressNextSyncRef = useRef(false);

  useEffect(() => {
    if (railScrollRef.current) railScrollRef.current.scrollTop = 0;
  }, [railTab]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL || './';
    const engine = new SynthEngine(initialParams, baseUrl, initialWorld.id);
    engine.onStateChange = (info) => {
      setActiveChordRoman(info.chordRoman);
      setActiveScaleKey(info.activeScaleKey);
      setActiveNotes(info.activeNotes);
      setAutoComposing(info.autoComposing);
      setFrozen(info.frozen);
      setRecording(info.recording);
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
    engineRef.current?.setParams(params);
  }, [params]);

  const activeWorld = getWorldById(activeWorldId);
  const scale = SCALES[activeScaleKey] ?? SCALES[params.scaleKey];
  const keyboardStart = Math.max(41, Math.min(53, scale.rootMidi));
  const keyboardNotes = useMemo(() => buildKeyboardNotes(keyboardStart, 18), [keyboardStart]);

  const patchParam = <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleVoiceChange = (key: VoiceKey, value: number) => {
    // Manually shaping a dry voice smoothly updates the mix (and keeps Auto Drift off only if user locks it, or updates origin cleanly)
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectWorld = (worldId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectWorld(worldId);
    suppressNextSyncRef.current = true;
    setParams(next);
    const w = getWorldById(worldId);
    notify(`${w.name} — ${w.recipes[0].name}`);
  };

  const handleSelectRecipe = (recipeIdx: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.selectRecipe(recipeIdx);
    suppressNextSyncRef.current = true;
    setParams(next);
    const w = getWorldById(activeWorldId);
    notify(`Recipe: ${w.recipes[recipeIdx]?.name ?? ''}`);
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

  const handlePlayChord = async (
    roman: string,
    symbol: string,
    label: string,
    feeling: string,
    midi: number[]
  ) => {
    const voiced = voiceLeadChord(lastChordRef.current, midi);
    lastChordRef.current = voiced;
    setActiveChordRoman(roman);
    await engineRef.current?.playChord(voiced, label, roman, true, symbol, feeling);
  };

  const handleToggleAuto = async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const on = await eng.toggleAutoCompose();
    notify(on ? 'Session breathing…' : 'Session paused');
  };

  const handleToggleFreeze = async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const res = await eng.toggleFreeze();
    if (res.frozen) {
      notify(
        res.hasPaulStretchCloud
          ? 'PaulStretch spectral cloud frozen'
          : 'Chord frozen into infinite cloud'
      );
    } else {
      notify('Cloud released');
    }
  };

  const handleToggleRecord = async () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (!recording) {
      await eng.startRecording();
      notify('Recording stereo WAV…');
    } else {
      const blob = eng.stopRecording();
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `synth-${activeWorld.id}-${Date.now()}.wav`;
        a.click();
        URL.revokeObjectURL(url);
        notify('Saved WAV recording');
      }
    }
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

  // Laptop keyboard playback + Escape closes mobile drawer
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
        return;
      }
      const offset = KEY_MAP[e.key.toLowerCase()];
      if (offset === undefined) return;
      const midi = keyboardStart + offset;
      setPressedKeys((prev) => new Set(prev).add(midi));
      void engineRef.current?.noteOn(midi);
    };
    const up = (e: KeyboardEvent) => {
      const offset = KEY_MAP[e.key.toLowerCase()];
      if (offset === undefined) return;
      const midi = keyboardStart + offset;
      setPressedKeys((prev) => {
        const n = new Set(prev);
        n.delete(midi);
        return n;
      });
      engineRef.current?.noteOff(midi);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyboardStart, railOpen]);

  const whiteKeys = keyboardNotes.filter((k) => !k.isSharp);
  const blackKeysWithPos = useMemo(() => {
    let whiteIdx = 0;
    const out: Array<{ midi: number; name: string; leftPct: number }> = [];
    for (const k of keyboardNotes) {
      if (!k.isSharp) {
        whiteIdx++;
      } else if (whiteIdx > 0 && whiteIdx < whiteKeys.length) {
        out.push({
          midi: k.midi,
          name: k.name,
          leftPct: (whiteIdx / Math.max(1, whiteKeys.length)) * 100,
        });
      }
    }
    return out;
  }, [keyboardNotes, whiteKeys.length]);

  const activeSet = useMemo(() => {
    const s = new Set(activeNotes);
    pressedKeys.forEach((m) => s.add(m));
    return s;
  }, [activeNotes, pressedKeys]);

  const sampleStatusText =
    params.source === 'synth'
      ? 'Pure Web Audio synthesis'
      : sampleState.status === 'ready'
        ? `CC0 studio samples ready (${sampleState.loaded}/${sampleState.total})`
        : sampleState.status === 'loading'
          ? `Loading CC0 pack (${sampleState.loaded}/${sampleState.total})…`
          : `41 CC0 studio samples load on first note`;

  const sampleDotClass =
    params.source === 'synth' ? 'synth' : sampleState.status === 'ready' ? 'ready' : 'loading';

  return (
    <div className="shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke={activeWorld.accent} strokeOpacity="0.45" strokeWidth="1.4" />
              <path d="M4 13 Q8 6 12 12 T20 11" stroke={activeWorld.accent} strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="brand-title">synth</h1>
          <span className="brand-sub">Evolving Ambient &amp; Chamber Worlds</span>
        </div>

        <div className="topbar-center">
          <button
            type="button"
            className={`btn ${autoComposing ? 'btn-primary' : ''}`}
            onClick={() => void handleToggleAuto()}
            title="Start or pause evolving session (Space)"
          >
            {autoComposing ? <Pause size={13} /> : <Play size={13} />}
            <span>{autoComposing ? 'Playing' : 'Listen'}</span>
          </button>

          <button
            type="button"
            className={`btn ${frozen ? 'btn-active-mist' : ''}`}
            onClick={() => void handleToggleFreeze()}
            title="PaulStretch Freeze — turn live audio into an endless phase-smeared cloud"
          >
            <Snowflake size={13} />
            <span>{frozen ? 'Frozen' : 'Freeze'}</span>
          </button>

          <button
            type="button"
            className={`btn ${recording ? 'btn-recording' : ''}`}
            onClick={() => void handleToggleRecord()}
            title={recording ? 'Stop & download WAV' : 'Record live stereo WAV'}
          >
            {recording ? <Square size={11} fill="currentColor" /> : <Circle size={11} fill="currentColor" />}
            <span>{recording ? 'Save WAV' : 'Rec'}</span>
          </button>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              engineRef.current?.releaseAll();
              void engineRef.current?.toggleAutoCompose(false);
              setActiveChordRoman('');
              notify('Fading to silence');
            }}
            title="Silence all voices"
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
        {/* Main Instrument Stage */}
        <main className="main-stage">
          {/* 1. Session Meta-Arc + 6 Album Worlds + Active Recipes */}
          <WorldStage
            activeWorldId={activeWorldId}
            activeRecipeIdx={activeRecipeIdx}
            targetRecipeIdx={targetRecipeIdx}
            recipeProgress={recipeProgress}
            chapterElapsedSec={chapterElapsedSec}
            sessionScope={sessionScope}
            instrumentDrift={instrumentDrift}
            driftSpeed={driftSpeed}
            sessionArc={sessionArc}
            params={params}
            analyser={engineRef.current?.getAnalyser() ?? null}
            onSelectWorld={handleSelectWorld}
            onSelectRecipe={handleSelectRecipe}
            onJumpChapter={handleJumpChapter}
            onChangeScope={(sc) => {
              engineRef.current?.setSessionScope(sc);
              notify(
                sc === 'stay'
                  ? 'Staying in current World'
                  : sc === 'nearby'
                    ? 'Drifting gently to neighboring Worlds'
                    : 'Full multi-World journey'
              );
            }}
            onChangeDriftSpeed={(m) => {
              engineRef.current?.setDriftSpeed(m);
              notify(`Evolution speed ${m}×`);
            }}
            onRefreshSession={() => {
              engineRef.current?.refreshSessionArc();
              notify('Planned fresh session journey');
            }}
          />

          {/* 2. Emotional Elevation Curve + Voice-Leading Strands + Tone Selector */}
          <HarmonicArcGraph
            progression={progression}
            activeScaleLabel={scale.label}
            toneMood={params.toneMood}
            evolveKeys={params.evolveKeys}
            autoComposing={autoComposing}
            stepStartedAt={stepStartedAt}
            stepDurationMs={stepDurationMs}
            restrictedCount={params.allowedChords.length}
            accentColor={activeWorld.accent}
            onJumpStep={(idx) => void engineRef.current?.jumpToPlannedStep(idx)}
            onSelectTone={handleSelectTone}
            onToggleEvolveKeys={() => {
              const next = !params.evolveKeys;
              patchParam('evolveKeys', next);
              notify(next ? 'Auto key evolution on' : `Locked to ${scale.label}`);
            }}
            onRegenerate={() => {
              engineRef.current?.regenerateProgression();
              notify('Planned fresh emotional arc');
            }}
          />

          {/* 3. Playable Chord Pads (Plain-English primary + chord sub-label) & Touch Keyboard */}
          <section className="perform-deck" aria-label="Playable instrument">
            <div className="chord-grid">
              {scale.chords.map((ch, idx) => {
                const isExcluded =
                  params.allowedChords.length > 0 && !params.allowedChords.includes(idx);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`chord-pad ${activeChordRoman === ch.roman ? 'active' : ''} ${
                      isExcluded ? 'muted-degree' : ''
                    }`}
                    onClick={() =>
                      void handlePlayChord(ch.roman, ch.symbol, ch.label, ch.feeling, ch.midi)
                    }
                    title={`${ch.feeling} — ${ch.symbol} (${ch.roman})`}
                  >
                    <span className="chord-pad-feeling">{ch.feeling}</span>
                    <span className="chord-pad-label mono">{ch.symbol}</span>
                  </button>
                );
              })}
            </div>

            <div className="keyboard-strip" role="group" aria-label="Touch keyboard">
              {whiteKeys.map((k) => (
                <button
                  key={k.midi}
                  type="button"
                  className={`key-white ${activeSet.has(k.midi) ? 'active' : ''}`}
                  onPointerDown={() => {
                    setPressedKeys((prev) => new Set(prev).add(k.midi));
                    void engineRef.current?.noteOn(k.midi);
                  }}
                  onPointerUp={() => {
                    setPressedKeys((prev) => {
                      const n = new Set(prev);
                      n.delete(k.midi);
                      return n;
                    });
                    engineRef.current?.noteOff(k.midi);
                  }}
                  onPointerLeave={() => {
                    if (pressedKeys.has(k.midi)) {
                      setPressedKeys((prev) => {
                        const n = new Set(prev);
                        n.delete(k.midi);
                        return n;
                      });
                      engineRef.current?.noteOff(k.midi);
                    }
                  }}
                >
                  {k.name}
                </button>
              ))}
              {blackKeysWithPos.map((k) => (
                <button
                  key={k.midi}
                  type="button"
                  className={`key-black ${activeSet.has(k.midi) ? 'active' : ''}`}
                  style={{ left: `${k.leftPct}%` }}
                  aria-label={k.name}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setPressedKeys((prev) => new Set(prev).add(k.midi));
                    void engineRef.current?.noteOn(k.midi);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setPressedKeys((prev) => {
                      const n = new Set(prev);
                      n.delete(k.midi);
                      return n;
                    });
                    engineRef.current?.noteOff(k.midi);
                  }}
                />
              ))}
            </div>
          </section>
        </main>

        {railOpen && <div className="rail-backdrop" onClick={() => setRailOpen(false)} />}

        {/* Right Control Rail */}
        <aside className={`rail ${railOpen ? 'open' : ''}`}>
          <div className="rail-tabs">
            <button
              type="button"
              className={`rail-tab ${railTab === 'sound' ? 'active' : ''}`}
              onClick={() => setRailTab('sound')}
            >
              <SlidersHorizontal size={13} /> Sound
            </button>
            <button
              type="button"
              className={`rail-tab ${railTab === 'notes' ? 'active' : ''}`}
              onClick={() => setRailTab('notes')}
            >
              <BookOpen size={13} /> Notes
            </button>
            <button
              type="button"
              className="rail-close-btn"
              onClick={() => setRailOpen(false)}
              aria-label="Close controls drawer"
            >
              <X size={16} />
            </button>
          </div>

          {railTab === 'sound' ? (
            <div ref={railScrollRef} className="rail-scroll">
              {/* Dry Ingredients: 6-Axis Color-Coded Radar + Sliders */}
              <section className="section">
                <InstrumentRadar
                  params={params}
                  instrumentDrift={instrumentDrift}
                  onToggleDrift={() => {
                    const next = !instrumentDrift;
                    engineRef.current?.setInstrumentDrift(next);
                    notify(next ? 'Instrument Auto Drift on' : 'Instrument mix locked');
                  }}
                  onChangeVoice={handleVoiceChange}
                />
              </section>

              {/* Wet Ingredients: Space, Shimmer, Tape & Pace */}
              <section className="section">
                <span className="section-title">Wet Space &amp; Pace</span>
                <div className="seg-row" role="group" aria-label="Reverb space">
                  {(['room', 'hall', 'cathedral', 'infinite'] as ReverbSpace[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className={`seg-btn ${params.reverbSpace === sp ? 'active' : ''}`}
                      onClick={() => patchParam('reverbSpace', sp)}
                    >
                      {sp === 'infinite' ? 'Cloud' : sp[0].toUpperCase() + sp.slice(1)}
                    </button>
                  ))}
                </div>
                <Fader
                  label="Space Depth"
                  value={params.reverbMix}
                  display={`${Math.round(params.reverbMix * 100)}%`}
                  onChange={(v) => patchParam('reverbMix', v)}
                />
                <Fader
                  label="Granular Shimmer"
                  value={params.shimmer}
                  display={`${Math.round(params.shimmer * 100)}%`}
                  onChange={(v) => patchParam('shimmer', v)}
                />
                <Fader
                  label="Tape Drift"
                  value={params.tapeWow}
                  display={`${Math.round(params.tapeWow * 100)}%`}
                  onChange={(v) => patchParam('tapeWow', v)}
                />
                <Fader
                  label="Brightness"
                  value={params.brightness}
                  display={`${Math.round(params.brightness * 100)}%`}
                  onChange={(v) => patchParam('brightness', v)}
                />
                <Fader
                  label="Progression Pace"
                  value={params.pace}
                  min={3.2}
                  max={18}
                  step={0.2}
                  display={`${params.pace.toFixed(1)}s`}
                  onChange={(v) => patchParam('pace', v)}
                />
                <Fader
                  label="Master Output"
                  value={params.master}
                  display={`${Math.round(params.master * 100)}%`}
                  onChange={(v) => patchParam('master', v)}
                />
              </section>

              {/* Collapsible Fine Tuning & Harmony Constraints */}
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
                                ? 'Hybrid CC0 Studio Samples'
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
                        <span className="mono" style={{ color: 'var(--text-dim)', fontSize: 10 }}>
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
                    <Fader label="Body (Cello → Viola)" value={params.formant} display={`${Math.round(params.formant * 100)}%`} onChange={(v) => patchParam('formant', v)} />
                    <Fader label="Ensemble Detune" value={params.detune} min={2} max={26} step={0.5} display={`${params.detune.toFixed(1)}¢`} onChange={(v) => patchParam('detune', v)} />
                    <Fader label="Felt Openness" value={params.felt} display={`${Math.round(params.felt * 100)}%`} onChange={(v) => patchParam('felt', v)} />
                    <Fader label="Key-Bed Foley" value={params.foley} display={`${Math.round(params.foley * 100)}%`} onChange={(v) => patchParam('foley', v)} />
                    <Fader label="Dark Tape Echo" value={params.echoMix} display={`${Math.round(params.echoMix * 100)}%`} onChange={(v) => patchParam('echoMix', v)} />
                    <Fader label="Tape Saturation" value={params.warmth} display={`${Math.round(params.warmth * 100)}%`} onChange={(v) => patchParam('warmth', v)} />
                    <Fader label="Room Air / Floor" value={params.airMix} display={`${Math.round(params.airMix * 100)}%`} onChange={(v) => patchParam('airMix', v)} />
                    <Fader label="Breathing Silence" value={params.silence} display={`${Math.round(params.silence * 100)}%`} onChange={(v) => patchParam('silence', v)} />
                  </div>
                )}
              </section>

              {/* Save Custom Recipe */}
              <section className="section">
                <span className="section-title">Save Custom Recipe</span>
                <form onSubmit={handleSavePatch} style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="e.g. Late Solaris Felt"
                    value={patchName}
                    onChange={(e) => setPatchName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-primary">
                    <Bookmark size={12} /> Save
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
                      <div style={{ fontSize: 12.5, fontWeight: 500 }}>{sp.name}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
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
                      aria-label="Delete saved recipe"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </section>
            </div>
          ) : (
            <div ref={railScrollRef} className="rail-scroll">
              <section className="section">
                <span className="section-title">Album Soundworlds</span>
                <p className="helper">
                  A Session drifts gently through Album Worlds over 30 min – 2+ hours; each World
                  evolves through 3 internal wet+dry Recipes. Tap any World to jump there.
                </p>
                {WORLDS.map((w) => (
                  <article
                    key={w.id}
                    className="note-card"
                    style={{ cursor: 'pointer', borderColor: w.id === activeWorldId ? w.accent : undefined }}
                    onClick={() => handleSelectWorld(w.id)}
                  >
                    <div className="note-card-head">
                      <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span className="world-dot" style={{ background: w.accent }} />
                        {w.name}
                      </h3>
                      <span className="badge badge-hybrid">{w.recipes.length} recipes</span>
                    </div>
                    <p className="mono" style={{ fontSize: 10, color: 'var(--mist)' }}>
                      Lineage: {w.lineage}
                    </p>
                    <p>{w.blueprint}</p>
                    <p style={{ color: 'var(--text-dim)' }}>
                      Recipes: {w.recipes.map((r) => r.name).join(' · ')}
                    </p>
                  </article>
                ))}
              </section>

              <section className="section">
                <span className="section-title">Studio CC0-1.0 Samples &amp; DSP Credits</span>
                {VOICE_CREDITS.map((v) => (
                  <div key={v.id} className="note-card">
                    <div className="note-card-head">
                      <h3 style={{ fontSize: 13 }}>{v.name}</h3>
                      <span className={`badge ${v.kind === 'hybrid-sample-live' ? 'badge-hybrid' : 'badge-high'}`}>
                        {v.kind === 'hybrid-sample-live' ? 'CC0 Live' : 'DSP Live'}
                      </span>
                    </div>
                    <p>{v.notes}</p>
                    <p className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                      {v.license}
                    </p>
                  </div>
                ))}
              </section>
            </div>
          )}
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
