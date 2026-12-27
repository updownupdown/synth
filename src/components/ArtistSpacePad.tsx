import { useEffect, useRef } from 'react';
import { ARTIST_PRESETS } from '../audio/presets';

interface ArtistSpacePadProps {
  x: number;
  y: number;
  weights: Array<{ id: string; short: string; weight: number }>;
  nearestName: string;
  activeChordRoman: string;
  activeChordSymbol: string;
  activeChordLabel: string;
  analyser: AnalyserNode | null;
  onChange: (x: number, y: number) => void;
  onSelectPreset: (id: string) => void;
}

export function ArtistSpacePad({
  x,
  y,
  weights,
  nearestName,
  activeChordRoman,
  activeChordSymbol,
  activeChordLabel,
  analyser,
  onChange,
  onSelectPreset,
}: ArtistSpacePadProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  // Serene live audio harmonic ribbon + radial pulse inside the Artist Space pad
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const timeBuf = new Uint8Array(512);
    let phase = 0;

    const render = () => {
      rafId = requestAnimationFrame(render);
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      phase += 0.008;

      // Delicate concentric acoustic rings centered on active reticle
      const rx = x * w;
      const ry = (1 - y) * h;

      let energy = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(timeBuf);
        let sum = 0;
        for (let i = 0; i < timeBuf.length; i++) {
          const v = (timeBuf[i] - 128) / 128;
          sum += v * v;
        }
        energy = Math.min(1, Math.sqrt(sum / timeBuf.length) * 4.5);
      }

      // Faint hairline crosshairs on active reticle
      ctx.strokeStyle = 'rgba(236, 230, 218, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, h);
      ctx.moveTo(0, ry);
      ctx.lineTo(w, ry);
      ctx.stroke();

      // Breathing harmonic rings radiating out from reticle
      for (let r = 1; r <= 3; r++) {
        const rad = 28 + r * 38 + Math.sin(phase * 1.4 + r) * 4 + energy * r * 26;
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(212, 169, 106, ${Math.max(0.03, (0.15 - r * 0.035) + energy * 0.14)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Soft connection filaments to the top 3 weighted artist landmarks
      weights.slice(0, 3).forEach((wt) => {
        const p = ARTIST_PRESETS.find((a) => a.id === wt.id);
        if (!p || wt.weight < 0.06) return;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(p.x * w, (1 - p.y) * h);
        ctx.strokeStyle = `rgba(236, 230, 218, ${Math.min(0.28, wt.weight * 0.34)})`;
        ctx.setLineDash([3, 5]);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Live delicate horizon waveform ribbon
      ctx.beginPath();
      const midY = h * 0.52;
      const samples = 128;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const px = t * w;
        const env = Math.sin(t * Math.PI);
        let sample = 0;
        if (analyser && energy > 0.008) {
          const idx = Math.floor(t * (timeBuf.length - 1));
          sample = ((timeBuf[idx] - 128) / 128) * 68 * env;
        } else {
          sample = Math.sin(t * Math.PI * 4 + phase * 1.2) * 5 * env;
        }
        if (i === 0) ctx.moveTo(px, midY + sample);
        else ctx.lineTo(px, midY + sample);
      }
      ctx.strokeStyle = `rgba(236, 208, 162, ${0.14 + energy * 0.36})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [x, y, weights, analyser]);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    onChange(nx, ny);
  };

  const blendText = weights
    .filter((w) => w.weight >= 0.08)
    .slice(0, 3)
    .map((w) => `${w.short} ${Math.round(w.weight * 100)}%`)
    .join(' · ');

  return (
    <div
      ref={padRef}
      className="pad-frame"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.landmark')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      aria-label="2D Artist Soundworld Morph Pad"
    >
      <canvas ref={canvasRef} className="pad-canvas" />

      {/* Axis labels */}
      <span className="pad-axis-label pad-axis-top">Airy / Vast</span>
      <span className="pad-axis-label pad-axis-bottom">Close / Dark</span>
      <span className="pad-axis-label pad-axis-left">Drone</span>
      <span className="pad-axis-label pad-axis-right">Keys</span>

      {/* Blend readout */}
      <div className="pad-blend-readout">
        <span className="blend-title">{nearestName}</span>
        <span className="blend-weights">{blendText}</span>
      </div>

      {/* Active chord readout */}
      {activeChordRoman && (
        <div className="pad-chord-readout">
          <div className="chord-roman">
            {activeChordRoman}
            {activeChordSymbol && activeChordSymbol !== 'Silence' ? (
              <span className="chord-symbol-inline mono"> · {activeChordSymbol}</span>
            ) : null}
          </div>
          <div className="chord-name">{activeChordLabel}</div>
        </div>
      )}

      {/* Five Artist Landmarks */}
      {ARTIST_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          className="landmark"
          style={{ left: `${p.x * 100}%`, top: `${(1 - p.y) * 100}%` }}
          onClick={() => onSelectPreset(p.id)}
          title={p.subtitle}
        >
          <span className="landmark-dot" style={{ background: p.accent }} />
          <span className="landmark-labels">
            <span className="landmark-name">{p.short}</span>
            <span className="landmark-sub">{p.params.reverbSpace}</span>
          </span>
        </button>
      ))}

      {/* Active Reticle */}
      <div
        className="pad-reticle"
        style={{ left: `${x * 100}%`, top: `${(1 - y) * 100}%` }}
      />
    </div>
  );
}
