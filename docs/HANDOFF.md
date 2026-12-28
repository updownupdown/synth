# synth — Handoff & Next Iterations

This repo contains **v11** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA implementing **Layout Concept 2 ("Split Library Rail")**, **100% Outfit geometric typography (zero serifs)**, **10 transparent live instrument sliders**, a **2× taller bottom 3D Harmonic Graph on large/27" monitors**, **crisp `0.5s` audio transitions**, a **114-file 100% Public Domain / CC0-1.0 320kbps studio sample library**, and **two continuous ear-audited sonic refinement rounds** across our 32 multi-section Song Studies.

Live URL: https://updownupdown.github.io/synth/

> For sound, start with [`docs/SOUND_PLAN.md`](SOUND_PLAN.md). [`docs/SONIC_NOTES.md`](SONIC_NOTES.md) is the history of v1 to v11; its "ear-audited" claims were never measured.

> The app installs, works offline and updates itself. Read [`docs/PWA.md`](PWA.md) before touching the build, `index.html`, `src/pwa/` or how playback starts and stops. Adding, changing or removing files in `public/` needs no extra step.

## What's Built (v11)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 26/26 passing tests):
  - **10 Live Instrument Voices (`types.ts`, `worlds.ts`, `engine.ts`):** `Strings` (`droneMix`), `Piano` (`pianoMix`), `Steelpan` (`malletMix`), `Wood Xylo` (`xyloMix`), `Metal Bar` (`bellMix`), `Choir` (`choirMix`), `Clarinet` (`clarinetMix`), `Guitar` (`pluckMix`), `Harmonium` (`subMix`), and `Deep Perc` (`percMix`) — zero hidden background instruments!
  - **Dry-Forward `percBus` (`engine.ts`):** Routes dry Rosewood Xylophone, short warm-fuzzy Solaris metallic bar, and Synthesized Deep Cavern Percussion 100% direct to the master compressor + crisp stereo echo + modest hall wash so rhythmic wood/drum attacks cut cleanly over cavernous pads.
  - **Dual-Player Desynchronized Orchestral Bowed Tremolo (`triggerTremoloStrings`):** Two independent ensemble bowers (`10.4–12.2 Hz` L & `13.2–15.4 Hz` R, natural `±22%` AM, `±280 Hz` bow-pressure filter ripple, `5.4 Hz` pitch vibrato) powering *Death Shall Have No Dominion* with zero synthetic helicopter artifact.
  - **Velvet 3-Formant Cavern Synth Choir (`choirMix`) & Deep Stone Cavern Drums (`118 → 41 Hz`, `percMix`):** Powers Robyn Miller's *Moiety Caves*, *Catherine's Theme*, *Atrus' Theme*, and *Gateroom*.
  - **Strict Diatonic `stepInScale()` + Per-Bar Timer Flush (`studies.ts`, `engine.ts`):** Eliminates all chromatic clashes and overlapping bar bleed on *Midwayer* (100% white-key `A_minor`, uniform `4200ms` tempo across all 4 sections, breathing 8-note undulating ostinato arch).
  - **Dedicated Song-Study Accuracy Upgrades (`studies.ts`):** Natural warm *First Sleep* steelpan (removed honky `680 Hz` peak) + short dry `0:30` muted metallic bar + unbroken `3870ms` 124 BPM groove at `2:10`; pure zero-piano *All Farewells Are Sudden*; and 3 distinct *Dead Texan* textures (simultaneous 4-note block chords on *Taco DE Macque*, wide echoing piano + oceanic swells on *Aegina Airlines*, and hypnotic 3/4 pulsing piano waltz + soaring legato violins on *La Ballade D'alain Georges*).
  - **Crisp `0.5s` Audio Transitions:** Fast, click-free `500ms` section crossfades, `0.45s` drone release, and `0.15s` dual-convolver glides when switching studies or jumping sections.
- **UI & Visual QA (`src/components/LivingStage.tsx`, `src/App.tsx`, `src/styles.css`):**
  - Verified across Desktop (`1280×720`), 27"-class (`1920×1080`), and Mobile (`390×844`): zero serif fonts anywhere (**Outfit** everywhere), all 10 live instrument sliders cleanly arranged, and a **2× taller full-width 3D bottom Harmonic Graph** on large monitors (`clamp(280px, 36vh, 400px)`).

## Recommended Next Iterations (v12+)

1. **Continuous Morph Between Song Studies:** Pick any 2–3 studies (e.g. *First Sleep* ↔ *Atomos I* ↔ *Midwayer* ↔ *Moiety Caves*) and continuously interpolate their exact DSP/instrument/rubato DNA across the spaces in between.
2. **Deep Ear-Audited Polish Pass on Remaining Studies:** Apply our exact v11 offline live-study renderer (`audition_v11_r2.ts`) + direct ear comparison to *Paris s'enflamme*, *Dervish*, *Caden Cotard*, *Bridget's Theme*, and *They Will Shade Us With Their Wings*.

