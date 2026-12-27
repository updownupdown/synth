# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions, close-miked felt upright piano, sustained chamber strings, Solaris steelpan, tape-delayed clarinet, muted acoustic plucks, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v3)

- **Session → Album Worlds → Wet+Dry Recipes** — Continuous multi-hour listening sessions (`Stay` / `Nearby` / `Journey` drift scopes, `1× / 4× / 12×` speed) that linger inside one cohesive Album World (*Cathedral Strings*, *Orbital Steelpan*, *Midnight Felt*, *Tape Clarinet*, *Sunlit Memory*, *Shadowed Vault*), smoothly evolving through its internal Recipes over minutes before organically shifting to a neighboring World.
- **6 Color-Coded Dry Voices (41 Studio CC0-1.0 Samples, `2.16 MB`, `128kbps`)** — DC-cleaned, 30Hz subsonic high-passed, DFT pitch-verified:
  - **Bowed Strings** (*VSCO-2-CE* Cello & Viola Sections, click-free staggered crossfade)
  - **Felt Piano** (*Versilian VCSL* Knight Upright Piano `Player_vl1` + real pedal/release & procedural key-bed foley)
  - **Solaris Steelpan** (Physically-modeled hammered steelpan droplets + *VCSL* Bowed Vibraphone sustain)
  - **Tape Clarinet** (*VSCO-2-CE* Concert Clarinet `susLong v1`)
  - **Muted Pluck** (*VSCO-2-CE* Concert Harp warm-filtered through tape)
  - **Sub Tape** (Deep analog sub-harmonic weight)
- **Emotional Elevation Curve & Voice-Leading Strands** — Pick an Emotional Tone (`Auto`, `Deep Melancholy`, `Bittersweet Glow`, `Weightless Orbital`, `Shadowed Mystery`, `Warm Blanket`) and follow upcoming harmony via plain-English feelings (`Grounded Home`, `Warm Opening`, `Tender Ache`, `New Horizon`) with chord symbols (`Dm(add9)`, `B♭maj9`) as quiet sub-labels.
- **Zero-Crackle Audio-Thread DSP** — Off-main-thread `AudioWorkletNode` granular `+12st`/`+7st` shimmer & stereo capture, pop-free dual-convolver reverb crossfade, fixed tape WaveShaper with smooth drive gains, FFT **PaulStretch Cloud Freeze**, brickwall `±0.94` soft-ceiling limiter, and live stereo `.wav` recording.

Zero copyrighted recordings are bundled. All audio samples are strictly **CC0-1.0 (Public Domain)** and credited in the app's **Notes** tab.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (worlds, session drift, harmony, sample zones, FFT PaulStretch, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
