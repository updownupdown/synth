# synth — Handoff & Next Iterations

This repo contains **v6** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA built around a streamlined **Session & Soundworlds → Unified Living Stage → Sound & Space** hierarchy, calibrated against direct listening and spectral/phrasing audits of 20 reference tracks (analyzed locally only; zero copyrighted audio ever stored or bundled).

Live URL: https://updownupdown.github.io/synth/

## What's Built (v6)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 23 passing tests):
  - `composer.ts` — **Organic Human Phrasing & Motif Memory Composer** replacing mechanical chord-roll + random-note loops with 5 distinct performance grammars:
    - `glacial` — zero arpeggios/rolls; unbroken legato string/horn/organ swells + occasional solitary clarinet/chime (*Subterranean Pedal*, *Zero-Gravity Haze / Proton Accelerator*, *Stars of the Lid*, *Riven*)
    - `solaris-cell` — persistent 3–5 note minimalist steelpan cell evolving across the 6-step phrase with interlocking low woody marimba bass pulse (*First Sleep*, *Don't Blow It*)
    - `ambient-guitar` — relaxed fingerpicked clean electric guitar syncopations + Hammock-style volume-pedal swells (*Morning Guitar / Helios / Hammock*)
    - `lyrical-piano` — open 2-note left-hand anchors + rubato singing Question/Answer/Echo melody with breathing rests (*The Dead Texan — Taco DE Macque*, *Goldmund*, *Beving*)
    - `rippling-felt` — breathing felt-piano ripples with human wrist velocity waves (*Impermanence*)
  - `samples.ts` — **80-File 320kbps CBR Stereo Studio Sample Pack** (`public/samples/`, `8.39 MB`, strictly permissive CC0-1.0 & CC-BY 3.0, peak-balanced, 28–30Hz high-passed, DFT pitch-verified):
    - **NEW:** 7 Real Acoustic Trinidadian Steel Drums (`steel_g3..a5`, *FluidR3_GM* by Frank Wen, CC-BY 3.0)
    - **NEW:** 7 Clean Studio Hollow-Body Electric Guitar (`eguitar_e2..a4`, *Karoryfer Emilyguitar*, CC0-1.0)
    - 9 Knight Upright Piano + 6 Pedal/Release foley (*Versilian VCSL*, CC0-1.0)
    - 11 Chamber Cello & Viola Sections + 5 French Horn + 6 Quiet Pipe Organ + 5 Concert Clarinet + 5 Concert Harp (*VSCO-2-CE*, CC0-1.0)
    - 6 Outrigger Marimba + 5 Bowed Vibraphone + 4 Bowed Wine Glasses + 4 Hand Chimes (*Versilian VCSL*, CC0-1.0)
  - `engine.ts` & `harmony.ts`:
    - **Zero-Crackle Chord/Phase Switching:** sample-accurate `cancelAndHoldAtTime` (`safeHoldParam`) + `setTargetAtTime` voice release (eliminates mid-ramp jumps), **legato common-tone reuse** (shared pitches stay unbroken across chords), and **24ms staggered voice spawning**.
    - **Stereo Modulated Chorus Bus (`guitarChorusIn`)** for clean electric guitar + slow `0.88s` volume-pedal swells.
    - **Fixed 6-Step Musical Phrase (`phraseStepIndex: 0..5`):** nodes stay stationary while the playhead glides `1 → 6` (zero EQ recalibration), refreshing motif + phrase cleanly after step 6.
    - **Zero Unexpected Silent Dropouts:** permanently eliminated `"Pause & Air"` silent steps (`isSilence = false`).
- `src/components/LivingStage.tsx`, `src/App.tsx`, `src/styles.css`:
  - **Unified Full-Width Vibrating Tone Curve:** responsive `ResizeObserver` canvas spanning 100% width (zero desktop left void), fixed Y-axis guide (`Open / Mid / Deep`), brighter multi-instrument color washes, and the live audio waveform vibrating **directly along the active Tone Curve** with smooth mobile auto-follow scrolling.
  - **Generous Session + 1-Click Soundworld Strip + Rich `All Worlds & Presets` Browser** (lineage, descriptions, and direct movement pills — replacing the duplicate Notes tab).
  - **Single-Source Interactive Bottom Instrument Dock:** 6 live-pulsing color-coded instrument cards with inline sliders and `Auto Drift` toggle (removing duplicate right-rail sliders).
  - **Decluttered Chrome:** removed `Freeze`, `Rec`, bottom 8 chord pads, duplicate right-rail instrument sliders, and duplicate Notes tab; verified visually at desktop (`1280×720`) and phone (`390×844`).

## Recommended Next Iterations (v7)

1. **Offline PWA Service Worker Pre-Cache:** cache all 80 `public/samples/*.mp3` files (`8.39 MB`) for true airplane-mode listening.
2. **Optional Soft Brushed Texture Layer:** ultra-warm low-passed vinyl/brushed pulse toggle for *Helios — Bless This Morning Year* grooves.
3. **Interactive Motif / Arc Sculpting:** drag individual phrase nodes vertically on the Tone Curve to sculpt custom emotional arcs.
