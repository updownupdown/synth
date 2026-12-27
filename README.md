# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions, close-miked felt upright piano, sustained chamber strings, Solaris steelpan, tape-delayed clarinet, muted acoustic plucks, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v4)

- **Session → Album Worlds → Evolving Movements** — Continuous multi-hour listening sessions (`Stay` / `Nearby` / `Journey` drift scopes, `1× / 4× / 12×` speed) that linger inside one cohesive Album World (*Cathedral Strings*, *Orbital Steelpan*, *Midnight Felt*, *Tape Clarinet*, *Sunlit Memory*, *Shadowed Vault*), smoothly morphing through its internal movements over minutes before organically shifting to a neighboring World.
- **6 Color-Coded Instrument Voices (50 Studio CC0-1.0 Samples, `320kbps` CBR Stereo, `6.63 MB`)** — Fuller natural decays, DC-cleaned, 30Hz subsonic high-passed, DFT pitch-verified:
  - **Strings & Horn** (*VSCO-2-CE* Chamber Cello, Viola Sections & Orchestral French Horn, click-free staggered crossfade)
  - **Felt Piano** (*Versilian VCSL* Knight Upright Piano `Player_vl1` + real pedal/release & procedural key-bed foley)
  - **Solaris Steelpan** (Foreground physically-modeled rubber-mallet steelpan ostinato + *VCSL* Bowed Vibraphone & Bowed Wine Glasses)
  - **Tape Clarinet** (*VSCO-2-CE* Concert Clarinet `susLong v1` choir & solo breath phrases)
  - **Muted Pluck** (*VSCO-2-CE* Concert Harp warm-filtered through tape)
  - **Sub Tape** (Deep analog sub-harmonic weight)
- **Emotional Elevation Curve & Voice-Leading Strands** — Pick an Emotional Tone (`Auto`, `Deep Melancholy`, `Bittersweet Glow`, `Weightless Orbital`, `Shadowed Mystery`, `Warm Blanket`) and follow upcoming harmony via plain-English feelings (`Quiet Home`, `Warm Opening`, `Gentle Ache`, `Amber Glow`) with chord symbols (`Dm(add9)`, `B♭maj9`) as quiet sub-labels.
- **Zero-Crackle Audio-Thread DSP & 1s Silent Pause** — Off-main-thread `AudioWorkletNode` granular `+12st`/`+7st` shimmer, pop-free dual-convolver reverb crossfade, fixed tape WaveShaper with smooth drive gains, FFT **PaulStretch Cloud Freeze**, brickwall `±0.94` soft-ceiling limiter, exact **1.0s fade-out to complete silence** (zero residual noise), and live stereo `.wav` recording.

Zero copyrighted recordings are bundled. All audio samples are strictly **CC0-1.0 (Public Domain)** and credited in the app's **Notes** tab.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (worlds, session drift, harmony, sample zones, FFT PaulStretch, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
