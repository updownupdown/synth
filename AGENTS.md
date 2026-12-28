# synth — Agent & Project Guide

Read `docs/HANDOFF.md` and `README.md` first for the full architecture and v2 roadmap.

## Purpose & Sound Philosophy

**synth** is a phone-first, offline-capable Web Audio PWA exploring the soundworlds of **Stars of the Lid**, **Adam Wiltzie**, **A Winged Victory for the Sullen**, **Max Richter**, and **Joep Beving** — and the **spaces in between** via a continuous 2D Artist Space X–Y morph pad.

- Start with what synthesis reproduces best (glacial bowed formant drones, dark procedural vault reverbs, analog tape wow/flutter, echo, room air), then upgrade high-intimacy acoustic voices (felt upright piano, close chamber strings) via **hybrid CC0/CC-BY micro-samples** routed through our existing DSP bus.
- **No copyrighted audio:** Never download, rip, or bundle copyrighted commercial recordings. Only strictly permissive CC0 / public-domain / properly attributed CC-BY samples (e.g., *Versilian VCSL*, *Salamander Grand Piano*, *University of Iowa MIS*), credited cleanly in the UI.
- Research published production/gear/harmonic notes instead of scraping audio.

## Architecture & Conventions

- `src/audio/` — keep **framework-free** (no React imports) and unit-testable in Node via Vitest (`src/audio/audio.test.ts`):
  - `types.ts`, `presets.ts` (IDW 2D Artist Space interpolation), `harmony.ts` (8 modes + minimal-leap voice-leading), `reverb.ts` (procedural stereo damped IRs), `wav.ts` (PCM16 stereo encoder), `engine.ts` (Web Audio synth + tape/hall bus + auto-score + freeze + recorder).
- `src/components/` — focused UI components (`ArtistSpacePad.tsx`).
- `src/styles.css` — CSS custom properties, calm nocturnal Erased-Tapes / Dieter Rams palette, self-hosted variable fonts (**Newsreader** serif for artist/chord names, **Outfit** UI, **JetBrains Mono** telemetry).
- Served under `/synth/` on GitHub Pages (`base: '/synth/'` in `vite.config.ts`).

- `src/pwa/` + `scripts/pwa.mjs` — offline use, updates and the build number. See `docs/PWA.md`. `App.tsx` must keep telling `setPlaying()` whether anything sounds, or an update can cut off the music.

## Workflow & Quality Bar

- Commands: `npm test`, `npm run typecheck`, `npm run build` (CI runs `npm ci`, `npm test`, `npm run build` on every push to `main` and deploys `dist/` to GitHub Pages).
- Always run `npm test && npm run build` before pushing.
- Verify UI changes visually in a browser at both desktop (`1280×720`) and phone (`390×844`) viewports before finalizing: check reticle/landmark alignment, keyboard edge bounds, contrast, and right-rail scrolling.
- Keep `docs/HANDOFF.md` updated as major v2 milestones land (hybrid CC0 micro-sampling, true pitch-shifted granular shimmer / PaulStretch cloud, mechanical key-bed foley, Richter palindromic arc sequencer, local-only reference track spectral analyzer).
