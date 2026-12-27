# synth — Ambient & Chamber Soundworld Instrument

A phone-first, offline-capable Web Audio PWA for evolving ambient drones, close-miked felt upright piano, sustained chamber strings, analog tape space, and real-time harmonic exploration.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v2)

- **Hybrid CC0 Micro-Sample + Synthesis Engine (`Hybrid Samples` / `Pure Synth` A/B)** — ~955 KB curated **CC0-1.0** sample pack routed through our analog tape, echo, and vault reverb bus:
  - Close player-perspective pianissimo **Knight Upright Piano** (*Versilian VCSL*, Simon Dalzell / Ivy Audio) shaped through dynamic felt damping
  - Seamlessly crossfade-looped **Chamber Cello & Viola Sections** (*Versilian Studios VSCO-2-CE*) morphed by register and Body/Formant control
  - **Mechanical Key-Bed & Pedal Foley** blending real Knight Upright pedal/release recordings with procedural felt & wood resonance
- **True Granular Shimmer & PaulStretch Cloud Freeze** — real-time `+12st` / `+7st` Hann-windowed granular shimmer fed into the convolution vault, plus a pure TypeScript radix-2 FFT phase-randomized **PaulStretch Freeze** that turns any played piano note or string chord into an endless stereo cloud.
- **2D Soundworld X–Y Pad (8 Generalized Archetypes)** — smooth inverse-distance interpolation across *Glacial Vault*, *Glass Horizon*, *Chamber Elegy*, *Obsidian Mist*, *Cathedral Chamber*, *Warm Tape Keys*, *Subterranean Tape*, and *Intimate Felt*.
- **Evolving Harmony & Live Visual Progression Timeline** — by default, chords and keys smoothly evolve across closely related modes (with optional **Lock Key** and **Restrict Chords** controls). The live **Harmonic Arc** strip previews upcoming chords with Roman numerals, chord symbols (`Dm(add9)`, `B♭maj9`), music-theory functions, key-modulation bridges, and click-to-jump playback.
- **Streamlined 8 Core Sliders + Fine Tuning Drawer** — quick tactile control over the essentials (`Strings & Drone`, `Felt Piano`, `Brightness`, `Space Mix`, `Granular Shimmer`, `Tape Drift`, `Progression Pace`, `Master`), with deeper sound-design parameters tucked into an expandable **Fine Tuning** drawer.
- **Live Stereo WAV Recording** — capture sessions directly to a 16-bit stereo `.wav` file.

Zero copyrighted recordings are used or shipped. All bundled audio samples are strictly **CC0-1.0 (Public Domain)** and credited in the app's **Notes** tab.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (interpolation, key evolution, sample zones, FFT PaulStretch, foley, WAV)
npm run build   # type-check and production build to dist/
```

Every push to `main` runs tests, builds, and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
