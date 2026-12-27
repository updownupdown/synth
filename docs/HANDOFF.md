# synth — Handoff & Next Iterations

This repo contains **v2** of **synth — Ambient & Chamber Soundworld Instrument**, a phone-first, offline-capable Web Audio PWA exploring generalized ambient, felt-piano, bowed-string, and analog-tape soundworlds.

Live URL: https://updownupdown.github.io/synth/

## What's Built (v2)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 15 passing tests):
  - `types.ts` — full parameter schema (`SynthParams`, `EngineSource`, `PlannedChordStep`), 8 generalized soundworld archetypes, reverb spaces, saved patches
  - `presets.ts` — 8 generalized Soundworld Archetypes (`Glacial Vault`, `Glass Horizon`, `Chamber Elegy`, `Obsidian Mist`, `Cathedral Chamber`, `Warm Tape Keys`, `Subterranean Tape`, `Intimate Felt`) with inverse-distance weighting (IDW) 2D X–Y interpolation, modeling 12 researched inspirations (*Stars of the Lid*, *Adam Wiltzie*, *A Winged Victory for the Sullen*, *Max Richter*, *Joep Beving*, *Dustin O'Halloran*, *Cliff Martinez — Solaris*, *The Dead Texan*, *Goldmund*, *Helios*, *Robyn Miller — Riven*, *Hammock — Columbus*)
  - `samples.ts` — **Hybrid CC0-1.0 Micro-Sample Pack** (`public/samples/`, ~955 KB total universal MP3):
    - 9 close player-perspective pianissimo **Knight Upright Piano** zones (`Player_vl1`, Versilian VCSL / Simon Dalzell, CC0-1.0)
    - 6 **Chamber Cello Section** + 5 **Chamber Viola Section** seamlessly crossfade-looped sustained zones (`susvib v1`, Versilian Studios VSCO-2-CE, CC0-1.0) morphed smoothly by register and Body/Formant fader
    - 6 real **Knight Upright Pedal On/Off & Damper Release** foley recordings (CC0-1.0)
    - Fault-tolerant lazy loader with instant synthesis fallback + live `Hybrid Samples` / `Pure Synth` A/B switch
  - `shimmer.ts` — **True Granular Pitch-Shifted Shimmer & FFT PaulStretch Cloud Freeze**:
    - Continuous `StereoRingBuffer` capture tap post-EQ
    - Real-time overlapping Hann-windowed `+12st` / `+7st` granular shimmer fed into the convolution vault + subtle feedback cascade
    - Pure TypeScript radix-2 FFT phase-randomized stereo **PaulStretch Cloud Freeze** turning any played piano note or string chord into an endless wide cathedral cloud
  - `foley.ts` — **Mechanical Key-Bed & Pedal Foley** blending procedural felt key-bed thud / damper brush / wooden pedal creak with real CC0 Knight Upright pedal/release recordings
  - `harmony.ts` — 8 neo-classical modes with real chord symbols & music-theory functions, smooth minimal-leap voice-leading, circle-of-fifths / modal key evolution (`RELATED_KEYS`), optional key locking and chord-degree restrictions, and a lookahead `buildProgressionQueue` planner
  - `reverb.ts` — procedural stereo convolution IR generator (`room`, `hall`, `cathedral`, `infinite`) with early reflections, velvet diffusion, and time-varying high-frequency damping
  - `engine.ts` — full v2 hybrid Web Audio synth + tape saturation/wow/flutter/echo/reverb bus + evolving lookahead score + PaulStretch freeze + stereo WAV recording
  - `wav.ts` — pure TypeScript 16-bit stereo PCM WAV encoder
- `src/components/`:
  - `ArtistSpacePad.tsx` — interactive 2D X–Y Soundworld Pad with 8 generalized archetypes, live breathing waveform ribbon, harmonic rings, weighted filaments, and chord Roman/symbol readout
  - `ProgressionStrip.tsx` — interactive **Harmonic Arc** lookahead progression timeline showing current chord with live progress bar, upcoming 5 planned chords (Roman numeral, chord symbol, music-theory role, key-modulation bridges), click-to-jump, `Auto Keys / Key Locked` toggle, and `New Arc` refresh
- `src/App.tsx` — streamlined studio shell: Voice Source A/B toggle, **8 core sound sliders** (`Strings & Drone`, `Felt Piano`, `Brightness`, `Space Mix`, `Granular Shimmer`, `Tape Drift`, `Progression Pace`, `Master Output`) + collapsible **Fine Tuning** drawer, Harmony & Evolution controls (Auto Evolve / Lock Key + optional Restrict Chords), Notes blueprints with CC0 credits, local patch saving
- `.github/workflows/deploy.yml` — runs `npm ci`, `npm test`, `npm run build`, deploys `dist` to GitHub Pages

## Recommended Next Iterations (v3)

1. **Client-Side Local Reference Track Spectral Analyzer (never uploaded or bundled):**
   - Optional drag-and-drop analyzer where the user can drop their own local audio file in-browser to estimate RT60 decay, spectral tilt, stereo width, and sub/mid balance to auto-suggest slider positions — zero copyrighted audio ever uploaded or stored.
2. **Custom Editable Progression Builder & MIDI Export:**
   - Allow editing individual steps in the Harmonic Arc timeline (change chord degree, lock a custom 4/8-bar loop, adjust palindromic phrase dynamics) and export the session or planned arc as a `.mid` file.
3. **Additional CC0 / CC-BY Voice Layers & Crystalline Glass/Mallet Overtones:**
   - Optional sparse CC0 celesta/glass harmonics layer (for deeper *Solaris* / *Riven* shimmer colors) and felt-muted bass pluck layer.
4. **Offline PWA Service Worker Cache:**
   - Pre-cache the ~955 KB `public/samples/` micro-sample pack via a lightweight Workbox/Vite service worker so the hybrid engine works 100% offline on flights.

## QA & Architecture Notes (v2)

- **Mobile `390×844` visual polish:** Tightened topbar layout so brand + transport fit with zero overlap, shifted pad readouts cleanly below the top axis label, switched chord pad subtitles to crisp chord symbols (`Dm(add9)`, `B♭maj9`) with zero truncation, moved toasts beneath the topbar so they never cover the keyboard, added `Escape` close and explicit `×` close button to the mobile drawer.
- **Seamless string looping:** All 11 VSCO-2-CE cello/viola MP3s have an equal-power interior crossfade loop baked at `[0.70s .. 3.15s]` with a `0.35s` post-loop tail so MP3 encoder frame padding never touches loop boundaries.
- **No copyrighted audio:** Zero commercial recordings bundled; all micro-samples are strictly **CC0-1.0** from *Versilian VCSL* and *VSCO-2-CE*, credited in the UI Notes tab.
