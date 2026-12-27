# synth — Handoff & Next Iterations

This repo contains **v4** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA built around a continuous **Session → Album Worlds → Evolving Movements** architecture informed directly by the user's 1,127-track ambient, piano, soundtrack, warm-blanket, and drone library.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v4)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 22 passing tests):
  - `samples.ts` — **50-File 320kbps CBR Stereo CC0-1.0 Studio Sample Pack** (`public/samples/`, `6.63 MB`, fuller natural decays, 30Hz subsonic high-passed, DC-cleaned, DFT pitch-verified):
    - 9 Knight Upright Piano pianissimo zones + 6 Pedal/Release foley samples (*Versilian VCSL*, Simon Dalzell / Ivy Audio)
    - 11 Chamber Cello & Viola Section sustained zones (*Versilian Studios VSCO-2-CE*)
    - 5 Orchestral French Horn sustained zones (`MOHorn sus v1`, *VSCO-2-CE*) — layered into warm low/mid beds for *Stars of the Lid*, *AWVFTS*, *Greg Haines*, *Wiltzie*, and *Riven*
    - 5 Concert Clarinet sustained zones (`susLong v1`, *VSCO-2-CE*) — both choir bed and solo breath phrases
    - 5 Bowed Vibraphone sustained zones (*Versilian VCSL*)
    - 4 Bowed Wine Glasses slow sustains (*Versilian VCSL*) — ethereal upper resonance for *Solaris* and *Riven*
    - 5 Concert Harp pluck zones (*VSCO-2-CE*, DFT-verified scientific pitch)
  - `mallet.ts` — Foreground **Solaris Steelpan** modal voice (rubber-mallet 16ms steel-dimple pitch flex, beat-detuned octave ring, resonant pan shell peak) paired with hypnotic *First Sleep* ostinato pulses into stereo tape echo.
  - `engine.ts` — Exact **1.0s pause fade-out to 0.000 complete silence** (`pauseGain` gate + silent-by-default gated `airGain` so zero white noise or lingering tail remains after pause), zero-crackle `AudioWorkletNode` granular shimmer, pop-free dual-convolver reverb crossfade, staggered cosine-crossfaded sample loops, brickwall `±0.94` soft-ceiling limiter, PaulStretch cloud freeze, and stereo WAV recording.
  - `worlds.ts` — 6 Curated Album Worlds (*Cathedral Strings*, *Orbital Steelpan / Solaris*, *Midnight Felt*, *Tape Clarinet*, *Sunlit Memory*, *Shadowed Vault*), 6 Color-Coded Instrument Voices, 6 Emotional Tones, smooth cosine-eased multi-minute Auto Drift, and multi-hour Session Meta-Arc planning.
  - `harmony.ts`, `shimmer.ts`, `foley.ts`, `reverb.ts`, `wav.ts`, `worklet.ts`.
- `src/components/` & `src/App.tsx` & `src/styles.css`:
  - Piano keyboard completely removed — focused, calm listening & harmonic-shaping deck (`WorldStage` + `HarmonicArcGraph` + playable plain-English Chord Pads).
  - Smooth 60fps interpolated visual transitions on `InstrumentRadar` and `HarmonicArcGraph` plus eased CSS state transitions across worlds, recipes, tones, and chords.
  - Literal control language (`Instruments`, `Space & Character`) replacing wet/dry metaphors.
  - Minimum `12px` typography enforced everywhere (including SVG and mobile `390×844`) with brightened nocturnal contrast (`--text-muted: #c2bcb0`, `--text-dim: #9e988d`).

## Recommended Next Iterations (v5)

1. **Local Reference Track Spectral Matching** (in-browser or local-only analysis, zero copyrighted audio committed): analyze user-supplied reference MP3s (e.g., *First Sleep*, *Catherine's Theme*, *Don't Bother They're Here*, *Noumenon*) for exact spectral tilt, overtone ratios, attack/decay curves, and stereo reverb RT60 to dial presets & custom DSP curves even closer.
2. **Minimalist Arpeggio Pulse Mode** (*Philip Glass*, *Hania Rani*, *Joep Beving — Midwayer*): optional gentle eighth-note felt/harp pulse toggle.
3. **Offline PWA Service Worker Cache**: pre-cache `public/samples/` (`6.63 MB`) for 100% offline listening.
4. **MIDI Export & Custom Arc Editor**: export evolving progressions or edit individual nodes on the Elevation Curve.
