# synth — Handoff & Next Iterations

This repo contains **v8** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA featuring **all 20 measured reference Song Studies**, **8 Album Worlds (24 movements)**, a **100% Public Domain / CC0-1.0 87-file 320kbps studio sample library** (newly upgraded with real mid-side studio rubber-mallet steelpan + Renaissance 8' bellows harmonium & church pedal), a **human micro-rubato phrasing engine**, and a redesigned **glitch-free 2.5D/3D Harmonic Graph** & **bottom-transport spatial layout**.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v8)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 26/26 passing tests):
  - `samples.ts` — **87-File 100% Public Domain / CC0-1.0 320kbps Stereo Pack** (`public/samples/`, DFT pitch-verified):
    - **7× Studio Soft-Mallet Tenor Steel Drum (`jlearman.SteelDrum`, Public Domain / Unlicense):** mid-side stereo AT4033a+B3 Layer 2 mellow rubber mallet (`steel_c4` .. `steel_a5`), replacing GM steel drums so *First Sleep* and *Don't Blow It* retain singing `520–1500Hz` steelpan tone without calypso harshness or muffled synth airiness.
    - **7× Renaissance 8' Bellows Organ / Harmonium & Open Church Pedal (`VCSL`, CC0-1.0):** (`harm_c2` .. `harm_c5`) delivering chest-resonating bellows-organ weight for *Atomos I*, *Greg Haines*, *Noumenon*, *Catherine's Theme*, and *Stars of the Lid*.
    - Plus Knight Felt Upright Piano + key-bed/pedal foley, Chamber Cello & Viola Sections, Orchestral French Horn, Quiet Pipe Organ, Concert Clarinet, Clean Studio Electric Guitar (`Emilyguitar`), Outrigger Marimba, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
  - `studies.ts` — **All 20 Measured Reference Song Studies** + **`applyHumanRubato()`** human expression engine (phrase-arch micro-timing, end-of-bar breath ritardando, and per-finger hand-weight velocity breathing):
    - Stars of the Lid (*Don't Bother They're Here*), Greg Haines (*Caden Cotard*), Adam Wiltzie (*Bridget's Theme*), Cliff Martinez (*First Sleep*, *Is That What Everybody Wants*, *Don't Blow It*, *Hi Energy Proton Accelerator*), Goldmund (*Sometimes*), Hammock (*Pei*), Helios (*Bless This Morning Year* — retuned to measured E♭m/G♭ 61% low-mid warmth!), Max Richter (*They Will Shade Us With Their Wings*), Robyn Miller (*Catherine's Theme* — retuned to measured Gm 85% sub!), A Winged Victory for the Sullen (*Atomos I*, *Our Lord Debussy*, *A Symphonie Pathetique*), Joep Beving (*Noumenon*, *Impermanence*, *Midwayer*, *Paris s'enflamme*), and The Dead Texan (*Taco DE Macque*).
  - `theory.ts` — **Plain-English Music Theory Decoder & Harmonic Quality Visual Classifier** (`getChordVisualSpec`): maps chord qualities (`m`, `maj7`, `add9`, `sus`, `ø7`, `5`) to distinct colors, geometric node shapes, and 2.5D depth cues.
  - `engine.ts` — **8-Step Lookahead Queue (`QUEUE_LENGTH = 8`) + Synchronous Atomic State Emits** (eliminating timeline jumps and right-edge curve kinks), wired `HARMONIUM_ZONES` into both pedal and low-mid sustained voices, single musical warm LPF (`1480–3400Hz`) with intact `0.0s` rubber-mallet attack on `triggerMalletNote()`, live `manualOverrides` lock, zero-crackle `cancelAndHoldAtTime`, and 1s silent pause.
- `src/components/LivingStage.tsx`, `src/App.tsx`, `src/styles.css`:
  - **Removed top title/logo bar** for a clean, focused instrument layout.
  - **Exact Vertical Spatial Hierarchy:**
    1. **Top Row:** Left = **2.5D/3D Glitch-Free Harmonic Graph** (strict SVG `<clipPath>` & canvas bounds, zero black text borders, 8-step buffered smooth scrolling, single-color main curve, clean non-cheesy riding dot, subtle receding perspective floor & bottom fade, meaningful chord-quality color curtains & shapes, and real Bass/Mid/Top voiced-note lines) + **Collapsible Chord Theory Explainer** with smooth **0.5s fade-out → 0.5s fade-in** transition; Right = Simplified **`Acoustics`** panel combining **`Room` / `Hall` / `Cathedral` / `Cloud` / `Custom`** presets with sliders.
    2. **Middle Band:** **Session Controls** + Library modal (`20 Song Studies` & `8 Album Worlds`).
    3. **Lower Band:** **Instruments** (6 interactive live-pulsing voice sliders).
    4. **Pinned Bottom Transport Bar:** **Play/Pause**, **Mute/Unmute + Volume slider**, **Save Mix**, **Sample Credits**, and mobile **Acoustics** drawer toggle.

## Recommended Next Iterations (v9)

1. **Continuous Morph Between Song Studies (2D/Macro Interpolation):** let users pick any 2 or 3 Song Studies (e.g. *First Sleep* ↔ *Atomos I* ↔ *Impermanence*) and continuously blend their exact instrument/acoustics/rubato DNA across the spaces in between.
2. **Real Recorded Acoustic Slide Guitar & Bowed Double Bass Layers:** add CC0 acoustic/slide guitar and contrabass harmonics for even closer acoustic fidelity on *Helios* and *Hammock*.
3. **Offline PWA Service Worker Pre-Cache:** pre-cache all 87 `public/samples/*.mp3` files for zero-latency airplane-mode listening.
