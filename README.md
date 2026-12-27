# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions, close-miked felt upright piano, sustained chamber strings, Solaris steelpan, tape-delayed clarinet, muted acoustic plucks, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v5)

- **Session → Living Storytelling Stage → Playable Chords** — A compact **Session** strip shows the upcoming linear album sequence (`Stay` / `Nearby` / `Drift`, `1× / 4× / 12×`) with an explicit **Switch World** picker, letting the full-bleed **Living Playback Stage** take center stage with a breathing audio aura, animated Emotional Elevation Curve + live gliding playhead, smooth movement drift, and **6 live-pulsing Instrument icons**.
- **6 Color-Coded Instrument Voices (66 Studio CC0-1.0 Samples, `320kbps` CBR Stereo, `7.75 MB`)** — Fuller natural decays, peak-balanced, 28–30Hz high-passed, DFT pitch-verified:
  - **Strings & Horn** (*VSCO-2-CE* Chamber Cello, Viola Sections & Orchestral French Horn, click-free staggered crossfade)
  - **Felt Piano** (*Versilian VCSL* Knight Upright Piano `Player_vl1` + rippling *Impermanence* arpeggios + mechanical key-bed/pedal foley)
  - **Solaris Steelpan** (Warm rubber-mallet steelpan + *VCSL* Outrigger Marimba liquid groove + Hand Chimes, Bowed Vibraphone & Bowed Wine Glasses)
  - **Tape Clarinet & Choir** (*VSCO-2-CE* Concert Clarinet `susLong v1` + velvety parallel vowel-formant Choir pad)
  - **Muted Pluck** (*VSCO-2-CE* Concert Harp warm-filtered through flowing tape echo)
  - **Sub & Pipe Organ** (*VSCO-2-CE* Quiet Pipe Organ Pedal & Manual + deep analog sub-harmonic foundation)
- **Zero-Crackle Audio-Thread DSP & 1s Silent Pause** — Off-main-thread `AudioWorkletNode` granular `+12st`/`+7st` shimmer, pop-free dual-convolver reverb crossfade, fixed tape WaveShaper with smooth drive gains, FFT **PaulStretch Cloud Freeze**, brickwall `±0.94` soft-ceiling limiter, exact **1.0s fade-out to complete silence** (zero residual noise), and live stereo `.wav` recording.

Zero copyrighted recordings are bundled. All audio samples are strictly **CC0-1.0 (Public Domain)** and credited in the app's **Notes** tab.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (worlds, session drift, harmony, sample zones, FFT PaulStretch, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
