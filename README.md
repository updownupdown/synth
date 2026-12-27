# synth — Nocturnal Drone & Chamber Instrument

A phone-first, offline-capable Web Audio PWA exploring the soundworlds of **Stars of the Lid**, **Adam Wiltzie**, **A Winged Victory for the Sullen**, **Max Richter**, **Joep Beving** — and the **spaces in between**.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Philosophy

v1 starts with the layers **pure Web Audio synthesis reproduces best**:
- **Bowed Drone & Formant Choir** — detuned analog-style stacks shaped through cello/viola/violin body-resonance formants with slow stochastic bow drift and sub-harmonic weight.
- **Procedural Vault Reverb & Analog Tape** — stereo convolution impulse responses generated procedurally (`Room`, `Hall`, `Cathedral`, `Infinite`) with time-varying high-frequency damping, dual-LFO tape wow & flutter, darkened stereo tape echo, gentle saturation, soft passive EQ, and room air.
- **Modal Felt Piano (v1)** — pure additive/modal upright voice with inharmonic string partials, 3-string unison micro-detuning, velocity felt damping, and muffled hammer thump.
- **2D Artist Space X–Y Pad** — smooth inverse-distance interpolation between all five artist landmarks.
- **Generative Neo-Classical Score** — smooth voice-leading (`add9`, `sus2`, `maj7`, ground-bass cycles, deliberate silence) plus manual chord pads and touch/laptop keyboard (`A W S E D F T G Y H U J K`).
- **Freeze Cloud & Stereo WAV Recording** — lock any chord into an infinite sustaining Wiltzie cloud, or record your session straight to a `.wav` file.

No copyrighted recordings are used or shipped. Production blueprints are derived from published interviews, gear notes, and harmonic analyses.

## Planned v2 (Hybrid CC0/CC-BY Sampling)
Drop-in optional micro-sample layers routed straight through our existing felt/tape/reverb bus:
- **Felt Upright Piano** soft velocity layer (e.g., *Versilian VCSL* / *Salamander Grand Piano*, ~3–6 MB OGG)
- **Sustained Chamber Cello & Viola** crossfaded zones (*VCSL* / *University of Iowa MIS*, ~4 MB)

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (interpolation, voice-leading, reverb specs, WAV encoder)
npm run build   # type-check and production build to dist/
```

Every push to `main` runs tests, builds, and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
