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
    - Pure TypeScript radix-2 FFT phase-randomized stereo **PaulStretch Cloud Freeze** turning any played piano, steelpan, or string chord into an endless wide cathedral cloud
  - `worklet.ts` — **Zero-Crackle Audio-Thread DSP (`AudioWorkletNode`) & Brickwall Safety Limiter**:
    - Moves live stereo ring-buffer capture and 4-grain overlapping `+12st` / `+7st` Hann-windowed granular shimmer completely off the main thread (eliminating `ScriptProcessorNode` buffer-underrun crackling)
    - Fixed tape saturation curve + click-free pre/post drive gains, dual-convolver equal-power reverb crossfader, staggered cosine-crossfaded string sustain loops (100% immune to MP3 encoder-delay loop clicks), sample-accurate linear-to-zero shutdowns, and a transparent `±0.94` brickwall soft-ceiling limiter
  - `mallet.ts` — **Physically-Modeled Solaris Steelpan / Metallic Mallet Voice** (`malletMix`), with beat-detuned octave pair, compound fifth, hammered skirt overtones, and soft rubber-mallet transient (featured in *Glass Horizon* and *Obsidian Mist*)
  - `foley.ts` — **Mechanical Key-Bed & Pedal Foley** blending procedural felt key-bed thud / damper brush / wooden pedal creak with real CC0 Knight Upright pedal/release recordings
  - `harmony.ts` — 8 neo-classical modes with real chord symbols & music-theory functions, smooth minimal-leap voice-leading, circle-of-fifths / modal key evolution (`RELATED_KEYS`), optional key locking and chord-degree restrictions, and a lookahead `buildProgressionQueue` planner
  - `reverb.ts` — procedural stereo convolution IR generator (`room`, `hall`, `cathedral`, `infinite`) with early reflections, velvet diffusion, and time-varying high-frequency damping
  - `engine.ts` — full v2.1 glitch-free hybrid Web Audio synth + tape saturation/wow/flutter/echo/dual-convolver reverb bus + evolving lookahead score + PaulStretch freeze + stereo WAV recording
  - `wav.ts` — pure TypeScript 16-bit stereo PCM WAV encoder
- `src/components/`:
  - `ArtistSpacePad.tsx` — interactive 2D X–Y Soundworld Pad with 8 generalized archetypes, live breathing waveform ribbon, harmonic rings, weighted filaments, and chord Roman/symbol readout
  - `ProgressionStrip.tsx` — interactive **Harmonic Arc** lookahead progression timeline (DOM-ref animated progress bar with zero 60fps React re-renders) showing current chord, upcoming 5 planned chords, click-to-jump, `Auto Keys / Key Locked` toggle, and `New Arc` refresh
- `src/App.tsx` — streamlined studio shell: Voice Source A/B toggle, **8 core sound sliders** + collapsible **Fine Tuning** drawer (including `Steelpan / Metal Drum`), Harmony & Evolution controls, Notes blueprints with CC0 credits, local patch saving
- `.github/workflows/deploy.yml` — runs `npm ci`, `npm test`, `npm run build`, deploys `dist` to GitHub Pages

## Recommended Next Iterations (v3 — Informed by User's 5 Spotify Playlists)

1. **Next-Gen Soundworld & Jargon-Free Harmonic UI (User Pick from 5 Mockups):**
   - Replace/augment the 2D X–Y pad with multi-dimensional soundworld control (e.g., 6-Voice Acoustic Stage or Blendable World Recipes) + Emotional Tone selector (`Deep Melancholy`, `Bittersweet Glow`, `Weightless Orbital`, `Shadowed Mystery`, `Warm Blanket`) + jargon-free Harmonic Arc visualizer.
2. **Additional CC0 Playlist Voices:**
   - **Clarinet / Breathy Reed Organ Haze** (*Bing & Ruth*, *Max Richter — Harmonium*, *Tim Hecker*) using CC0 *VCSL* Clarinet / Reed + bowed vibraphone / wine glasses (`Friction Idiophones/Wine Glasses`).
   - **Muted Ambient Acoustic Guitar Pluck** (*Helios*, *Western Skies Motel*, *Balmorhea*).
   - **Minimalist Arpeggio Engine** (*Philip Glass*, *Hania Rani*, *Joep Beving — Hanging D*).
3. **Client-Side Local Reference Track Spectral Analyzer (never uploaded or bundled):**
   - Optional drag-and-drop analyzer for measuring RT60 decay, spectral tilt, stereo width, and sub/mid balance locally in-browser.
4. **Offline PWA Service Worker Cache:**
   - Pre-cache the `public/samples/` micro-sample pack via a lightweight Workbox/Vite service worker.

## QA & Architecture Notes (v2)

- **Mobile `390×844` visual polish:** Tightened topbar layout so brand + transport fit with zero overlap, shifted pad readouts cleanly below the top axis label, switched chord pad subtitles to crisp chord symbols (`Dm(add9)`, `B♭maj9`) with zero truncation, moved toasts beneath the topbar so they never cover the keyboard, added `Escape` close and explicit `×` close button to the mobile drawer.
- **Seamless string looping:** All 11 VSCO-2-CE cello/viola MP3s have an equal-power interior crossfade loop baked at `[0.70s .. 3.15s]` with a `0.35s` post-loop tail so MP3 encoder frame padding never touches loop boundaries.
- **No copyrighted audio:** Zero commercial recordings bundled; all micro-samples are strictly **CC0-1.0** from *Versilian VCSL* and *VSCO-2-CE*, credited in the UI Notes tab.
