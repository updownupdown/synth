# synth — Handoff & Next Iterations

This repo contains the v1 PWA of **synth — Nocturnal Drone & Chamber Instrument**, starting with the sound layers pure Web Audio synthesis reproduces with the highest confidence.

Live URL (once pushed & deployed): https://updownupdown.github.io/synth/

## What's Built (v1)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts`):
  - `types.ts` — full parameter schema (`SynthParams`), artist presets, reverb spaces, saved patches, hybrid adapter roadmap
  - `presets.ts` — 5 researched soundworld landmarks (*Stars of the Lid*, *Adam Wiltzie*, *A Winged Victory for the Sullen*, *Max Richter*, *Joep Beving*) + inverse-distance weighting (IDW) 2D Artist Space interpolation
  - `harmony.ts` — 8 neo-classical modes (`B♭ Minor`, `A Minor`, `F Minor`, `D Dorian`, `E♭ Lydian`, `C Minor`, `G Minor`, `F♯ Minor`), smooth minimal-leap voice-leading, artist-tuned progression grammars, chord pads, keyboard layout
  - `reverb.ts` — procedural stereo convolution IR generator (`room`, `hall`, `cathedral`, `infinite`) with early reflections, velvet diffusion, and time-varying high-frequency damping
  - `engine.ts` — full multi-voice Web Audio synth:
    - Bowed drone & formant choir (detuned analog stacks + 3-band cello/viola/violin body formants + stochastic bow drift + shimmer octave halo + sub bass)
    - Modal felt upright piano (inharmonic string partials + 3-string unison micro-detuning + velocity felt low-pass + muffled hammer noise burst)
    - Analog tape bus (soft tanh saturation, dual-LFO wow & flutter, darkened stereo ping-pong tape echo, soft passive shelf EQ, room air/tape hiss)
    - Generative auto-score, Freeze Cloud (infinite Wiltzie sustain), live stereo WAV recording
  - `wav.ts` — pure TypeScript 16-bit stereo PCM WAV encoder
- `src/components/ArtistSpacePad.tsx` — interactive 2D X–Y morph pad with live breathing waveform ribbon, harmonic rings, weighted filaments, and landmark jump pins
- `src/App.tsx` — full studio shell (Listen/Auto-Score, Freeze, Record WAV, Silence, 8 chord pads, 1.5-octave touch/laptop keyboard, Sound faders, Notes blueprints, local patch saving)
- `.github/workflows/deploy.yml` — runs `npm ci`, `npm test`, `npm run build`, deploys `dist` to GitHub Pages

## Recommended Next Iterations (v2)

1. **Hybrid CC0/CC-BY Micro-Sampling (biggest leap in acoustic realism!):**
   - Integrate a small soft-velocity **felt piano** sample set (e.g., *Versilian VCSL* upright / *Salamander Grand Piano*, ~3–6 MB OGG) + sparse sustained **cello/viola** zones (~4 MB) fed straight into our existing felt filter, tape wow/flutter, echo, and cathedral reverb bus!
   - Add a clean `Engine Source` switch (`Pure Synth` / `Hybrid Samples`) so the user can A/B both directly.
2. **True Pitch-Shifted Shimmer Reverb & PaulStretch Granular Cloud:**
   - Replace static octave oscillator shimmer with a real granular feedback pitch-shifter / PaulStretch-style grain cloud freezing any played audio or piano note into an endless shimmering Wiltzie wash.
3. **Key-Bed / Mechanical Foley Layer for Joep Beving:**
   - Procedural soft pedal creaks, damper release thuds, and subtle stereo room breath on key-off.
4. **Richter Palindromic Arc Sequencer:**
   - Explicit phrase structure (`Sparse → Lower Strings → Motif → Soaring Register → Dissolve`) and a slow editable chord-sequence strip so users can compose and loop custom 4- or 8-bar progressions (MIDI file export too!).
5. **Reference Track Spectral Analysis (local-only, never bundled):**
   - Optional client-side drag-and-drop analyzer where the user can drop their own local audio file and measure RT60 decay, spectral tilt, loudness contour, and stereo width to dial in presets accurately — zero copyrighted audio ever uploaded or committed.

## Key Decisions & QA Notes (from v1)

- **Acoustic realism ceiling:** Pure Web Audio gets **~85–95%** of the magic on *Stars of the Lid / Adam Wiltzie* drones, dark vaults, and analog tape glue; **~75–85%** on ensemble string swells and felt-piano warmth; **~60%** on close-miked solo strings or hyper-intimate upright wood/key-bed foley (which is why v2 focuses on small CC0/CC-BY hybrid micro-samples).
- **Reticle/landmark geometry:** `.landmark` is a `12×12` button centered directly at `(x, y)` with `.landmark-labels` positioned absolutely below it (`top: 19px`) so the glowing reticle cleanly frames the dot without crossing text.
- **Keyboard transposition edge guard:** `blackKeysWithPos` skips sharps where `whiteIdx <= 0` or `whiteIdx >= whiteKeys.length` so transposing to keys like `E♭ Lydian` never clips a trailing black key off the right edge.
- **Right-rail scrolling:** `railScrollRef` resets `scrollTop = 0` on `Sound` ↔ `Notes` tab switches.
- **Visual check:** Confirmed clean at `1280×712` with zero JS runtime errors. A dedicated mobile (`390×844`) visual pass is recommended early in v2.

