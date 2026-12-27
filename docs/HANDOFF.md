# synth — Handoff & Next Iterations

This repo contains **v3** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA built around a continuous **Session → Album Worlds → Wet+Dry Recipes** architecture informed directly by the user's 1,127-track ambient, piano, soundtrack, warm-blanket, and drone library.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v3)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 22 passing tests):
  - `worlds.ts` — **Session → World → Recipe** hierarchy:
    - **6 Curated Album Worlds** (*Cathedral Strings*, *Orbital Steelpan / Solaris*, *Midnight Felt*, *Tape Clarinet*, *Sunlit Memory*, *Shadowed Vault*), each with 3 internal wet+dry movement **Recipes** and tangential neighbor links.
    - **6 Color-Coded Dry Voices** (`DRY_VOICES`: Bowed Strings, Felt Piano, Solaris Steelpan, Tape Clarinet, Muted Pluck, Sub Tape) + **6 Emotional Tones** (`Auto`, `Deep Melancholy`, `Bittersweet Glow`, `Weightless Orbital`, `Shadowed Mystery`, `Warm Blanket`).
    - Smooth cosine-eased multi-minute Sound Drift (`blendSynthParams`) and multi-hour Session Meta-Arc planner (`buildSessionMetaArc`, `stay` / `nearby` / `journey` scopes + `1× / 4× / 12×` speed).
  - `samples.ts` — **41-File Studio CC0-1.0 Sample Library** (`public/samples/`, `2.16 MB`, `128kbps` stereo, 30Hz high-passed, DC-cleaned, DFT pitch-verified):
    - 9 Knight Upright Piano pianissimo zones + 6 Pedal/Release foley samples (*Versilian VCSL*, Simon Dalzell / Ivy Audio)
    - 11 Chamber Cello & Viola Section sustained zones (*Versilian Studios VSCO-2-CE*)
    - 5 Concert Clarinet sustained zones (`susLong v1`, *VSCO-2-CE*)
    - 5 Bowed Vibraphone sustained zones (*Versilian VCSL*)
    - 5 Concert Harp pluck zones (*VSCO-2-CE*, DFT-verified scientific pitch)
  - `mallet.ts` — Physically-modeled **Solaris Steelpan / Metal Drum** modal voice paired with CC0 Bowed Vibraphone sustain.
  - `worklet.ts` — **Zero-Crackle Audio-Thread DSP**: `AudioWorkletNode` 4-grain `+12st`/`+7st` granular shimmer & stereo ring capture, fixed tape WaveShaper curve with smooth pre/post drive gains, pop-free dual-convolver reverb crossfade, staggered cosine-crossfaded string/clarinet/vibe sustain loops, brickwall `±0.94` soft-ceiling limiter, and sample-accurate linear-to-zero shutdowns.
  - `shimmer.ts` — Pure TypeScript radix-2 FFT phase-randomized **PaulStretch Cloud Freeze**.
  - `foley.ts` — Mechanical key-bed, damper-release, and pedal foley engine.
  - `harmony.ts` — 8 neo-classical modes with plain-English emotional labels (`feeling`, `pull`, `elevation: 0..100`) as primary and chord symbols (`Dm(add9)`, `B♭maj9`) as sub-labels, ToneMood-aware circle-of-fifths / modal key evolution, and lookahead queue planning.
  - `reverb.ts`, `wav.ts`, `engine.ts` — Full v3 Web Audio engine with continuous Auto-Drift, Freeze, and stereo WAV recording.
- `src/components/`:
  - `WorldStage.tsx` — Multi-hour Session Journey Meta-Arc strip, 6 color-coded Album World cards with live dry-ingredient bars, active World Recipe drift bar, and living audio horizon ribbon.
  - `HarmonicArcGraph.tsx` — Emotional Tone selector + smooth SVG **Emotional Elevation Curve** with flowing voice-leading pitch strands, plain-English primary labels, chord-symbol sub-labels, and DOM-ref animated progress bar.
  - `InstrumentRadar.tsx` — Live 6-Axis Color-Coded Dry-Ingredient Radar + paired color-coded voice sliders with `Auto Drift / Mix Locked` toggle.
- `src/App.tsx` — Streamlined nocturnal studio UI: `WorldStage` + `HarmonicArcGraph` + plain-English playable Chord Pads + 1.5-octave touch/laptop keyboard, and right rail (`Dry Ingredients Radar + Sliders`, `Wet Space & Pace`, collapsible `Fine Tuning & Key Lock`, `Save Custom Recipe`, and `Notes` with full CC0 credits).

## Recommended Next Iterations (v4)

1. **Minimalist Arpeggio Pulse Mode** (*Philip Glass*, *Hania Rani*, *Joep Beving — Hanging D*): optional gentle eighth-note felt/harp pulse toggle inside Recipes.
2. **Client-Side Local Reference Track Analyzer**: drag-and-drop local audio in-browser to measure spectral tilt, brightness, and decay time to suggest a matching World + Recipe (zero copyrighted audio uploaded or stored).
3. **Offline PWA Service Worker Cache**: pre-cache `public/samples/` (`2.16 MB`) for 100% offline listening on flights.
4. **MIDI Export & Custom Arc Editor**: export evolving progressions or edit individual nodes on the Elevation Curve.
