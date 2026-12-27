# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions & faithful track-inspired sound studies: close-miked felt upright piano, sustained chamber strings & French horn, Renaissance 8' bellows harmonium & church pipe organ, mellow studio rubber-mallet Solaris steelpan, clean chorus/slide electric guitar, tape-delayed clarinet, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v8)

- **All 20 Measured Reference Song Studies + 8 Album Worlds (24 Movements)** — Open the **Library** modal to explore **20 Song Studies** measured for tonic key, spectral weight, tempo, and human micro-rubato (covering Stars of the Lid, Cliff Martinez, Helios, Hammock, Joep Beving, Goldmund, A Winged Victory for the Sullen, Max Richter, Greg Haines, Adam Wiltzie, Robyn Miller, and The Dead Texan) or let the **8 Album Worlds** evolve organically across multi-hour Sessions.
- **Glitch-Free 2.5D/3D Harmonic Graph & Fading Collapsible Chord Theory** — Continuous left-anchored 8-step lookahead timeline (zero right-edge kinks or frame jumps), subtle perspective depth floor & smooth bottom fade, meaningful chord-quality color & shape encoding (`m` ◆, `maj7` ●, `add9` ◎, `sus` ▲, `ø7` ■, `5` ━), real Bass/Inner/Top voiced-note lines, and a collapsible plain-English Chord Theory explainer with smooth 0.5s fade-out → 0.5s fade-in transitions.
- **87-File 100% Public Domain / CC0-1.0 320kbps Stereo Sample Pack** — Newly upgraded with studio mid-side rubber-mallet Tenor Steel Drum (`jlearman.SteelDrum`, Public Domain / Unlicense) and Renaissance 8' Bellows Organ / Harmonium & Open Church Pedal (`VCSL`, CC0-1.0), alongside Knight Felt Upright Piano + Foley, Chamber Cello & Viola, Orchestral French Horn, Quiet Pipe Organ, Concert Clarinet, Clean Studio Electric Guitar (`Emilyguitar`), Outrigger Marimba, Hand Chimes, Bowed Vibraphone, Bowed Wine Glasses, and Concert Harp.
- **Focused Spatial Layout & Zero-Crackle DSP** — No top title/logo clutter; Graph + Chord Info & unified **Acoustics** (`Room / Hall / Cathedral / Cloud / Custom` + sliders) at top, **Session Controls** and **Instruments** cleanly layered above a pinned **Bottom Transport Bar** (`Play/Pause`, `Mute + Volume`, `Save Mix`, `Credits`). Sample-accurate `cancelAndHoldAtTime`, legato common-tone drone reuse, off-main-thread `AudioWorkletNode` granular shimmer, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All 87 audio samples are strictly permissive **CC0-1.0 / Public Domain** and credited inside the app's **Credits** modal.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (20 Song Studies, human rubato, chord visual specs, 87 sample zones, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
