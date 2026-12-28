# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions & faithful whole-song multi-section sound studies: close-miked felt upright piano, soaring chamber violins/viola/cello & French horn, Full-Stop Renaissance organ + vibrating Free-Reed metal harmonium, crisp Solaris rubber-mallet steelpan + warm overdriven metallic glockenspiel, tape-delayed clarinet, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

## Highlights (v9)

- **32 Whole-Song Multi-Section Reference Studies + 8 Album Worlds (24 Movements)** — Every Song Study now progresses across 4–5 distinct evolving sections (`Intro → Build → Climax → Resolve`) with clickable section jump pills and live instrument/acoustics shifts — including exact 5-section *First Sleep* (`0:00 Dry 124 BPM Steelpan` → `0:30 Distorted Metal Bell` → `1:30 Mid Strings` → `2:02 Soaring Violins` → `2:10 Bell Cadence`), 4-section *Atomos I* (re-amped free-reed harmonium oomph & whine), plus 30 other tracks across Stars of the Lid, Cliff Martinez, A Winged Victory for the Sullen, Joep Beving, Goldmund, Hammock, Max Richter, Greg Haines, Adam Wiltzie, Robyn Miller (Riven), and The Dead Texan.
- **103-File 100% Public Domain / CC0-1.0 320kbps Stereo Sample Pack** — Newly expanded with **Metallic Glockenspiel (`VCSL`)**, **High Chamber Violins (`VSCO-2-CE`)**, **Full-Stop Renaissance Organ (`VCSL`)**, and **Real Free-Reed Metal Harmonium Whine (`VCSL Hohner-Special20`)**, alongside studio mid-side rubber-mallet Tenor Steel Drum (`jlearman.SteelDrum`), Knight Felt Upright Piano + Foley, Chamber Cello & Viola, Orchestral French Horn, Quiet Pipe Organ, Concert Clarinet, Clean Studio Electric Guitar, Marimba, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
- **Glitch-Free 2.5D/3D Harmonic Graph & Fading Collapsible Chord Theory** — Continuous left-anchored 8-step lookahead timeline (zero right-edge kinks or frame jumps), subtle perspective depth floor & smooth bottom fade, meaningful chord-quality color & shape encoding (`m` ◆, `maj7` ●, `add9` ◎, `sus` ▲, `ø7` ■, `5` ━), real Bass/Inner/Top voiced-note lines, and a collapsible plain-English Chord Theory explainer with smooth 0.5s fade-out → 0.5s fade-in transitions.
- **Zero-Crackle DSP** — Sample-accurate `cancelAndHoldAtTime`, legato common-tone drone reuse, off-main-thread `AudioWorkletNode` granular shimmer, live `manualOverrides` lock, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All 103 audio samples are strictly permissive **CC0-1.0 / Public Domain** and credited inside the app's **Credits** modal.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (32 multi-section studies, 103 sample zones, human rubato, chord visual specs, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
