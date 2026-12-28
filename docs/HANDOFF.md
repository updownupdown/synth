# synth — Handoff & Next Iterations

This repo contains **v9** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA featuring **all 32 Whole-Song Multi-Section Reference Studies**, **8 Album Worlds (24 movements)**, a **100% Public Domain / CC0-1.0 103-file 320kbps studio sample library** (newly upgraded with **Full-Stop Renaissance Organ + Real Free-Reed Metal Harmonium Whine**, **Saturated Metallic Glockenspiel / Xylophone**, and **Soaring High Chamber Violins**), a **human micro-rubato phrasing engine**, and a **glitch-free 2.5D/3D Harmonic Graph** with **clickable Multi-Section Song Study navigation**.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v9)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 26/26 passing tests):
  - `samples.ts` — **103-File 100% Public Domain / CC0-1.0 320kbps Stereo Pack** (`public/samples/`, DFT pitch-verified & ear-auditioned):
    - **5× Metallic Glockenspiel / Xylophone (`VCSL`, CC0-1.0):** (`glock_g4..glock_g6`, sounding MIDI `79..103`), routed through warm `WaveShaper` tube overdrive + `2550Hz` metallic presence for *First Sleep* (`0:30` & `2:10`) and Solaris bell sparkle.
    - **6× High Chamber Violin Section (`VSCO-2-CE`, CC0-1.0):** (`violin_g3..violin_d6`, MIDI `55..86`), delivering soaring upper-register violins for *First Sleep* (`2:02` climax), *Atomos I* & *V*, *All Farewells Are Sudden*, and *Max Richter*.
    - **Upgraded 5× Full-Stop Renaissance Organ (`VCSL`, CC0-1.0) + 5× Real Free-Reed Metal Harmonium Whine (`VCSL Hohner-Special20`, CC0-1.0):** (`harm_c3..c5` + `reed_c3..c5`), layered with `210Hz` chest oomph + `1280Hz` nasal reed formant + warm saturation so *Atomos I* finally has unmistakable bellows heft and vibrating free-reed whine!
    - Plus 7× Studio Soft-Mallet Tenor Steel Drum (`jlearman.SteelDrum`), Knight Felt Upright Piano + Foley, Chamber Cello & Viola, Orchestral French Horn, Quiet Pipe Organ, Concert Clarinet, Clean Electric Guitar, Marimba, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
  - `studies.ts` — **All 32 Whole-Song Multi-Section Reference Studies** (`sections: StudySection[]`, `flattenStudyBars()`, `arrangeStudyBar()`, `applyHumanRubato()`):
    - **Dropped *Bless This Morning Year* (Helios)** per user decision.
    - **Added all 13 newly supplied reference tracks** (AWVFTS *All Farewells Are Sudden* & *Atomos V*; Joep Beving *Dervish* & *For Steven*; Robyn Miller *Atrus' Theme*, *Gateroom*, *Moiety Caves*, *Gehn Speaks*; Cliff Martinez *Death Shall Have No Dominion* & *Wear Your Seatbelt*; Stars of the Lid *Broken Harbors*; The Dead Texan *Aegina Airlines* & *La Ballade D'alain Georges*).
    - **Whole-Song Multi-Section Evolution:** Every study now progresses across 4–5 distinct sections (`Intro → Layer Entry / Build → Climax → Resolve`) with live `paramsPatch` instrument/acoustics shifts and arrangement changes — including exact 5-section *First Sleep* (`0:00 Dry Steelpan Intro` at crisp 124 BPM → `0:30 Distorted Metal Bell` → `1:30 Mid Strings Bloom` → `2:02 High Violin Climax` → `2:10 Metallic Bell Cadence`) and exact 4-section *Atomos I* (`0:00 Quiet Bellows Inhale` → `1:45 Reedy Harmonium Surge` → `4:45 Cathedral Brass & Violin Wall` → `7:30 Deep Sub Resolve`).
  - `engine.ts` — Multi-section Song Study playback (`selectSongStudy`, `jumpToStudySection`), `'glock'` (`triggerGlockNote` with warm saturation) and `'violin'` (`triggerSoaringViolinNote`) voice dispatch, upgraded full-stop + free-reed harmonium synthesis in `triggerDroneVoice()`, `8`-step lookahead queue, live `manualOverrides` lock, zero-crackle `cancelAndHoldAtTime`, and exact `1.0s` silent pause.
- `src/components/LivingStage.tsx` & `src/App.tsx`:
  - **Clickable Multi-Section Song Study Pills** in the stage header (e.g., click straight to `0:30 Distorted Metal Bell` or `2:02 High Violin Climax` in *First Sleep*!) + dynamic `32` Studies & `103` CC0 sample credits display.

## Recommended Next Iterations (v10)

1. **Full Layout Overhaul (from user's selected v9 Mockup Concept):** Move the next-gen 3D Harmonic Graph full-width to the bottom directly above the redesigned Play bar (`Save / Credits` left, wider/taller hero `Play/Pause` center, `Mute + Volume` right), remove Library/Save modals in favor of inline panels/popovers, polish the Credits modal, and use single-panel tabs on mobile with the compact graph always pinned at the bottom.
2. **Continuous Morph Between Song Studies:** Pick any 2–3 studies (e.g. *First Sleep* ↔ *Atomos I* ↔ *Impermanence*) and continuously interpolate their exact DSP/instrument/rubato DNA across the spaces in between.
3. **Offline PWA Service Worker Pre-Cache:** Pre-cache all 103 `public/samples/*.mp3` files for zero-latency offline listening.
