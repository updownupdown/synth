# synth — Handoff & Next Iterations

This repo contains **v5** of **synth — Evolving Ambient & Chamber Soundworlds**, a phone-first, offline-capable Web Audio PWA built around a clean **Session → Living Storytelling Stage → Playable Chords** hierarchy, calibrated against quantitative spectral, rhythmic, and listening audits of the user's 17 reference tracks (analyzed locally only; zero copyrighted audio ever stored or bundled).

Live URL: https://updownupdown.github.io/synth/

## What's Built (v5)

- `src/audio/` (framework-free, unit-tested in `src/audio/audio.test.ts` — 22 passing tests):
  - `samples.ts` — **66-File 320kbps CBR Stereo CC0-1.0 Studio Sample Pack** (`public/samples/`, `7.75 MB`, fuller natural decays, 28–30Hz high-passed, DC-cleaned, peak-balanced, DFT pitch-verified):
    - 9 Knight Upright Piano pianissimo zones + 6 Pedal/Release foley samples (*Versilian VCSL*)
    - 11 Chamber Cello & Viola Section sustained zones (*VSCO-2-CE*)
    - 5 Orchestral French Horn sustained zones (*VSCO-2-CE*)
    - 6 Quiet Pipe Organ Pedal & Manual sustained zones (*VSCO-2-CE*) — deep church organ weight for *Max Richter*, *Greg Haines*, *Stars of the Lid*, and *Joep Beving — Noumenon*
    - 5 Concert Clarinet sustained zones (*VSCO-2-CE*)
    - 6 Outrigger Marimba zones (*Versilian VCSL*) — warm woody body paired with rounded Solaris Steelpan DSP for *First Sleep*
    - 5 Bowed Vibraphone + 4 Bowed Wine Glasses + 4 Hand Chimes (*Versilian VCSL*) — *Solaris* & *Riven — Catherine's Theme* resonant halos
    - 5 Concert Harp pluck zones (*VSCO-2-CE*)
  - `engine.ts` & `mallet.ts` — Velvety parallel vowel-formant Choir ("Ooh/Aah"), continuous hypnotic arpeggiator/pulse engine (*First Sleep* liquid 8th-note marimba/steelpan groove, *Impermanence* rippling muted felt-piano arpeggios, *Bless This Morning Year* flowing plucks), master dark-velvet 3600Hz high-shelf tilt, real-time per-instrument `getVoiceLevels()` telemetry, exact **1.0s pause fade-out to 0.000 complete silence**, zero-crackle `AudioWorkletNode` granular shimmer, pop-free dual-convolver reverb crossfade, PaulStretch cloud freeze, and stereo WAV recording.
- `src/components/LivingStage.tsx`, `InstrumentRadar.tsx`, `src/App.tsx`, `src/styles.css`:
  - **Simplified Storytelling Hierarchy:** Compact linear **Session** bar (separating expected linear progression from an explicit **Switch World** picker), hero **Living Playback Stage** (breathing audio-reactive aura canvas, animated 60fps Emotional Elevation Curve with live gliding playhead, smooth movement drift indicator, and **6 live-pulsing Instrument icons** that glow whenever each voice plays), and a clean 8-pad playable chord dock.
  - Piano keyboard removed; literal controls (**Instruments**, **Space & Character**); `>= 12px` typography and high nocturnal contrast verified on desktop (`1280×720`) and phone (`390×844`).

## Recommended Next Iterations (v6)

1. **Ambient Electric Guitar Volume-Swell & Chorus Voice** (*Hammock — Pei*, *Helios — Bless This Morning Year*): warm chorus/tremolo guitar arpeggio + e-bow shimmer swell layer, plus an optional ultra-soft brushed lo-fi rhythmic bed for Helios-style tracks.
2. **Offline PWA Service Worker Cache**: pre-cache `public/samples/` (`7.75 MB`) for 100% offline listening.
3. **MIDI Export & Custom Arc Editor**: export evolving progressions or edit individual nodes on the Elevation Curve.
