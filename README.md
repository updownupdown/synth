# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions: close-miked felt upright piano, sustained chamber strings & French horn, real acoustic Solaris steelpan, clean chorus electric guitar, tape-delayed clarinet, pipe organ pedal, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v6)

- **Organic Human Phrasing (`src/audio/composer.ts`)** — Five musical phrasing grammars with phrase-level motif memory replace formulaic chord-roll loops: pure unbroken `glacial` swells (zero arpeggios/rolls), minimalist `solaris-cell` steelpan/marimba cycles, `ambient-guitar` fingerpicking + volume-pedal swells, `lyrical-piano` open left-hand anchors + rubato Question/Answer melodies, and `rippling-felt` wrist-wave arpeggios.
- **80-File 320kbps Stereo Studio Sample Pack (`8.39 MB`, CC0-1.0 & CC-BY 3.0)** — DFT pitch-verified and peak-balanced:
  - **Strings & Horn** (*VSCO-2-CE* CC0-1.0 Chamber Cello, Viola Sections & Orchestral French Horn)
  - **Felt Piano** (*Versilian VCSL* CC0-1.0 Knight Upright Piano `Player_vl1` + mechanical key-bed/pedal foley)
  - **Solaris Steelpan** (*FluidR3_GM* CC-BY 3.0 Real Acoustic Steel Drums + *VCSL* CC0-1.0 Outrigger Marimba, Hand Chimes, Bowed Vibraphone & Bowed Wine Glasses)
  - **Tape Clarinet & Choir** (*VSCO-2-CE* CC0-1.0 Concert Clarinet `susLong v1` + velvety parallel vowel-formant Choir)
  - **Electric Guitar** (*Karoryfer Emilyguitar* CC0-1.0 Clean Hollow-Body Electric Guitar routed through Stereo Modulated Chorus + volume swells)
  - **Sub & Pipe Organ** (*VSCO-2-CE* CC0-1.0 Quiet Pipe Organ Pedal & Manual + deep analog sub-harmonic bed)
- **Unified Living Stage & Zero-Duplication UI** — Generous **Session** timeline + 1-click **Soundworld** strip & rich **All Worlds & Presets** browser, a full-width **Vibrating Tone Curve** with fixed `Open / Mid / Deep` Y-axis guides and a fixed 6-step phrase playhead (zero recalibration jumps), and an interactive **6-Instrument Dock** with live glowing halos + inline sliders.
- **Zero-Crackle Audio-Thread DSP & 1s Silent Pause** — Sample-accurate `cancelAndHoldAtTime` voice release, legato common-tone drone reuse, 24ms staggered voice entry, off-main-thread `AudioWorkletNode` granular shimmer, dual-convolver reverb crossfade, brickwall `±0.94` soft-ceiling limiter, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All audio samples are strictly permissive (**CC0-1.0** Public Domain and **CC-BY 3.0**) and credited cleanly inside the app's **Sample Credits** section.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (composer phrasing, worlds, session drift, harmony, 80 sample zones, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
