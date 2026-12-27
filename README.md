# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions & faithful track-inspired sound studies: close-miked felt upright piano, sustained chamber strings & French horn, dark rubber-mallet Solaris steelpan, clean chorus/slide electric guitar, tape-delayed clarinet, pipe organ pedal, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v7)

- **8 Faithful Reference Song Studies + 8 Album Worlds (32 Presets)** — Open the **Library** modal to switch between **8 handcrafted Song Studies** (fixed arrangements matching the tone, tempo, and groove of *First Sleep*, *Bless This Morning Year*, *Impermanence*, *Pei*, *Don't Bother They're Here*, *Catherine's Theme*, *Atomos I*, and *Taco DE Macque* — zero random generation) and **8 evolving Album Worlds (24 Movements)**.
- **Calm Left-Anchored Scrolling Theory Curve & Plain-English Music Theory Decoder** — The current chord sits anchored clearly on the left **NOW** rail while upcoming chords glide smoothly leftward along a steady curve framed by slow-breathing harmonic swell ribbons. Every node shows real music theory (`Fadd9`, `Cm9`, `E♭maj7`, `Aø7`) paired with an interactive plain-English breakdown explaining what `m`, `add9`, `maj7`, `sus`, and `ø7` mean and why they sound the way they do.
- **80-File 320kbps Stereo Studio Sample Pack (`8.39 MB`, CC0-1.0 & CC-BY 3.0)** — DFT pitch-verified and peak-balanced across Chamber Cello & Viola, French Horn, Quiet Pipe Organ, Knight Upright Piano + Foley, Dark Damped Solaris Steelpan + Outrigger Marimba, Hand Chimes, Bowed Vibraphone & Wine Glasses, Concert Clarinet, and Clean Studio Electric Guitar routed through a Stereo Modulated Chorus.
- **Instant, Zero-Crackle Controls & 1s Silent Pause** — Manual slider & room-acoustics edits respond in 50ms and stay locked against Auto Drift; sample-accurate `cancelAndHoldAtTime` release, legato common-tone drone reuse, off-main-thread `AudioWorkletNode` granular shimmer, dual-convolver reverb crossfade, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All audio samples are strictly permissive (**CC0-1.0** Public Domain and **CC-BY 3.0**) and credited cleanly inside the app's **Sample Credits** section.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (Song Studies, Theory Decoder, composer, worlds, 80 sample zones, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
