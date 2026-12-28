# synth — Evolving Ambient & Chamber Soundworlds

A phone-first, offline-capable Web Audio PWA for continuous evolving ambient sessions & faithful whole-song multi-section sound studies: close-miked felt upright piano, soaring chamber violins/viola/cello & French horn, Full-Stop Renaissance organ + vibrating Free-Reed metal harmonium, eerie hollow Riven cavern synth & dry Rosewood Xylophone, crisp Solaris rubber-mallet steelpan + warm-distorted midrange Vibraphone bar, tape-delayed clarinet, and zero-crackle analog space.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**

> **Engineering & Sonic Notes (start here for future work):**
> - **[`docs/SONIC_NOTES.md`](docs/SONIC_NOTES.md)** — Detailed record of our sonic goals, everything tried (v1–v10), honest failure autopsies per reference track, and technical hypotheses for closing the 1-to-1 gap.
> - **[`docs/HANDOFF.md`](docs/HANDOFF.md)** — Architecture overview, current version status, and next milestones.

## Highlights (v10)

- **Concept 2 "Split Library Rail" Layout (Desktop & Mobile)** — Persistent left inline Library sidebar (`32 Studies` & `8 Worlds` with instant filter, zero Library/Save modals), calm upper workspace (**Session**, **Instruments**, inline **Acoustics**), **full-width next-gen 3D Harmonic Graph** pinned directly above a redesigned hero **Play/Pause** bottom bar (`Save` inline popover & polished `Credits` modal on left · wide/tall `Play/Pause` center · `Mute + Volume` right). On phones, clean single-panel tabs (`Library | Session | Instruments | Acoustics`) keep the compact full-width Harmonic Graph always pinned at the bottom.
- **32 Whole-Song Multi-Section Reference Studies with Seamless Crossfades** — Every study unfolds across 4–5 evolving sections with smooth **3.6s cosine parameter glides** (zero jarring transitions!) and clickable section pills right along the top edge of the graph — including ear-calibrated **First Sleep** (crisp 124 BPM steelpan + warm midrange distorted Vibraphone bar + 2:02 soaring violins), **Atomos I** (re-amped free-reed harmonium whine), **Moiety Caves** (hollow glassy cavern synth pad + dry Rosewood Xylophone bursts + stone drums), and **Midwayer** (flowing close felt piano from broken 10ths to lyrical melody to continuous 16th-note ostinato).
- **114-File 100% Public Domain / CC0-1.0 320kbps Stereo Sample Pack** — Expanded with **Hard-Mallet Vibraphone (`VCSL`)** and **Dry Rosewood Xylophone (`VCSL`)**, alongside `jlearman.SteelDrum`, Full-Stop Renaissance Organ, Free-Reed Harmonium, High Chamber Violins, Cello, Viola, French Horn, Felt Upright Piano + Foley, Clarinet, Clean Electric Guitar, Marimba, Glockenspiel, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes, and Concert Harp.
- **Zero-Crackle DSP** — Sample-accurate `cancelAndHoldAtTime`, legato common-tone drone reuse, off-main-thread `AudioWorkletNode` granular shimmer, live `manualOverrides` lock, and exact **1.0s fade-out to complete silence**.

Zero copyrighted recordings are bundled. All 114 audio samples are strictly permissive **CC0-1.0 / Public Domain** and credited inside the app's **Credits** modal.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (32 multi-section studies, 114 sample zones, human rubato, chord visual specs, anti-crackle DSP)
npm run build   # type-check and production build to dist/
```
