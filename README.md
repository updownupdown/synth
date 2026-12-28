# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions & faithful whole-song multi-section sound studies: close-miked felt upright piano, soaring chamber violins/viola/cello & French horn, Full-Stop Renaissance organ + vibrating Free-Reed metal harmonium, eerie hollow Riven cavern synth & dry Rosewood Xylophone, crisp Solaris rubber-mallet steelpan + warm-distorted midrange Vibraphone bar, tape-delayed clarinet, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

> **Engineering & Sonic Notes (start here for future work):**
> - **[`docs/SONIC_NOTES.md`](docs/SONIC_NOTES.md)** — Detailed record of our sonic goals, everything tried (v1–v11), honest failure autopsies per reference track, and Round 1 + Round 2 ear-audited refinements.
> - **[`docs/HANDOFF.md`](docs/HANDOFF.md)** — Architecture overview, current version status, and next milestones.

## Highlights (v11)

- **10 Transparent Live Instrument Sliders & Clean Outfit UI** — Zero serif fonts anywhere (**Outfit** across the entire UI), **10 live instrument sliders** (`Strings`, `Piano`, `Steelpan`, `Wood Xylo`, `Metal Bar`, `Choir`, `Clarinet`, `Guitar`, `Harmonium`, `Deep Perc`) exposing every background voice, persistent left Library Rail (`32 Studies` & `8 Worlds`), and a **2× taller full-width 3D Harmonic Graph** on large/27" screens right above the hero Play/Pause bar.
- **Crisp `0.5s` Audio Transitions & 32 Whole-Song Multi-Section Reference Studies** — Immediate yet click-free `500ms` transitions when switching studies or phases, plus ear-verified v11 overhauls: warm natural **First Sleep** steelpan + short muted metallic bar + unbroken 124 BPM `2:10` groove, **Death Shall Have No Dominion** dual-player desynchronized bowed string tremolo, pure zero-piano **All Farewells Are Sudden**, 100% diatonic **Midwayer** with breathing 8-note ostinato, dry-forward **Moiety Caves** (velvet 3-formant Synth Choir + Rosewood Xylophone + booming stone cavern drums), and 3 distinct **Dead Texan** piano/string textures (block chords, oceanic swells, and 3/4 waltz).
- **114-File 100% Public Domain / CC0-1.0 320kbps Stereo Sample Pack** — Hard-Mallet Vibraphone, Dry Rosewood Xylophone, `jlearman.SteelDrum`, Full-Stop Renaissance Organ, Free-Reed Harmonium, High Chamber Violins, Cello, Viola, French Horn, Felt Upright Piano + Foley, Clarinet, Clean Electric Guitar, Marimba, Glockenspiel, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
- **Zero-Crackle DSP** — Dry-forward `percBus`, sample-accurate `cancelAndHoldAtTime`, per-bar timer flush, legato common-tone drone reuse, off-main-thread `AudioWorkletNode` granular shimmer, live `manualOverrides` lock, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All 114 audio samples are strictly permissive **CC0-1.0 / Public Domain** and credited inside the app's **Credits** modal.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (32 multi-section studies, 114 sample zones, human rubato, chord visual specs, anti-crackle DSP)
npm run build   # type-check, production build to dist/, then the offline worker and build number (docs/PWA.md)
```
