# synth — Handoff & Next Iterations

This repo contains **v10** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA implementing **Layout Concept 2 ("Split Library Rail")**, a **114-file 100% Public Domain / CC0-1.0 320kbps studio sample library** (newly expanded with **Hard-Mallet Vibraphone** & **Dry Rosewood Xylophone**), **smooth 3.6s cosine section crossfades across all 32 multi-section Song Studies**, and **deep ear-audited recalibrations for Solaris, Moiety Caves, and Midwayer**.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v10)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 26/26 passing tests):
  - `samples.ts` — **114-File 100% Public Domain / CC0-1.0 320kbps Stereo Pack** (`public/samples/`, DFT pitch-verified & ear-auditioned):
    - **6× Hard-Mallet Metallic Vibraphone (`VCSL`, CC0-1.0):** (`vibe_c3..vibe_e5`, DFT-verified MIDI `60..88`) routed through warm overdrive + post-shaper `2350Hz` lowpass + `-10dB` calibrated headroom for Cliff Martinez's *First Sleep* (`0:30` & `2:10`) and Solaris studies — replacing v9's overly loud/high piercing glockenspiel!
    - **5× Dry Hollow Rosewood Xylophone (`VCSL Medium Mallets`, CC0-1.0):** (`xylo_g3..xylo_g5`, DFT-verified MIDI `67..91`) powering Robyn Miller's *Moiety Caves* & Riven wooden cavern percussion (`triggerWoodXyloNote`).
    - Plus 7× `jlearman.SteelDrum` (recalibrated to pure singing 86% steelpan with `680Hz` hollow steel-bowl resonance), 5× `GLOCK_ZONES`, 6× `VIOLIN_ZONES`, 5× `REED_ZONES` + 7× Full-Stop `HARMONIUM_ZONES`, Knight Felt Upright Piano + Foley, Chamber Cello & Viola, French Horn, Quiet Pipe Organ, Clarinet, Clean Electric Guitar, Outrigger Marimba, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
  - `engine.ts`:
    - **Seamless Section Transitions (`sectionRamp`):** Natural Song Study section changes now smoothly cosine-interpolate all mix/acoustics parameters over `3.6s` (with `0.55s` dual-convolver crossfades and unbroken note tails) — eliminating jarring transitions across all 32 studies!
    - **Hollow Glassy Riven Cavern Synth Pad (`isHollowCavernVoice`):** Replaces buzzing organ/harmonium with an eerie hollow glassy flute/choir cavern synth pad for *Moiety Caves*, *Gateroom*, and *Catherine's Theme* while preserving *Atomos I*'s celebrated free-reed harmonium whine.
    - **Recalibrated Steelpan (`triggerMalletNote`), Warm-Distorted Midrange Vibraphone Bar (`triggerGlockNote`), & Rosewood Xylophone (`triggerWoodXyloNote`).**
  - `studies.ts` — **All 32 Multi-Section Whole-Song Reference Studies** with rebuilt **First Sleep** (pure 124 BPM steelpan + midrange distorted vibraphone bar), **Moiety Caves** (hollow cavern breath pad + dry ping-pong Rosewood Xylophone bursts + stone cavern drums), and **Midwayer** (solo close felt piano, 8–10 → 13–15 → 18–20 flowing notes/bar with zero synth drone and silky section glides).
- **Concept 2 UI (`src/components/LivingStage.tsx`, `src/App.tsx`, `src/styles.css`):**
  - **Desktop (`1280×720`+):** Persistent left inline **Library Rail** (`32 Studies | 8 Worlds` + live filter, zero Library modal!), right focus workspace (**Session Strip** above 2-column **Instruments** + inline **Acoustics**), **full-width next-gen 3D bottom Harmonic Graph** (with integrated top Section/Movement ribbon, 3D floor reflection ellipses under every chord drop-stem, and whisper-clean collapsible inline Chord Theory + legend footer), and redesigned **Bottom Transport Bar** (`Save` inline non-modal popover + polished `Credits` modal on LEFT · wider/taller tactile amber `Play/Pause` hero button in CENTER · `Mute + Volume` on RIGHT).
  - **Mobile (`390×844`):** Single-panel top tab bar (`Library | Session | Instruments | Acoustics`) showing one workspace section at a time while keeping the **compact full-width 3D Harmonic Graph ALWAYS pinned directly above the hero Play bar**.

## Recommended Next Iterations (v11)

1. **Continuous Morph Between Song Studies:** Pick any 2–3 studies (e.g. *First Sleep* ↔ *Atomos I* ↔ *Midwayer* ↔ *Moiety Caves*) and continuously interpolate their exact DSP/instrument/rubato DNA across the spaces in between.
2. **Deep Ear-Audited Polish Pass on Remaining Studies:** Apply our exact v10 forensic listening + offline audition loop to *Paris s'enflamme*, *Dervish*, *Atrus' Theme*, *Death Shall Have No Dominion*, and *Broken Harbors*.
3. **Offline PWA Service Worker Pre-Cache:** Pre-cache all 114 `public/samples/*.mp3` files for zero-latency offline listening.
