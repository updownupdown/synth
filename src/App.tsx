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
import { ARTIST_PRESETS, interpolateArtistSpace, VOICE_ROADMAP } from './audio/presets';
import type { SampleBankState } from './audio/samples';
import type {
  EngineSource,
  PlannedChordStep,
  ReverbSpace,
  SavedPatch,
  ScaleKey,
  SynthParams,
} from './audio/types';
import { ArtistSpacePad } from './components/ArtistSpacePad';
import { ProgressionStrip } from './components/ProgressionStrip';

const STORAGE_KEY = 'synth.patches.v2';
const LEGACY_STORAGE_KEY = 'synth.patches.v1';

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
    foley: typeof raw.foley === 'number' ? raw.foley : fallback.foley,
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
  const initialPreset = ARTIST_PRESETS[4]; // Cathedral Chamber center starting point
  const [padPos, setPadPos] = useState({ x: initialPreset.x, y: initialPreset.y });
  const [params, setParams] = useState<SynthParams>(() => ({
    ...initialPreset.params,
    allowedChords: [...initialPreset.params.allowedChords],
  }));
  const [railTab, setRailTab] = useState<'sound' | 'notes'>('sound');
  const [railOpen, setRailOpen] = useState(false);
  const [fineTuningOpen, setFineTuningOpen] = useState(false);
  const [restrictOpen, setRestrictOpen] = useState(false);

  const [autoComposing, setAutoComposing] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [activeChordRoman, setActiveChordRoman] = useState('');
  const [activeChordSymbol, setActiveChordSymbol] = useState('');
  const [activeChordLabel, setActiveChordLabel] = useState('');
  const [activeScaleKey, setActiveScaleKey] = useState<ScaleKey>(initialPreset.params.scaleKey);
  const [progression, setProgression] = useState<PlannedChordStep[]>([]);
  const [stepStartedAt, setStepStartedAt] = useState(0);
  const [stepDurationMs, setStepDurationMs] = useState(8000);
  const [sampleState, setSampleState] = useState<SampleBankState>({
    status: 'idle',
    loaded: 0,
    total: 26,
  });

  const [activeNotes, setActiveNotes] = useState<number[]>([]);
  const [pressedKeys, setPressedKeys] = useState<Set<number>>(new Set());
  const [savedPatches, setSavedPatches] = useState<SavedPatch[]>(() =>
    loadPatches(initialPreset.params)
  );
  const [patchName, setPatchName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<SynthEngine | null>(null);
  const lastChordRef = useRef<number[] | null>(null);
  const toastTimer = useRef<number | null>(null);
  const railScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (railScrollRef.current) railScrollRef.current.scrollTop = 0;
  }, [railTab]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Create Web Audio synth engine lazily on mount
  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL || './';
    const engine = new SynthEngine(initialPreset.params, baseUrl);
    engine.onStateChange = (info) => {
      setActiveChordRoman(info.chordRoman);
      setActiveChordSymbol(info.chordSymbol);
      setActiveChordLabel(info.chordLabel);
      setActiveScaleKey(info.activeScaleKey);
      setActiveNotes(info.activeNotes);
      setAutoComposing(info.autoComposing);
      setFrozen(info.frozen);
      setRecording(info.recording);
      setSampleState(info.sampleState);
      setProgression(info.progression);
      setStepStartedAt(info.stepStartedAt);
      setStepDurationMs(info.stepDurationMs);
    };
    engineRef.current = engine;
    setProgression(engine.getProgression());
    setSampleState(engine.getSampleState());
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync parameters into Web Audio engine
  useEffect(() => {
    engineRef.current?.setParams(params);
  }, [params]);

  const interp = useMemo(() => interpolateArtistSpace(padPos.x, padPos.y), [padPos.x, padPos.y]);
  const scale = SCALES[activeScaleKey] ?? SCALES[params.scaleKey];
  const keyboardStart = Math.max(41, Math.min(53, scale.rootMidi));
  const keyboardNotes = useMemo(() => buildKeyboardNotes(keyboardStart, 18), [keyboardStart]);

  const handlePadChange = useCallback((x: number, y: number) => {
    setPadPos({ x, y });
    const next = interpolateArtistSpace(x, y);
    setParams((prev) => ({
      ...next.params,
      master: prev.master,
      source: prev.source,
      evolveKeys: prev.evolveKeys,
      allowedChords: prev.allowedChords,
      // Keep user's active key when dragging so morphing timbre doesn't abruptly reset harmony
      scaleKey: prev.scaleKey,
    }));
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const p = ARTIST_PRESETS.find((a) => a.id === id);
      if (!p) return;
      setPadPos({ x: p.x, y: p.y });
      setParams((prev) => ({
        ...p.params,
        master: prev.master,
        source: prev.source,
        evolveKeys: prev.evolveKeys,
        allowedChords: prev.allowedChords,
        scaleKey: prev.evolveKeys ? p.params.scaleKey : prev.scaleKey,
      }));
      if (!autoComposing) {
        setActiveChordRoman('');
        setActiveChordSymbol('');
        setActiveChordLabel('');
      }
      notify(p.name);
    },
    [autoComposing, notify]
  );

  const patchParam = <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleToggleAllowedChord = (idx: number) => {
    setParams((prev) => {
      const cur = prev.allowedChords.length === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : prev.allowedChords;
      const exists = cur.includes(idx);
      let next: number[];
      if (exists) {
        // Keep at least 1 chord active
        if (cur.length <= 1) return prev;
        next = cur.filter((c) => c !== idx);
      } else {
        next = [...cur, idx].sort((a, b) => a - b);
      }
      // Collapse back to empty array (= unrestricted) when all 8 are selected
      return { ...prev, allowedChords: next.length === 8 ? [] : next };
    });
  };

  const handlePlayChord = async (roman: string, symbol: string, label: string, midi: number[]) => {
    const voiced = voiceLeadChord(lastChordRef.current, midi);
    lastChordRef.current = voiced;
    setActiveChordRoman(roman);
    setActiveChordSymbol(symbol);
    setActiveChordLabel(label);
    await engineRef.current?.playChord(voiced, label, roman, true, symbol);
  };

  const handleToggleAuto = async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const on = await eng.toggleAutoCompose();
    notify(on ? 'Harmonic score breathing…' : 'Score paused');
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
        a.download = `synth-${interp.nearest.id}-${Date.now()}.wav`;
        a.click();
        URL.revokeObjectURL(url);
        notify('Saved WAV recording');
      }
    }
  };

  const handleSavePatch = (e: React.FormEvent) => {
    e.preventDefault();
    const name = patchName.trim() || `${interp.nearest.short} blend`;
    const entry: SavedPatch = {
      id: `${Date.now()}`,
      name,
      x: padPos.x,
      y: padPos.y,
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

  // White/black keyboard positioning math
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
        ? `CC0 micro-samples ready (${sampleState.loaded}/${sampleState.total})`
        : sampleState.status === 'loading'
          ? `Loading CC0 pack (${sampleState.loaded}/${sampleState.total})…`
          : 'CC0 pack loads on first note';

  const sampleDotClass =
    params.source === 'synth'
      ? 'synth'
      : sampleState.status === 'ready'
        ? 'ready'
        : 'loading';

  return (
    <div className="shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="1.4" />
              <path d="M4 13 Q8 6 12 12 T20 11" stroke="var(--accent-bright)" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="brand-title">synth</h1>
          <span className="brand-sub">Ambient &amp; Chamber Soundworld Instrument</span>
        </div>

        <div className="topbar-center">
          <button
            type="button"
            className={`btn ${autoComposing ? 'btn-primary' : ''}`}
            onClick={() => void handleToggleAuto()}
            title="Start or pause evolving harmonic score (Space)"
          >
            {autoComposing ? <Pause size={13} /> : <Play size={13} />}
            <span>{autoComposing ? 'Playing' : 'Listen'}</span>
          </button>

          <button
            type="button"
            className={`btn ${frozen ? 'btn-active-mist' : ''}`}
            onClick={() => void handleToggleFreeze()}
            title="PaulStretch Freeze — turn live audio into an infinite phase-smeared cloud"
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
              setActiveChordSymbol('');
              setActiveChordLabel('');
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
          <ArtistSpacePad
            x={padPos.x}
            y={padPos.y}
            weights={interp.weights}
            nearestName={interp.nearest.name}
            activeChordRoman={activeChordRoman}
            activeChordSymbol={activeChordSymbol}
            activeChordLabel={activeChordLabel}
            analyser={engineRef.current?.getAnalyser() ?? null}
            onChange={handlePadChange}
            onSelectPreset={handleSelectPreset}
          />

          {/* Quick Soundworld Style Pills */}
          <div className="preset-bar">
            <div className="preset-pills">
              {ARTIST_PRESETS.map((p) => {
                const isNear =
                  interp.nearest.id === p.id && Math.hypot(padPos.x - p.x, padPos.y - p.y) < 0.08;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn btn-sm ${isNear ? 'btn-primary' : ''}`}
                    onClick={() => handleSelectPreset(p.id)}
                    title={p.subtitle}
                  >
                    {p.short}
                  </button>
                );
              })}
            </div>
            <span className="mono preset-telemetry">
              {params.source === 'hybrid' ? 'Hybrid' : 'Synth'} · {params.reverbSpace} ·{' '}
              {params.pace.toFixed(1)}s
            </span>
          </div>

          {/* Visual Planned Progression Timeline */}
          <ProgressionStrip
            progression={progression}
            activeScaleLabel={scale.label}
            evolveKeys={params.evolveKeys}
            autoComposing={autoComposing}
            stepStartedAt={stepStartedAt}
            stepDurationMs={stepDurationMs}
            restrictedCount={params.allowedChords.length}
            onJumpStep={(idx) => void engineRef.current?.jumpToPlannedStep(idx)}
            onToggleEvolveKeys={() => {
              const next = !params.evolveKeys;
              patchParam('evolveKeys', next);
              notify(next ? 'Auto key evolution on' : `Locked to ${scale.label}`);
            }}
            onRegenerate={() => {
              engineRef.current?.regenerateProgression();
              notify('Planned fresh harmonic arc');
            }}
          />

          {/* Playable Chord Pads & Keyboard */}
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
                    onClick={() => void handlePlayChord(ch.roman, ch.symbol, ch.label, ch.midi)}
                    title={`${ch.symbol} — ${ch.theoryRole}`}
                  >
                    <span className="chord-pad-roman">{ch.roman}</span>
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
              {/* Engine Source Switch */}
              <section className="section">
                <span className="section-title">Voice Source</span>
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
                            ? 'Hybrid CC0 Samples + DSP Bus'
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
              </section>

              {/* Streamlined 8 Core Sound Sliders */}
              <section className="section">
                <span className="section-title">Core Sound</span>
                <Fader
                  label="Strings & Drone"
                  value={params.droneMix}
                  display={`${Math.round(params.droneMix * 100)}%`}
                  onChange={(v) => patchParam('droneMix', v)}
                />
                <Fader
                  label="Felt Piano"
                  value={params.pianoMix}
                  display={`${Math.round(params.pianoMix * 100)}%`}
                  onChange={(v) => patchParam('pianoMix', v)}
                />
                <Fader
                  label="Brightness"
                  value={params.brightness}
                  display={`${Math.round(params.brightness * 100)}%`}
                  onChange={(v) => patchParam('brightness', v)}
                />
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
                  label="Space Mix"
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

              {/* Harmony & Evolution */}
              <section className="section">
                <span className="section-title">Harmony &amp; Evolution</span>
                <div className="seg-row-2" role="group" aria-label="Key evolution mode">
                  <button
                    type="button"
                    className={`seg-btn ${params.evolveKeys ? 'active' : ''}`}
                    onClick={() => patchParam('evolveKeys', true)}
                  >
                    Auto Evolve Keys
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${!params.evolveKeys ? 'active' : ''}`}
                    onClick={() => patchParam('evolveKeys', false)}
                  >
                    Lock Key
                  </button>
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
                          params.allowedChords.length === 0 || params.allowedChords.includes(idx);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            className={`seg-btn ${enabled ? 'active' : ''}`}
                            onClick={() => handleToggleAllowedChord(idx)}
                          >
                            {ch.roman}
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
              </section>

              {/* Collapsible Fine Tuning Controls */}
              <section className="section">
                <button
                  type="button"
                  className="accordion-trigger"
                  onClick={() => setFineTuningOpen((v) => !v)}
                  aria-expanded={fineTuningOpen}
                >
                  <span className="section-title" style={{ color: 'var(--text)' }}>
                    Fine Tuning
                  </span>
                  {fineTuningOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>

                {fineTuningOpen && (
                  <div className="fine-tuning-body">
                    <Fader
                      label="Steelpan / Metal Drum"
                      value={params.malletMix}
                      display={`${Math.round(params.malletMix * 100)}%`}
                      onChange={(v) => patchParam('malletMix', v)}
                    />
                    <Fader
                      label="Sub-Harmonic Bass"
                      value={params.subMix}
                      display={`${Math.round(params.subMix * 100)}%`}
                      onChange={(v) => patchParam('subMix', v)}
                    />
                    <Fader
                      label="Room Air / Floor"
                      value={params.airMix}
                      display={`${Math.round(params.airMix * 100)}%`}
                      onChange={(v) => patchParam('airMix', v)}
                    />
                    <Fader
                      label="Attack Swell"
                      value={params.attack}
                      min={0.05}
                      max={10}
                      step={0.05}
                      display={`${params.attack.toFixed(1)}s`}
                      onChange={(v) => patchParam('attack', v)}
                    />
                    <Fader
                      label="Release Tail"
                      value={params.release}
                      min={0.6}
                      max={14}
                      step={0.1}
                      display={`${params.release.toFixed(1)}s`}
                      onChange={(v) => patchParam('release', v)}
                    />
                    <Fader
                      label="Body (Cello → Viola)"
                      value={params.formant}
                      display={`${Math.round(params.formant * 100)}%`}
                      onChange={(v) => patchParam('formant', v)}
                    />
                    <Fader
                      label="Ensemble Detune"
                      value={params.detune}
                      min={2}
                      max={26}
                      step={0.5}
                      display={`${params.detune.toFixed(1)}¢`}
                      onChange={(v) => patchParam('detune', v)}
                    />
                    <Fader
                      label="Felt Openness"
                      value={params.felt}
                      display={`${Math.round(params.felt * 100)}%`}
                      onChange={(v) => patchParam('felt', v)}
                    />
                    <Fader
                      label="Hammer / Wood"
                      value={params.hammer}
                      display={`${Math.round(params.hammer * 100)}%`}
                      onChange={(v) => patchParam('hammer', v)}
                    />
                    <Fader
                      label="Key-Bed Foley"
                      value={params.foley}
                      display={`${Math.round(params.foley * 100)}%`}
                      onChange={(v) => patchParam('foley', v)}
                    />
                    <Fader
                      label="Dark Tape Echo"
                      value={params.echoMix}
                      display={`${Math.round(params.echoMix * 100)}%`}
                      onChange={(v) => patchParam('echoMix', v)}
                    />
                    <Fader
                      label="Tape Saturation"
                      value={params.warmth}
                      display={`${Math.round(params.warmth * 100)}%`}
                      onChange={(v) => patchParam('warmth', v)}
                    />
                    <Fader
                      label="Breathing Silence"
                      value={params.silence}
                      display={`${Math.round(params.silence * 100)}%`}
                      onChange={(v) => patchParam('silence', v)}
                    />
                  </div>
                )}
              </section>

              {/* Save Spot in Space */}
              <section className="section">
                <span className="section-title">Save Spot in Space</span>
                <form onSubmit={handleSavePatch} style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="e.g. Dusk Cathedral"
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
                        setPadPos({ x: sp.x, y: sp.y });
                        setParams(hydrateParams(sp.params, initialPreset.params));
                        notify(`Loaded "${sp.name}"`);
                      }}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 500 }}>{sp.name}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                        {SCALES[sp.params.scaleKey]?.label ?? sp.params.scaleKey} ·{' '}
                        {sp.params.reverbSpace}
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
                      aria-label="Delete saved patch"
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
                <span className="section-title">Soundworld Archetypes</span>
                <p className="helper">
                  Generalized ambient &amp; chamber archetypes crafted from published production
                  notes and harmonic studies — zero copyrighted recordings. Tap any card to morph
                  there.
                </p>
                {ARTIST_PRESETS.map((p) => (
                  <article
                    key={p.id}
                    className="note-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => handleSelectPreset(p.id)}
                  >
                    <div className="note-card-head">
                      <h3>{p.name}</h3>
                      <span
                        className={`badge ${
                          p.confidence === 'Hybrid Live' ? 'badge-hybrid' : 'badge-high'
                        }`}
                      >
                        {p.confidence}
                      </span>
                    </div>
                    <p className="mono" style={{ fontSize: 10, color: 'var(--mist)' }}>
                      Lineage: {p.lineage}
                    </p>
                    <p style={{ color: 'var(--accent)' }}>{p.blueprint}</p>
                    <p>{p.productionNotes}</p>
                    <p style={{ color: 'var(--text-dim)' }}>Harmony: {p.harmonicNotes}</p>
                  </article>
                ))}
              </section>

              <section className="section">
                <span className="section-title">v2 Engine &amp; CC0 Sample Credits</span>
                {VOICE_ROADMAP.map((v) => (
                  <div key={v.id} className="note-card">
                    <div className="note-card-head">
                      <h3 style={{ fontSize: 13 }}>{v.name}</h3>
                      <span
                        className={`badge ${
                          v.kind === 'hybrid-sample-live' ? 'badge-hybrid' : 'badge-high'
                        }`}
                      >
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
