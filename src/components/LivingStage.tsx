import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, RefreshCw, Sparkles } from 'lucide-react';
import type {
  PlannedChordStep,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  VoiceKey,
} from '../audio/types';
import { DRY_VOICES, getWorldById, WORLDS } from '../audio/worlds';

interface LivingStageProps {
  activeWorldId: string;
  activeRecipeIdx: number;
  targetRecipeIdx: number;
  recipeProgress: number;
  chapterElapsedSec: number;
  sessionScope: SessionScope;
  instrumentDrift: boolean;
  driftSpeed: number;
  sessionArc: SessionArcChapter[];
  params: SynthParams;
  progression: PlannedChordStep[];
  phraseStepIndex: number;
  activeScaleLabel: string;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  analyser: AnalyserNode | null;
  getVoiceLevels: () => Record<VoiceKey, number>;
  onSelectWorld: (worldId: string, recipeIdx?: number) => void;
  onSelectRecipe: (recipeIdx: number) => void;
  onJumpChapter: (index: number) => void;
  onChangeScope: (scope: SessionScope) => void;
  onChangeDriftSpeed: (mult: number) => void;
  onRefreshSession: () => void;
  onJumpStep: (index: number) => void;
  onRegenerateArc: () => void;
  onChangeVoice: (key: VoiceKey, value: number) => void;
  onToggleInstrumentDrift: () => void;
}

/** Crisp custom minimalist SVG icons for each of the 6 instrument voices. */
function VoiceIcon({ voice, color }: { voice: VoiceKey; color: string }) {
  switch (voice) {
    case 'droneMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c4-8 12-8 16 0" />
          <path d="M5 12c4.5-6.5 9.5-6.5 14 0" opacity="0.65" />
          <line x1="3" y1="20" x2="21" y2="6" strokeWidth="1.4" opacity="0.85" />
        </svg>
      );
    case 'pianoMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <line x1="9" y1="5" x2="9" y2="19" opacity="0.55" />
          <line x1="15" y1="5" x2="15" y2="19" opacity="0.55" />
          <rect x="7.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
          <rect x="13.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
        </svg>
      );
    case 'malletMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.2" opacity="0.7" />
          <circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
        </svg>
      );
    case 'clarinetMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10h11a3 3 0 1 0-3-3" />
          <path d="M3 14h15a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M3 18h8" opacity="0.65" />
        </svg>
      );
    case 'pluckMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 4.5l5 5-8.5 8.5a4.2 4.2 0 1 1-6-6l9.5-7.5z" />
          <circle cx="9.2" cy="14.8" r="1.3" fill={color} stroke="none" />
        </svg>
      );
    case 'subMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="19" x2="6" y2="5" />
          <line x1="10" y1="19" x2="10" y2="8" />
          <line x1="14" y1="19" x2="14" y2="6.5" />
          <line x1="18" y1="19" x2="18" y2="10" />
          <line x1="4" y1="19" x2="20" y2="19" opacity="0.65" />
        </svg>
      );
  }
}

/** Evaluates smooth cubic Bezier curve Y at an arbitrary X across `pts`. */
function sampleCurveY(pts: Array<{ x: number; y: number }>, x: number): number {
  if (pts.length === 0) return 100;
  if (x <= pts[0].x) return pts[0].y;
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (x >= p0.x && x <= p1.x) {
      const span = Math.max(0.0001, p1.x - p0.x);
      const t = (x - p0.x) / span;
      // Smooth hermite S-curve matches horizontal-tangent cubic Bezier closely and is O(1) exact in X!
      const s = t * t * (3 - 2 * t);
      return p0.y + (p1.y - p0.y) * s;
    }
  }
  return pts[pts.length - 1].y;
}

function evalSegment(p0: { x: number; y: number }, p1: { x: number; y: number }, t: number) {
  const u = Math.max(0, Math.min(1, t));
  const x = p0.x + (p1.x - p0.x) * u;
  const s = u * u * (3 - 2 * u);
  const y = p0.y + (p1.y - p0.y) * s;
  return { x, y };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 216;
  const g = parseInt(clean.slice(2, 4), 16) || 175;
  const b = parseInt(clean.slice(4, 6), 16) || 114;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export function LivingStage({
  activeWorldId,
  activeRecipeIdx,
  targetRecipeIdx,
  recipeProgress,
  chapterElapsedSec,
  sessionScope,
  instrumentDrift,
  driftSpeed,
  sessionArc,
  params,
  progression,
  phraseStepIndex,
  activeScaleLabel,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  analyser,
  getVoiceLevels,
  onSelectWorld,
  onSelectRecipe,
  onJumpChapter,
  onChangeScope,
  onChangeDriftSpeed,
  onRefreshSession,
  onJumpStep,
  onRegenerateArc,
  onChangeVoice,
  onToggleInstrumentDrift,
}: LivingStageProps) {
  const [worldsExpanded, setWorldsExpanded] = useState(false);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const curveBoxRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const voiceGlowRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
  });
  const voiceMeterRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
  });

  // Measure actual full-width curve container so canvas + SVG nodes match 1:1 edge-to-edge (zero left void!)
  const [curveSize, setCurveSize] = useState({ width: 780, height: 220 });
  useEffect(() => {
    const el = curveBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCurveSize({
          width: Math.max(540, Math.round(rect.width)),
          height: Math.max(185, Math.round(rect.height)),
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeWorld = getWorldById(activeWorldId);
  const activeRecipe = activeWorld.recipes[activeRecipeIdx % activeWorld.recipes.length];
  const targetRecipe = activeWorld.recipes[targetRecipeIdx % activeWorld.recipes.length];
  const totalSessionMin = sessionArc.reduce((sum, c) => sum + c.durationMin, 0);

  const steps = progression.slice(0, 6);
  const activeIdx = Math.max(0, Math.min(Math.max(0, steps.length - 1), phraseStepIndex));
  const currentStep = steps[activeIdx];

  const W = curveSize.width;
  const H = curveSize.height;
  const padLeft = 86; // Room for fixed Y-axis scale labels ("Open" / "Deep")
  const padRight = 56;
  const topY = 48;
  const botY = H - 46;

  // Fixed Y-axis mapping: elevation 0 (Deep / Grounded) -> botY, elevation 100 (Open / Bright) -> topY
  // Only smoothly glides when a brand-new 6-step phrase loads — NEVER recalibrates between steps!
  const targetYs = steps.map((s) => botY - (s.elevation / 100) * (botY - topY));
  const [smoothYs, setSmoothYs] = useState<number[]>(targetYs);
  const smoothYsRef = useRef<number[]>(targetYs);
  const targetYsRef = useRef<number[]>(targetYs);
  targetYsRef.current = targetYs;

  const phraseSig = `${W}:${H}:${steps.map((s) => `${s.uid}:${s.elevation}`).join('|')}`;
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const cur = smoothYsRef.current;
      const tgt = targetYsRef.current;
      let changed = cur.length !== tgt.length;
      const next = tgt.map((ty, i) => {
        const cy = cur[i] ?? ty;
        const diff = ty - cy;
        if (Math.abs(diff) > 0.35) {
          changed = true;
          return cy + diff * 0.16;
        }
        return ty;
      });
      smoothYsRef.current = next;
      if (changed) {
        setSmoothYs(next);
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phraseSig]);

  const points = steps.map((s, i) => {
    const x =
      steps.length <= 1
        ? (padLeft + W - padRight) / 2
        : padLeft + (i / (steps.length - 1)) * (W - padLeft - padRight);
    const y = smoothYs[i] ?? botY - (s.elevation / 100) * (botY - topY);
    return { x, y, step: s };
  });

  const pointsRef = useRef(points);
  pointsRef.current = points;

  // On narrow phone screens where the 6-step curve scrolls horizontally, gently keep the active step in view
  useEffect(() => {
    const wrap = curveBoxRef.current;
    const activePt = pointsRef.current[activeIdx];
    if (!wrap || !activePt) return;
    if (wrap.scrollWidth > wrap.clientWidth + 8) {
      const targetLeft = Math.max(
        0,
        Math.min(wrap.scrollWidth - wrap.clientWidth, activePt.x - wrap.clientWidth * 0.5)
      );
      wrap.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [activeIdx, W]);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const accentRef = useRef(activeWorld.accent);
  accentRef.current = activeWorld.accent;
  const autoRef = useRef(autoComposing);
  autoRef.current = autoComposing;
  const activeIdxRef = useRef(activeIdx);
  activeIdxRef.current = activeIdx;
  const sizeRef = useRef(curveSize);
  sizeRef.current = curveSize;

  // Unified 60fps animation loop:
  // 1) Rich multi-instrument ambient color aura behind the whole stage
  // 2) Unified vibrating Tone Curve (live audio waveform rides DIRECTLY along the Tone Curve!)
  // 3) Glowing travelling playhead walking left -> right across fixed steps 0..5
  // 4) Live pulsing instrument halos + activity meters in the bottom dock
  useEffect(() => {
    let raf = 0;
    const timeBuf = new Uint8Array(256);
    let phase = 0;

    const frame = () => {
      phase += 0.015;
      const levels = getVoiceLevels();

      // 1. Live Instrument Dock halos & activity shimmer
      for (const v of DRY_VOICES) {
        const live = levels[v.key] ?? 0;
        const mix = paramsRef.current[v.key];
        const energy = Math.min(1, Math.max(mix * 0.25, live));
        const glowEl = voiceGlowRefs.current[v.key];
        if (glowEl) {
          glowEl.style.opacity = (0.18 + energy * 0.82).toFixed(3);
          glowEl.style.transform = `scale(${(0.92 + live * 0.34).toFixed(3)})`;
        }
        const meterEl = voiceMeterRefs.current[v.key];
        if (meterEl) {
          const pct = Math.max(2, Math.round(live * 100));
          meterEl.style.width = `${pct}%`;
          meterEl.style.opacity = (0.35 + live * 0.65).toFixed(2);
        }
      }

      // 2. Step progress & smooth left-to-right playhead along active segment (idx -> idx+1)
      let stepT = 0;
      if (autoRef.current && stepStartedAt > 0 && stepDurationMs > 0) {
        stepT = Math.max(0, Math.min(1, (performance.now() - stepStartedAt) / stepDurationMs));
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${(stepT * 100).toFixed(2)}%`;
      }

      const pts = pointsRef.current;
      const idx = Math.max(0, Math.min(pts.length - 1, activeIdxRef.current));
      let playhead: { x: number; y: number } = pts[idx] ? { x: pts[idx].x, y: pts[idx].y } : { x: padLeft, y: 110 };
      if (pts.length >= 2 && autoRef.current) {
        if (idx < pts.length - 1) {
          playhead = evalSegment(pts[idx], pts[idx + 1], stepT);
        } else {
          // On final step (5), gently breathe in place before fresh phrase starts
          playhead = { x: pts[idx].x, y: pts[idx].y };
        }
      }

      // Measure live audio waveform & RMS once per frame
      let rms = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(timeBuf);
        for (let i = 0; i < timeBuf.length; i++) {
          const v = (timeBuf[i] - 128) / 128;
          rms += v * v;
        }
        rms = Math.sqrt(rms / timeBuf.length);
      }

      // Identify top 3 active instruments for rich atmospheric color washes
      const sorted = [...DRY_VOICES].sort(
        (a, b) =>
          (levels[b.key] + paramsRef.current[b.key] * 0.55) -
          (levels[a.key] + paramsRef.current[a.key] * 0.55)
      );
      const lead = sorted[0];
      const second = sorted[1];
      const third = sorted[2];
      const leadEnergy = Math.max(0.28, levels[lead.key] ?? 0, paramsRef.current[lead.key] * 0.45);
      const secEnergy = Math.max(0.2, levels[second.key] ?? 0, paramsRef.current[second.key] * 0.35);
      const thirdEnergy = Math.max(0.14, levels[third.key] ?? 0, paramsRef.current[third.key] * 0.25);

      // 3. Stage atmospheric color backdrop (richer, brighter nocturnal glow!)
      const bgCanvas = bgCanvasRef.current;
      if (bgCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = bgCanvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cw = Math.round(rect.width * dpr);
          const ch = Math.round(rect.height * dpr);
          if (bgCanvas.width !== cw || bgCanvas.height !== ch) {
            bgCanvas.width = cw;
            bgCanvas.height = ch;
          }
          const ctx = bgCanvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            const w = rect.width;
            const h = rect.height;
            ctx.clearRect(0, 0, w, h);

            const cx1 = w * (0.24 + Math.sin(phase * 0.55) * 0.08);
            const cy1 = h * (0.42 + Math.cos(phase * 0.42) * 0.08);
            const g1 = ctx.createRadialGradient(cx1, cy1, 10, cx1, cy1, w * 0.56);
            g1.addColorStop(0, hexToRgba(lead.color, 0.16 + leadEnergy * 0.2));
            g1.addColorStop(0.6, hexToRgba(lead.color, 0.05 + leadEnergy * 0.07));
            g1.addColorStop(1, 'transparent');
            ctx.fillStyle = g1;
            ctx.fillRect(0, 0, w, h);

            const cx2 = w * (0.76 + Math.cos(phase * 0.48) * 0.07);
            const cy2 = h * (0.54 + Math.sin(phase * 0.38) * 0.09);
            const g2 = ctx.createRadialGradient(cx2, cy2, 10, cx2, cy2, w * 0.52);
            g2.addColorStop(0, hexToRgba(second.color, 0.14 + secEnergy * 0.18));
            g2.addColorStop(0.65, hexToRgba(second.color, 0.04 + secEnergy * 0.05));
            g2.addColorStop(1, 'transparent');
            ctx.fillStyle = g2;
            ctx.fillRect(0, 0, w, h);

            const cx3 = w * (0.5 + Math.sin(phase * 0.32) * 0.15);
            const cy3 = h * 0.78;
            const g3 = ctx.createRadialGradient(cx3, cy3, 8, cx3, cy3, w * 0.42);
            g3.addColorStop(0, hexToRgba(third.color, 0.09 + thirdEnergy * 0.12));
            g3.addColorStop(1, 'transparent');
            ctx.fillStyle = g3;
            ctx.fillRect(0, 0, w, h);

            ctx.restore();
          }
        }
      }

      // 4. Unified Full-Width Vibrating Tone Curve Canvas!
      const curveCanvas = curveCanvasRef.current;
      if (curveCanvas && pts.length >= 2) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const { width: w, height: h } = sizeRef.current;
        const cw = Math.round(w * dpr);
        const ch = Math.round(h * dpr);
        if (curveCanvas.width !== cw || curveCanvas.height !== ch) {
          curveCanvas.width = cw;
          curveCanvas.height = ch;
        }
        const ctx = curveCanvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          const xStart = pts[0].x;
          const xEnd = pts[pts.length - 1].x;
          const spanX = Math.max(1, xEnd - xStart);
          const floorY = h - 30;
          const accent = accentRef.current;

          // Subtle horizontal fixed-scale guide rails so Y-height is crystal clear
          const guideTop = topY;
          const guideMid = (topY + botY) / 2;
          const guideBot = botY;
          ctx.save();
          ctx.setLineDash([3, 6]);
          ctx.strokeStyle = 'rgba(240, 235, 224, 0.09)';
          ctx.lineWidth = 1;
          for (const gy of [guideTop, guideMid, guideBot]) {
            ctx.beginPath();
            ctx.moveTo(xStart - 10, gy);
            ctx.lineTo(xEnd + 10, gy);
            ctx.stroke();
          }
          ctx.restore();

          // Travelling luminous spotlight around the playhead right on the curve
          const spotR = Math.max(110, spanX * 0.22);
          const spot = ctx.createRadialGradient(playhead.x, playhead.y, 4, playhead.x, playhead.y, spotR);
          spot.addColorStop(0, hexToRgba(accent, autoRef.current ? 0.34 + Math.min(0.22, rms * 1.4) : 0.16));
          spot.addColorStop(0.55, hexToRgba(lead.color, autoRef.current ? 0.12 : 0.05));
          spot.addColorStop(1, 'transparent');
          ctx.fillStyle = spot;
          ctx.fillRect(0, 0, w, h);

          // Sample the Tone Curve densely + superimpose live audio vibration directly along the curve!
          const sampleCount = 192;
          const wavePts: Array<{ x: number; baseY: number; vibY: number }> = [];
          const ampGain = autoRef.current ? 16 + Math.min(34, rms * 165) : 4;

          for (let i = 0; i <= sampleCount; i++) {
            const frac = i / sampleCount;
            const x = xStart + frac * spanX;
            const baseY = sampleCurveY(pts, x);

            // Envelope strongest near the playhead, yet gently alive across the entire curve
            const distFromHead = Math.abs(x - playhead.x) / Math.max(120, spanX * 0.28);
            const headFocus = Math.exp(-distFromHead * distFromHead * 0.85);
            const edgeTaper = Math.sin(frac * Math.PI); // Smoothly pins cleanly to endpoints
            const env = (0.34 + 0.66 * headFocus) * (0.25 + 0.75 * edgeTaper);

            const bufIdx = Math.min(timeBuf.length - 1, Math.floor(frac * (timeBuf.length - 1)));
            const rawWave = analyser ? (timeBuf[bufIdx] - 128) / 128 : 0;
            const boostedWave = Math.tanh(rawWave * 4.2);
            const gentleBreath =
              Math.sin(frac * Math.PI * 6 + phase * 2.1) * (autoRef.current ? 0.18 + rms * 1.2 : 0.12);
            const vibOffset = (boostedWave + gentleBreath) * ampGain * env;
            wavePts.push({ x, baseY, vibY: baseY + vibOffset });
          }

          // Rich gradient area fill beneath the vibrating Tone Curve
          const areaGrad = ctx.createLinearGradient(0, topY - 10, 0, floorY);
          areaGrad.addColorStop(0, hexToRgba(accent, 0.36));
          areaGrad.addColorStop(0.55, hexToRgba(lead.color, 0.16));
          areaGrad.addColorStop(1, hexToRgba(accent, 0.01));

          ctx.beginPath();
          ctx.moveTo(wavePts[0].x, wavePts[0].vibY);
          for (let i = 1; i < wavePts.length; i++) {
            ctx.lineTo(wavePts[i].x, wavePts[i].vibY);
          }
          ctx.lineTo(xEnd, floorY);
          ctx.lineTo(xStart, floorY);
          ctx.closePath();
          ctx.fillStyle = areaGrad;
          ctx.fill();

          // Calm structural reference curve (subtle hairline showing exact harmonic contour)
          ctx.beginPath();
          ctx.moveTo(wavePts[0].x, wavePts[0].baseY);
          for (let i = 1; i < wavePts.length; i++) {
            ctx.lineTo(wavePts[i].x, wavePts[i].baseY);
          }
          ctx.strokeStyle = hexToRgba(accent, 0.34);
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Soft wide luminous glow aura of the vibrating audio string
          ctx.beginPath();
          ctx.moveTo(wavePts[0].x, wavePts[0].vibY);
          for (let i = 1; i < wavePts.length; i++) {
            ctx.lineTo(wavePts[i].x, wavePts[i].vibY);
          }
          ctx.strokeStyle = hexToRgba(accent, autoRef.current ? 0.45 : 0.24);
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Crisp, bright foreground vibrating audio curve (traveled section brighter than upcoming!)
          const lineGrad = ctx.createLinearGradient(xStart, 0, xEnd, 0);
          const headStop = Math.max(0.02, Math.min(0.98, (playhead.x - xStart) / spanX));
          lineGrad.addColorStop(0, hexToRgba(lead.color, 0.78));
          lineGrad.addColorStop(headStop, '#fff6e8');
          lineGrad.addColorStop(Math.min(1, headStop + 0.12), hexToRgba(accent, 0.92));
          lineGrad.addColorStop(1, hexToRgba(accent, 0.58));

          ctx.beginPath();
          ctx.moveTo(wavePts[0].x, wavePts[0].vibY);
          for (let i = 1; i < wavePts.length; i++) {
            ctx.lineTo(wavePts[i].x, wavePts[i].vibY);
          }
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Glowing live Playhead Orb riding on the vibrating curve
          const headY =
            sampleCurveY(pts, playhead.x) +
            (analyser
              ? Math.tanh(((timeBuf[Math.floor(headStop * (timeBuf.length - 1))] - 128) / 128) * 3.5) *
                (autoRef.current ? 10 + rms * 45 : 0)
              : 0);

          const orbAura = ctx.createRadialGradient(playhead.x, headY, 2, playhead.x, headY, 22);
          orbAura.addColorStop(0, hexToRgba('#fff7eb', autoRef.current ? 0.9 : 0.5));
          orbAura.addColorStop(0.45, hexToRgba(accent, autoRef.current ? 0.55 : 0.25));
          orbAura.addColorStop(1, 'transparent');
          ctx.fillStyle = orbAura;
          ctx.beginPath();
          ctx.arc(playhead.x, headY, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#fff9f0';
          ctx.beginPath();
          ctx.arc(playhead.x, headY, autoRef.current ? 5 : 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [analyser, getVoiceLevels, stepStartedAt, stepDurationMs]);

  const curChapterDur = (sessionArc[0]?.durationMin ?? 15) * 60;
  const chapterPct = Math.min(100, (chapterElapsedSec / Math.max(60, curChapterDur)) * 100);

  return (
    <div className="story-layout">
      {/* 1. GENEROUS SESSION & SOUNDWORLD BAR (Unified Session sequence + direct World & Preset browser) */}
      <section className="session-bar" aria-label="Session and soundworlds">
        <div className="session-bar-head">
          <div className="session-title-group">
            <span className="section-title">Session</span>
            <span className="meta-duration mono">~{totalSessionMin}m</span>
            <button
              type="button"
              className={`world-switcher-btn ${worldsExpanded ? 'open' : ''}`}
              onClick={() => setWorldsExpanded((v) => !v)}
              aria-expanded={worldsExpanded}
              title="Browse all 6 Soundworlds, artist lineages, and direct presets"
            >
              <span className="world-dot" style={{ background: activeWorld.accent }} />
              <span>All Worlds &amp; Presets</span>
              {worldsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>

          <div className="meta-arc-controls">
            <div className="mini-seg" role="group" aria-label="Session drift scope">
              {(
                [
                  ['stay', 'Stay'],
                  ['nearby', 'Nearby'],
                  ['journey', 'Drift'],
                ] as Array<[SessionScope, string]>
              ).map(([sc, label]) => (
                <button
                  key={sc}
                  type="button"
                  className={`mini-seg-btn ${sessionScope === sc ? 'active' : ''}`}
                  onClick={() => onChangeScope(sc)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mini-seg" role="group" aria-label="Evolution speed">
              {[1, 4, 12].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  className={`mini-seg-btn mono ${driftSpeed === mult ? 'active' : ''}`}
                  onClick={() => onChangeDriftSpeed(mult)}
                  title={mult === 1 ? 'Real-time album pacing' : `${mult}× faster evolution`}
                >
                  {mult}×
                </button>
              ))}
            </div>

            <button
              type="button"
              className="prog-mini-btn"
              onClick={onRefreshSession}
              title="Plan a fresh session sequence"
              aria-label="Plan a fresh session sequence"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        {/* Row A: Planned Linear Session Sequence (Now -> Next -> Later) */}
        <div className="meta-chapters" aria-label="Upcoming session sequence">
          {sessionArc.map((chap, idx) => (
            <div key={chap.uid} className="meta-chapter-wrap">
              {idx > 0 && <span className="prog-arrow">→</span>}
              <button
                type="button"
                className={`meta-chip ${idx === 0 ? 'current' : ''}`}
                onClick={() => onJumpChapter(idx)}
                title={`${chap.worldName} (${chap.metaPhase}, ~${chap.durationMin} min)`}
              >
                <span className="world-dot" style={{ background: chap.accent }} />
                <span className="meta-chip-name">{chap.worldShort}</span>
                <span className="meta-chip-min mono">{chap.durationMin}m</span>
                {idx === 0 && (
                  <span
                    className="meta-chip-bar"
                    style={{ width: `${chapterPct}%`, background: chap.accent }}
                  />
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Row B: Always-Accessible 1-Click Soundworld Strip (Dedicated space to jump Worlds immediately) */}
        <div className="world-quick-strip" role="group" aria-label="Quick switch soundworld">
          {WORLDS.map((w) => {
            const isActive = w.id === activeWorldId;
            return (
              <button
                key={w.id}
                type="button"
                className={`world-quick-chip ${isActive ? 'active' : ''}`}
                style={isActive ? { borderColor: w.accent, color: 'var(--text)' } : undefined}
                onClick={() => onSelectWorld(w.id)}
                title={`${w.name} — ${w.lineage}`}
              >
                <span className="world-dot" style={{ background: w.accent }} />
                <span>{w.name}</span>
              </button>
            );
          })}
        </div>

        {/* Expanded Rich World & Preset Browser (Replaces the duplicate Notes tab cleanly!) */}
        {worldsExpanded && (
          <div className="world-picker-panel" role="region" aria-label="All Soundworlds and Presets">
            <div className="world-picker-grid rich">
              {WORLDS.map((w) => {
                const isActive = w.id === activeWorldId;
                return (
                  <article
                    key={w.id}
                    className={`world-rich-card ${isActive ? 'active' : ''}`}
                    style={isActive ? { borderColor: w.accent } : undefined}
                  >
                    <button
                      type="button"
                      className="world-rich-head"
                      onClick={() => {
                        onSelectWorld(w.id, 0);
                        setWorldsExpanded(false);
                      }}
                    >
                      <div className="world-card-top">
                        <span className="world-dot" style={{ background: w.accent }} />
                        <span className="world-card-name serif">{w.name}</span>
                      </div>
                      <span className="world-rich-lineage mono">{w.lineage}</span>
                      <p className="world-rich-desc">{w.blueprint}</p>
                    </button>
                    <div className="world-rich-recipes">
                      {w.recipes.map((r, rIdx) => {
                        const isThisRecipe = isActive && rIdx === activeRecipeIdx;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`recipe-pill ${isThisRecipe ? 'active' : ''}`}
                            onClick={() => {
                              onSelectWorld(w.id, rIdx);
                              setWorldsExpanded(false);
                            }}
                            title={r.tagline}
                          >
                            {r.name}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. HERO LIVING PLAYBACK STAGE (Unified Full-Width Vibrating Tone Curve + Interactive Instrument Dock) */}
      <section ref={stageWrapRef} className="living-stage" aria-label="Live playback stage">
        <canvas ref={bgCanvasRef} className="living-stage-canvas" aria-hidden="true" />

        {/* Stage Header: Current World + Movements + Active Scale / Phrase Regenerate */}
        <div className="stage-header">
          <div className="stage-identity">
            <div className="stage-world-row">
              <span className="world-dot-lg" style={{ background: activeWorld.accent }} />
              <h2 className="stage-world-title serif">{activeWorld.name}</h2>
              {currentStep && (
                <span className="stage-now-feeling">
                  {currentStep.feeling} <span className="mono">{currentStep.symbol}</span>
                </span>
              )}
            </div>

            <div className="stage-movements">
              {activeWorld.recipes.map((r, idx) => {
                const isCurrent = idx === activeRecipeIdx;
                const isNext = instrumentDrift && idx === targetRecipeIdx && idx !== activeRecipeIdx;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`recipe-pill ${isCurrent ? 'active' : ''} ${isNext ? 'next-target' : ''}`}
                    onClick={() => onSelectRecipe(idx)}
                    title={r.tagline}
                  >
                    {r.name}
                  </button>
                );
              })}
              {instrumentDrift && activeRecipe && targetRecipe && activeRecipe.id !== targetRecipe.id && (
                <span className="recipe-status mono">
                  → {targetRecipe.name} {Math.round(recipeProgress * 100)}%
                </span>
              )}
            </div>
          </div>

          <div className="stage-phrase-meta">
            <span className="prog-key-pill mono">{activeScaleLabel}</span>
            <span className="phrase-step-badge mono">
              Phrase {activeIdx + 1}/{steps.length || 6}
            </span>
            <button
              type="button"
              className="prog-mini-btn"
              onClick={onRegenerateArc}
              title="Compose a fresh 6-step harmonic phrase"
              aria-label="Compose a fresh 6-step harmonic phrase"
            >
              <RefreshCw size={12} />
              <span>New Phrase</span>
            </button>
          </div>
        </div>

        {/* Stage Center: Full-Width Unified Vibrating Tone Curve (ZERO left void, ZERO EQ recalibrating!) */}
        <div className="stage-curve-wrap" ref={curveBoxRef}>
          <div className="stage-curve-inner" style={{ width: `${W}px`, height: `${H}px` }}>
            <canvas
              ref={curveCanvasRef}
              className="stage-curve-canvas"
              style={{ width: `${W}px`, height: `${H}px` }}
              aria-hidden="true"
            />
            <svg
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              className="stage-curve-overlay"
              aria-label="Harmonic phrase contour"
            >
              {/* Fixed Y-axis meaning labels */}
              <text x="12" y={topY + 4} className="curve-axis-label">
                Open
              </text>
              <text x="12" y={(topY + botY) / 2 + 4} className="curve-axis-label dim">
                Mid
              </text>
              <text x="12" y={botY + 4} className="curve-axis-label">
                Deep
              </text>

              {/* Fixed 6-step phrase nodes — stay rock-solid while playhead walks 1 -> 6 */}
              {points.map((pt, idx) => {
                const isNow = idx === activeIdx;
                const isPast = idx < activeIdx;
                const isMod = pt.step.isModulation;
                return (
                  <g
                    key={pt.step.uid}
                    className="arc-node"
                    onClick={() => onJumpStep(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onJumpStep(idx);
                      }
                    }}
                  >
                    {/* Generous invisible hit area for effortless click/tap */}
                    <circle cx={pt.x} cy={pt.y} r={22} fill="transparent" />

                    {isNow && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={15}
                        fill={activeWorld.accent}
                        fillOpacity={autoComposing ? 0.28 : 0.16}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isNow ? 6.5 : 4.5}
                      fill={isNow ? '#fff7eb' : isPast ? activeWorld.accent : '#14161c'}
                      stroke={isMod ? '#96bed0' : activeWorld.accent}
                      strokeWidth={isNow ? 2.4 : 1.8}
                    />
                    <text
                      x={pt.x}
                      y={Math.max(20, pt.y - 17)}
                      textAnchor="middle"
                      className={`arc-label-primary ${isNow ? 'now' : isPast ? 'past' : ''}`}
                    >
                      {pt.step.feeling}
                    </text>
                    <text
                      x={pt.x}
                      y={H - 10}
                      textAnchor="middle"
                      className={`arc-label-sub ${isMod ? 'mod' : isNow ? 'now' : ''}`}
                    >
                      {isMod ? `→ ${pt.step.scaleLabel}` : pt.step.symbol}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Stage Bottom: Unified Interactive Live Instrument Dock (Single control surface — no right-rail duplication!) */}
        <div className="stage-ensemble-section">
          <div className="ensemble-head">
            <span className="section-title">Instruments</span>
            <button
              type="button"
              className={`prog-mini-btn ${instrumentDrift ? 'active' : ''}`}
              onClick={onToggleInstrumentDrift}
              title="Let instrument balance evolve organically over time, or lock to your mix"
            >
              {instrumentDrift ? <Sparkles size={12} /> : <Lock size={12} />}
              <span>{instrumentDrift ? 'Auto Drift' : 'Mix Locked'}</span>
            </button>
          </div>

          <div className="stage-ensemble" role="group" aria-label="Interactive instrument mix">
            {DRY_VOICES.map((v) => {
              const val = params[v.key];
              const isPresent = val >= 0.06;
              return (
                <div
                  key={v.key}
                  className={`ensemble-card ${isPresent ? 'present' : 'quiet'}`}
                  title={`${v.label} (${Math.round(val * 100)}%) — ${v.hint}`}
                >
                  <div className="ensemble-card-row">
                    <div className="ensemble-icon-wrap">
                      <div
                        ref={(el) => {
                          voiceGlowRefs.current[v.key] = el;
                        }}
                        className="ensemble-halo"
                        style={{ background: v.color, opacity: 0.18 }}
                      />
                      <VoiceIcon voice={v.key} color={isPresent ? v.color : '#8a857b'} />
                    </div>
                    <div className="ensemble-top">
                      <span className="ensemble-name">{v.short}</span>
                      <span className="ensemble-pct mono">{Math.round(val * 100)}%</span>
                    </div>
                  </div>

                  {/* Direct tactile slider + live pulsing activity shimmer bar */}
                  <div className="ensemble-slider-wrap">
                    <div className="ensemble-live-track" aria-hidden="true">
                      <div
                        ref={(el) => {
                          voiceMeterRefs.current[v.key] = el;
                        }}
                        className="ensemble-live-fill"
                        style={{ width: '0%', background: v.color }}
                      />
                    </div>
                    <input
                      type="range"
                      className="ensemble-range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={val}
                      aria-label={`${v.label} level`}
                      style={{ accentColor: v.color }}
                      onChange={(e) => onChangeVoice(v.key, Number(e.target.value))}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="arc-progress-track">
          <div
            ref={progressBarRef}
            className="arc-progress-fill"
            style={{ width: '0%', background: activeWorld.accent }}
          />
        </div>
      </section>
    </div>
  );
}
