# Handoff

Where things stand, for whoever picks this up next. Sound is explained in
[SOUND_PLAN.md](SOUND_PLAN.md) (current scores included), installing and updating in
[PWA.md](PWA.md). [SONIC_NOTES.md](SONIC_NOTES.md) is the history of v1 to v11.

## State

- **Sound engine:** rebuilt in December 2026. One `AudioWorklet` writes and plays the music. The page
  only says where to go, so nothing depends on page timers.
- **Songs:** 33, in `src/audio/songs.json`. That file is generated. Change `tools/sound/author.ts`
  (what a song is built from) or run the tuning, never the JSON by hand.
- **Interface:** still the v11 layout, with "Lean toward" added to the study card. A redesign is being
  chosen from mockups.
- **Not verified:** nobody but James has judged how it sounds, and it has not been run on a real Pixel 7
  by the person who built it.

## Rules that are easy to break

- `core/` has no browser calls and allocates nothing per block. Keep it that way: it runs on the
  audio thread and offline.
- A layer keeps its id between songs (`instrument-role`). That is what lets blends glide.
- `App.tsx` must keep telling `setPlaying()` whether anything sounds, or an app update can cut off the
  music.
- Chord names come from `naming.ts` and `PlannedChord.sounding`. Do not write names by hand.
- No reference recording, excerpt or transcribed melody goes into the repo or the app.
- Describe sound by what was measured. Only write that something was listened to if a person did.

## Next

1. James's ears on the studies, worst scores first.
2. The songs with the lowest scores in SOUND_PLAN.md.
3. The new interface. Everything it can draw is in `EngineStateInfo` and `PlannedChordStep`.
