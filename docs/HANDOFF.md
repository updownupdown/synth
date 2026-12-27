# synth — Handoff & Next Iterations

This repo contains **v7** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA built around a connected **Full Session Map → Active Scrolling Theory Stage → Sound & Space** hierarchy, with **8 Album Worlds (24 presets)** AND **8 Faithful Track-Inspired Song Studies** verified by ear against the user's 20 reference tracks (analyzed locally only; zero copyrighted audio ever stored or bundled).

Live URL: https://updownupdown.github.io/synth/

## What's Built (v7)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 25+ passing tests):
  - `studies.ts` — **8 Faithful Reference-Track Song Studies** (deterministic arrangements, zero random phrase generation):
    - *First Sleep* (Cliff Martinez — Solaris), *Bless This Morning Year* (Helios), *Impermanence* (Joep Beving), *Pei* (Hammock — Columbus), *Don't Bother They're Here* (Stars of the Lid), *Catherine's Theme* (Robyn Miller — Riven), *Atomos I* (A Winged Victory for the Sullen), and *Taco DE Macque* (The Dead Texan).
  - `theory.ts` — **Plain-English Music Theory Chord Decoder**: breaks real chord symbols (`Fadd9`, `Cm9`, `E♭maj7`, `Aø7`, `Dsus4`, `B♭5`, etc.) into their root, quality, component notes, symbol token meanings (`m`, `add9`, `maj7`, `sus4`, `ø7`), and a 1-sentence explanation of why the chord evokes its mood.
  - `worlds.ts` — **Expanded to 8 Album Worlds (24 Movements)**: added *Minimalist Organ* (*Greg Haines / Max Richter / Philip Glass / Noumenon*) and *Dusty Salon* (*The Dead Texan / Dustin O'Halloran / Hammock / Balmorhea*).
  - `engine.ts` —
    - **100% Working Live Controls (`manualOverrides` + live voice `updateMix`):** fixed the Auto Drift overwrite bug where `tickDrift()` snapped user sliders (`Strings`, `Room`, `Chord Speed`) back every 500ms, and added live `updateMix()` + `subBus` routing so dragging any instrument slider updates already-sounding voices in 50ms.
    - **Dark, Non-Cheesy Solaris Steelpan:** cascaded 2-stage `-24dB/oct` lowpass (`620 + brightness * 760 Hz`), `18ms` soft rubber-mallet attack skipping the metallic strike, warm `360Hz` body boost, blended with warm low-passed Outrigger Marimba (`MARIMBA_ZONES`).
    - **Expressive Singing Electric Guitar + Soft Dusty Helios Pulse:** added `bendFromMidi` smooth pitch-glides to `triggerPluckNote()` + subtle `triggerDustyPulse()` for *Bless This Morning Year*.
    - **Continuous Left-Anchored Rolling Lookahead Queue:** `progression[0]` is always the active chord anchored on the left `NOW` rail while upcoming chords glide smoothly leftward.
  - `samples.ts` — **80-File 320kbps CBR Stereo Studio Sample Pack** (`public/samples/`, `8.39 MB`, strictly permissive CC0-1.0 & CC-BY 3.0).
- `src/components/LivingStage.tsx`, `src/App.tsx`, `src/styles.css`:
  - **Calm, Left-Anchored Continuously Scrolling Theory Curve:** steady main harmonic line + 2 slow-breathing macro-swell secondary ribbons (zero glitchy fast shaking!), fixed `Open / Mid / Deep` Y-axis, real chord symbols (`Fadd9`, `Cm9`, `E♭maj7`), interactive **Music Theory Decoder Strip**, redundant bottom progress bar removed.
  - **Connected Session Map → Active Stage + Clean Library Modal:** removed duplicate world strips and awkward inline dropdown; replaced with a visual connector bridging the active Session chapter down into the stage and a clean 2-tab **Library Modal** (`Song Studies (8)` & `Album Worlds (8)`).
  - **Plain-English Controls:** renamed `Master Output` → `Volume`, `Progression Pace` → `Chord Speed`, `Space & Character` → `Room Acoustics & Tone`, with concise 1-line hints under every slider.

## Recommended Next Iterations (v8)

1. **Offline PWA Service Worker Pre-Cache:** cache all 80 `public/samples/*.mp3` files (`8.39 MB`) for true airplane-mode listening.
2. **Additional Reference Studies:** add studies for *Max Richter — They Will Shade Us With Their Wings*, *Greg Haines — Caden Cotard*, and *Goldmund — Sometimes* based on user feedback on the first 8.
3. **Custom Chord Sequence Builder:** let users click/reorder chords directly on the Theory Curve to compose their own progressions.
