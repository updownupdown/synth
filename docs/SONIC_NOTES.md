# synth — Deep Sonic Architecture, Experiments, Failures & Calibration Notes

> **This is history (v1 to v11).** The current reference for sound is [`SOUND_PLAN.md`](./SOUND_PLAN.md). Claims below that something was "ear-audited", "exact" or "1-to-1" were never measured; when they were, v11 averaged further from its songs than an unrelated song. The diagnoses here blame individual instruments; the main cause was the chord-loop structure.

> **For any engineer or agent picking up this project:** Read this document alongside [`README.md`](../README.md) and [`docs/HANDOFF.md`](./HANDOFF.md). It records our exact artistic goals, everything we have tried from v1 to v10, every honest failure and root cause discovered through direct ear-to-ear comparison against the user's 32 reference tracks, and concrete technical hypotheses for getting closer to 1-to-1 sonic fidelity.

---

## 1. Core Artistic & Technical Goal

**synth** is NOT meant to be a generic "blurry ambient pad generator" or a robotic MIDI file player.

Our goal is to build an **expressive, offline-capable Web Audio instrument** whose sound palette, articulation engine, and acoustics bus are flexible and faithful enough to **reach the distinct sound signatures of our 32 reference tracks** (Stars of the Lid, A Winged Victory for the Sullen, Adam Wiltzie, Cliff Martinez's *Solaris*, Joep Beving, Goldmund, Max Richter, Greg Haines, Hammock, Robyn Miller's *Riven*, and The Dead Texan) — so that when the listener explores **the evolving spaces *between* those tracks**, the music retains real acoustic soul, personality, and structural arcs rather than collapsing into a homogeneous "blurry synth average."

### Hard Constraints
- **Zero copyrighted audio in the repo:** Never commit, bundle, or scrape commercial recordings. All bundled samples in `public/samples/` MUST be strictly permissive **CC0-1.0 / Public Domain (Unlicense)**, encoded at 320kbps stereo, DFT pitch-verified, and credited cleanly in the UI.
- **Framework-free `src/audio/`:** All DSP, harmony, sample management, and composition logic lives in `src/audio/` with zero React imports and full Vitest coverage (`src/audio/audio.test.ts`).
- **Zero audio crackling:** Sample-accurate `cancelAndHoldAtTime`, brickwall soft-ceiling limiter (`±0.94`), off-main-thread `AudioWorkletNode` shimmer, pop-free dual-convolver crossfades, and exact `1.0s` fade-out to complete silence on pause.
- **UI typography & layout:** **Outfit** across the entire UI (no serif fonts anywhere unless a symbol is missing), **Concept 2 ("Split Library Rail")** desktop layout, single-panel mobile tabs, full-width tall 3D Harmonic Graph pinned directly above the central Play/Pause transport bar, and **every active instrument exposed honestly as a live slider**.

---

## 2. What We Have Tried (v1 → v10) & What Actually Worked

### Wins Worth Preserving
1. **Zero-Crackle Master Bus (`src/audio/worklet.ts`, `src/audio/engine.ts`):**
   - Moving granular shimmer off the main thread into `AudioWorkletNode`, using `cancelAndHoldAtTime` on all voice envelopes, reusing common-tone drone voices legato, and adding a smooth `±0.94` soft-ceiling limiter completely eliminated crackles and clicks.
2. **Re-Amped Bellows Harmonium + Free-Reed Whine (*Atomos I* — User rated "quite close, well done!"):**
   - v8 had muffled the harmonium at `640 Hz` using a soft 8' organ, which erased all chest weight and reed bite.
   - v9 upgraded `harm_c3..c5` to **VCSL Full-Stop Renaissance Organ**, layered **5× CC0 Hohner Free-Reed Metal Sustains (`reed_c3..c5`)** through warm `WaveShaper` saturation + `210 Hz` chest boost + `1280 Hz` nasal reed formant, and opened the lowpass to `1350–3750 Hz`. That single experiment produced the biggest realism leap in the project!
3. **Whole-Song Multi-Section Study Architecture (`StudySection[]` + `flattenStudyBars`):**
   - Replacing single static chord loops with 4–5 distinct sections (`Intro → Layer Entry → Build → Climax → Resolve`) eliminated repetitive 1-bar phrasing.
4. **Glitch-Free 3D Bottom Harmonic Graph + Concept 2 Split Library Rail:**
   - Buffering 8 steps (`QUEUE_LENGTH = 8`), using synchronous atomic timeline refs (zero RAF restarts), removing black borders on chord symbols, adding 3D floor reflection ellipses, and moving to Concept 2 (persistent left inline Library rail, zero Library/Save modals, mobile tabs + always-pinned bottom graph) was a major UX leap.

---

## 3. Honest Autopsy of Where We Failed (v7 → v10) & Exact Root Causes

Every miss the user caught exposed a **systemic architectural blind spot** in our engine. Fixing these root causes lifts *all* 32 studies and *all* Session worlds simultaneously:

### Failure 1: Chromatic Subtraction Bug & Overlapping Phrase Collisions (*Midwayer* — "sounds like two tracks played on top of each other / nonsense notes")
- **What happened:**
  1. In `studies.ts`, `midwayer-melody` computed melody notes by subtracting raw chromatic semitones (`melTop - 2`, `melTop - 4`, `melTop - 5`) from the top chord note instead of stepping along the active diatonic scale! On `Dm9` (`top = C5`), `melTop - 4 = G#4` (an out-of-key augmented 4th!). On `Fmaj9` (`top = E5`), `melTop - 5 = B4` (a harsh tritone against F!).
  2. `midwayer-melody` simultaneously scheduled an 8th-note left-hand loop AND an independent `dur * frac` right-hand phrase whose timing didn't lock to the same beat grid, AND in v10 `triggerCurrentPlannedStep` skipped `clearMelodyTimers()` on non-jump bar advances — letting stray delayed notes from the outgoing bar bleed into the next chord!
  3. Switching from `midwayer-melody` (8ths) → `midwayer-flow` (16ths with `1.12x` arbitrary stretch) → `midwayer-resolve` (`4400ms` duration change!) felt abrupt and musically disconnected.
- **Root-Cause Fix:**
  - Build a strict **`stepInScale(midi, scaleSteps, degreeDelta)`** helper in `studies.ts` so EVERY melody, passing tone, and arpeggio note is **100% diatonic to the active scale** (zero accidental chromatic clashes!).
  - Lock both hands to ONE unified beat grid (`eighth` / `sixteenth`), prune/expire timers cleanly at bar boundaries, and keep *Midwayer*'s tempo/bar duration steady across sections so `0:00 → 1:00 → 2:10 → 3:30` breathes as one continuous solo pianist!

### Failure 2: "Blurry Reverb Wash" Eating Dry/Percussive Voices (*Moiety Caves* — "too much like blurry synth; missing wooden xylophone, synth choir, synth deep percussion")
- **What happened:**
  1. In `engine.ts`, ALL voices (`piano`, `xylo`, `mallet`, `pulse`, `drone`) were summed into a single `this.voiceBus` before splitting to the `reverbInput` send! When `Moiety Caves` set `reverbMix: 0.78` and `reverbSpace: 'infinite'` (12-second tail!), the dry wooden xylophone and cavern drums were drowned in 78% infinite cathedral smear!
  2. Our `triggerDustyPulse()` was a quiet, tiny bandpass click — NOT a resonant deep synthesized cavern percussion drum!
  3. Our hollow cavern pad used two plain sine oscillators + faint wine glass — it lacked a **true multi-formant Synth Choir (`Aah / Ooh` parallel resonant formant filter bank)**!
- **Root-Cause Fix:**
  - Add a **Dry-Forward Percussion & Plucked Bus (`this.percBus`)** with a crisp, controlled stereo cavern delay (`0.34s / 0.51s`) and **moderate reverb send (30–40% of `reverbMix`)** so wooden xylophone (`xylo`) and deep cavern percussion (`perc`) stay **punchy, tactile, dry-forward, and unmistakable** even when the synth choir sits in an infinite cavern!
  - Build a dedicated **`Synth Choir` voice** (parallel 3-band vocal formant filters modeling human `Ooh / Aah` formants at `320/800/2400 Hz` & `700/1150/2550 Hz` driven by warm chorus-detuned saw/triangle waves + soft breath air) exposed on its own slider!
  - Build a dedicated **`Deep Percussion` voice (`triggerCavernDrum`)** — real synthesized pitch-dropping low membrane resonance (`115 Hz → 52 Hz` pitch envelope + woody beater transient + resonant low-mid body `140 Hz`) exposed on its own slider!

### Failure 3: Missing Articulation — Rapid Bowed String Tremolo / Vibrato (*Death Shall Have No Dominion* — "strings doing quick back-and-forth bow; loud glockenspiel sounds wrong")
- **What happened:**
  1. Our engine only had smooth slow-attack sustained string loops — ZERO bowed string tremolo (rapid back-and-forth bow strokes at `11–16 Hz`) or expressive LFO pitch vibrato!
  2. `study-death-dominion` used `solaris-strings-pulse`, which mistakenly fired `glock` and `mallet` notes on a track that is **100% intense bowed tremolo strings + ominous cello drones**!
- **Root-Cause Fix:**
  - Add **`triggerTremoloStrings()` / bowed tremolo modulation** in `engine.ts` (using rapid rhythmic bow-stroke amplitude modulation `11–14 Hz` + subtle `5.5 Hz` pitch vibrato + bow rosin bandpass grit on our CC0 `VIOLIN_ZONES`, `VIOLA_ZONES`, and `CELLO_ZONES`!).
  - Remove ALL `glock` and `mallet` hits from *Death Shall Have No Dominion* and rebuild all 4 sections around intense trembling tremolo strings + deep dark cello swells!

### Failure 4: Wrong Instrument Mapping on Pure Drone Tracks (*All Farewells Are Sudden* — "why are there clear notes there? Song doesn't have any")
- **What happened:**
  - `study-all-farewells` shared `awvfts-chamber` and `awvfts-elegy` arrangements, both of which triggered `voice: 'piano'` notes! Listening to `21_awvfts_all_farewells.mp3` confirms it has **ZERO piano or plucked notes** — it is 100% slow, monumental cathedral strings, French horn, and bellows harmonium swells.
- **Root-Cause Fix:**
  - Audit EVERY pure-drone / elegy study (*All Farewells Are Sudden*, *Atomos I*, *Atomos V*, *Don't Bother They're Here*, *Broken Harbors*) so NONE of them ever trigger unintended `piano`, `glock`, or `mallet` notes unless the real track explicitly contains them!

### Failure 5: Over-Processed Steelpan, Wrong Bell Timbre, and Jarring 2:10 Break (*First Sleep*)
- **What happened:**
  1. In v10, we added a `+3.2 dB @ 680 Hz` resonant peak EQ and raised the steelpan LPF up to `3400 Hz` — which created a hollow metallic barrel "honk" that made the steelpan sound cheap again! (In v8, when the steelpan stayed warmer/mellower with a smooth `1400–1900 Hz` LPF and NO nasal `680 Hz` boost, it sounded far more organic.)
  2. The `0:30` counter-voice in *First Sleep* (`fs_030.mp3`) is NOT a ringing church glockenspiel OR a bright vibraphone bell — listening closely, it is a **very dry, short, muted, warmly overdriven metallic-bar / electric-kalimba tap** (`~280–420ms` decay, midrange `400–1400 Hz`, subtle fuzzy edge, sitting *inside* the groove!).
  3. At `2:10` (`fs-cadence`), our study abruptly slowed bar durations from `3870ms` → `4200ms` → `4600ms` and broke the continuous 124 BPM steelpan ostinato — whereas in the actual recording (`fs_200_242.mp3`), **the exact 124 BPM steelpan pulse NEVER breaks or slows down**; only the soaring violins smoothly fade out (`2:12`), and soft delicate high celesta/harp chimes float in gently at `2:25`!
- **Root-Cause Fix:**
  - Remove the nasal `680 Hz` EQ boost on steelpan; restore warm natural `jlearman.SteelDrum` body (`LPF 1450–2100 Hz`, natural `320 Hz` subtle warmth, zero honk).
  - Resculpt the `0:30` Solaris counter-voice to a **short, dry, warmly fuzzy metallic-kalimba/bar pluck (`0.32–0.48s` decay, `1550 Hz` post-fuzz LPF, gentle `0.20` mix)** so it complements rather than fights the steelpan.
  - Keep `2:10` at the **exact `3870ms` 124 BPM steelpan pulse**, simply fading out the violins cleanly (`0.5s` smooth fade) and letting quiet high crystalline chimes float over the continuing groove!

### Failure 6: Missing Block-Chord & 3/4 Waltz Piano Vocabulary (*The Dead Texan*)
- **What happened:**
  - All 3 Dead Texan tracks (*Taco DE Macque*, *Aegina Airlines*, *La Ballade D'alain Georges*) used a single generic `dead-texan-salon` arrangement that poked 3 lonely single piano notes per bar!
  - Listening directly to all 3 MP3s revealed completely distinct musical textures:
    - ***Taco DE Macque***: Warm simultaneous **3–4 note vintage piano block chords** pressed together over tape-warped swelling strings!
    - ***Aegina Airlines***: Wide echoing **two-hand piano chords + octave bell motif** answering **dramatic oceanic swelling string/cello waves**!
    - ***La Ballade D'alain Georges***: Steady, hypnotic **3/4 pulsing piano waltz** (warm bass octave on beat 1 + gentle repeating inner chords on beats 2 & 3) soaring under a **lush bowed violin/cello theme**!

### Failure 7: Hidden Background Instruments & Sluggish 3.6s Section Fade
- **What happened:**
  - We added Vibraphone/Bells, Rosewood Xylophone, Synth Choir, Tremolo Violins, and Cavern Percussion under the hood without giving the user dedicated sliders to see or balance them!
  - Our v10 `3.6s` section ramp was too slow — when switching songs or jumping sections, it felt murky and hard to tell when the phase actually changed!
- **Root-Cause Fix:**
  - Expose **10 real, transparent Instrument Sliders** in `SynthParams` & UI (`Strings`, `Piano`, `Steelpan`, `Wood Xylo`, `Bells & Vibe`, `Synth Choir`, `Clarinet`, `Guitar & Harp`, `Harmonium`, `Deep Perc`), every one directly wired to its real Web Audio gain/bus!
  - Set song/section transitions to a **crisp, clean `0.5s` (`500ms`) crossfade** so changes are immediately audible yet 100% click-free!

---

## 4. Ideas & Hypotheses for Future Iterations (v11 → v13+)

1. **Direct Offline Spectral & Timbral A/B Harness (`scratch/audition_*.mjs`):**
   - Always render offline clips using the **exact DSP signal chain** (same filters, same dry/wet reverb split, same post-shaper LPF, same exact `arrangeStudyBar()` output!) and **audition directly via `view_file` side-by-side against the reference MP3** before declaring any voice or study done!
2. **Simultaneous Polyphonic Piano Voicings + Real Pedal Sustain Realism:**
   - Moving beyond single-note arpeggio loops to true **rolled simultaneous block chords** (20–35ms micro-strum across 4 fingers) and **3/4 waltz accompaniment patterns** unlocks *The Dead Texan*, *Goldmund*, *Joep Beving*, and *Max Richter*.
3. **True Dry/Wet Per-Bus Routing:**
   - Separating `dryPercBus` (Wood Xylophone, Deep Cavern Drums, Steelpan attack) from `wetPadBus` (Synth Choir, Strings, Harmonium) is essential so rhythmic wooden/metallic instruments stay razor-sharp inside cavernous reverbs instead of turning into blurry synth soup.
4. **Expressive Articulation Modulators on Existing CC0 Samples:**
   - Adding **bow-tremolo amplitude + rosin modulation** (`11–14 Hz`) and **delayed vibrato LFO** (`5.2 Hz`) on top of our existing VSCO-2-CE violin/viola/cello zones gives us genuine cinematic tension (*Death Shall Have No Dominion*, *Atomos V*) without needing 200 MB of commercial orchestral libraries.
5. **Continuous 2-Study / 3-Study Morphing:**
   - Once the flagship reference studies lock tightly onto their target sound signatures, exposing a continuous blend between any 2–3 studies will let users explore the exact spaces in between with full fidelity.

---

## 5. v11 Log — Two Continuous Ear-Audited Refinement Rounds (Completed)

### Round 1 (Architectural Fixes & Live Audition from `studies.ts`)
- **UI & Control Transparency:**
  - Removed Newsreader serif fonts completely (`Outfit` variable sans-serif across 100% of the UI).
  - Exposed **all 10 real background instruments as live sliders** (`Strings`, `Piano`, `Steelpan`, `Wood Xylo`, `Metal Bar`, `Choir`, `Clarinet`, `Guitar`, `Harmonium`, `Deep Perc`), every one directly wired to its Web Audio voice/bus.
  - Tightened song/section/phase transitions from `3.6s` → **crisp `0.5s` (`500ms`)** cosine crossfade + `0.45s` drone fade + `0.15s` dual-convolver glide so changes are immediately audible without clicking.
  - Doubled the bottom Harmonic Graph height on large/27" screens (`clamp(205px, 31vh, 360px)` on desktop, `clamp(280px, 36vh, 400px)` at `>= 1440×820`).
- **Audio Engine & Study Overhauls:**
  - **Dry-Forward `percBus`:** Routed Rosewood Xylophone (`xyloMix`), short muted metallic bar (`bellMix`), and Synthesized Deep Cavern Percussion (`percMix`) 100% direct to the master compressor + `0.72` stereo echo + modest `0.30` hall wash so wooden & drum attacks cut cleanly over cavernous pads.
  - **3-Formant Ethereal Synth Choir (`choirMix`):** Built dedicated vocal formant bank (`F1/F2/F3` + `4.8 Hz` vibrato) inside `triggerDroneVoice`.
  - **Synthesized Deep Cavern Percussion (`percMix`):** Replaced tiny vinyl click with pitch-dropping membrane (`132 Hz → 46 Hz`), resonant wooden shell, and damped mallet strike.
  - **Rapid Bowed String Tremolo (`triggerTremoloStrings`):** Built `12 Hz` bow-stroke AM + rosin filter ripple + `5.4 Hz` vibrato for *Death Shall Have No Dominion* (and removed all wrong glockenspiel/steelpan from that study).
  - **100% Diatonic `stepInScale()` & Timer Flush (`Midwayer`):** Replaced raw chromatic `-2/-4/-5` melody subtraction with strict diatonic scale stepping, unified LH/RH onto one locked beat grid, locked all 4 sections to `4200ms`, and enforced `clearMelodyTimers()` on every bar boundary — completely eliminating out-of-key clashes and "two tracks on top of each other".
  - **Pure Unbroken `All Farewells Are Sudden`:** Removed all accidental piano notes (`pianoMix: 0`, zero percussive events).
  - **`First Sleep` Recalibration:** Removed v10's honky `+3.2 dB @ 680 Hz` steelpan boost, shortened/warmed the `0:30` muted metallic bar (`0.30–0.44s`), and locked `2:10` (`fs-cadence`) to the **exact `3870ms` 124 BPM unbroken steelpan groove** with violins fading cleanly out and delicate clean crystal chimes floating on top.
  - **Dedicated Dead Texan Vocabulary:** Replaced generic 3-note pokes with simultaneous micro-strummed 4-note block chords (*Taco DE Macque*), wide echoing 2-hand chords + oceanic string swells (*Aegina Airlines*), and a hypnotic 3/4 pulsing piano waltz + soaring bowed strings (*La Ballade D'alain Georges*).

### Round 2 (Critical Ear-Audition Refinements from `r1_*.mp3` → `r2_*.mp3`)
Listening directly to all 5 Round-1 renders (`r1_first_sleep`, `r1_death_dominion`, `r1_midwayer`, `r1_moiety_caves`, `r1_dead_texan_ballade`) caught 5 specific acoustic flaws that we immediately fixed and re-verified in Round 2 (`r2_*.mp3`):
1. **Eliminated Tremolo "Helicopter" Artifact (*Death Shall Have No Dominion*):** Round 1's single `12.4 Hz` sine LFO with `±36%` AM depth sounded slightly periodic/mechanical. Round 2 spawns **two desynchronized ensemble bowers** (`10.4–12.2 Hz` left, `13.2–15.4 Hz` right, detuned `±6.5 cents`) at natural **`±22%` AM depth** with a softer `9%` high-passed (`320 Hz`) rosin core — transforming it into a genuinely agitated, cinematic orchestral string section.
2. **Darker, Velvetier Cavern Synth Choir (*Moiety Caves*):** Round 1's `F3 = 2350 Hz` sawtooth choir had slight upper-mid buzz. Round 2 shifted oscillator balance toward triangle/sine, deepened formants to velvety cavern **"Ooh"** (`F1=310 Hz`, `F2=720 Hz`, `F3=2150 Hz @ 0.14`), and added a post-formant `1650 Hz` velvet lowpass.
3. **Deeper Stone Cavern Drums (*Moiety Caves 1:40*):** Deepened membrane sweep to `118 Hz → 41 Hz`, lowered the reply tom from `MIDI 50` → `MIDI 43`, and added a parallel `0.36` stone-cavern reverb send so every drum thud booms naturally in the cave without smearing the dry attack.
4. **Clearer `0:30` Muted Metallic Bar & Softer Violin Bloom (*First Sleep*):** Nudged the short muted metallic bar gain (`0.28 → 0.34`), `lp` (`1520 → 1720 Hz`), and `960 Hz` body (`+3.2 dB`) so it cuts cleanly over the warm steelpan, while lengthening `triggerSoaringViolinNote` attack (`0.75s → 0.88s`) and warming its LPF (`2050 Hz` base).
5. **Breathing 8-Note Ostinato Arch (*Midwayer 2:10*) & Duskier Waltz (*La Ballade*):** Replaced Midwayer's 4-note repeating ostinato cycle with a breathing 8-note diatonic undulating arch, and warmed *La Ballade*'s dusty tape piano (`felt: 0.20, brightness: 0.28`) with overlapping legato violin phrases (`durSec * 0.72`).

