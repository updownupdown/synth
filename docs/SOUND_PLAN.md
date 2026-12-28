# Sound plan

What the sound of synth is for, why it stopped improving at v11, and how it gets past that.
This file is the current reference for sound. `SONIC_NOTES.md` is history.

Goal: play new music that could sit on the same record as each of 33 reference songs, move
smoothly to any place between them, and never end.

Limits that do not change:

- No recording, excerpt or sample cut from a reference song goes in this repo or the app.
- No song's melody is written out. Sound, room, texture, pace and harmonic language are matched;
  the notes are new.
- Bundled recordings are CC0 or public domain only.

## Why it stopped at v11

**1. Nothing measured the result.** v7 to v11 were tuned by adjusting numbers and describing the
outcome. The repo held no script, no score and no reference data, so no change could be shown to
help. Notes that say "ear-audited" were not backed by anything that can be repeated.

Measured now with `tools/sound` (100 = another passage of the same recording, 0 = a typical
*different* song in the set):

| v11 | total | timbre | movement | attack | space | harmony |
|---|---|---|---|---|---|---|
| mean of the first 14 studies scored | **-19** | 10 | -68 | -17 | -64 | -20 |

On average a v11 study was further from its song than an unrelated song was. For 3 of 14 the
right song was the nearest one.

**2. The model of a song was wrong.** Every v11 study is one chord loop, and every instrument
starts and stops with the chord. The songs are not built like that. They are a few independent
layers that share a key and a room. In *First Sleep* the pulse stays on four fixed pitches while
only the bass moves; v11 moved the pulse with every chord. No amount of tone tweaking fixes that.

**3. The raw material could not hold a note.** Sustained voices looped 1 to 2.3 seconds of a
recording, so a held chord repeats audibly two or three times a second on the bass notes. Piano
recordings stop after 5 to 6 seconds where the songs ring past 10. Levels between neighbouring
recordings differed by up to 17 dB.

**4. The sound was narrow.** In most of the songs the difference between left and right is about
as loud as what they share. v11 only panned.

**5. It could only be heard live.** The engine was tied to a browser audio context and main-thread
timers, so it could not be rendered and compared quickly, and it built and dropped dozens of audio
nodes per chord on the phone.

## The approach

1. **A ruler.** `tools/sound/features.py` describes a recording in five groups of numbers;
   `score.py` compares a render with the recordings. It ignores key, so it cannot reward copying a
   tune. Check that it works: it must recognise the songs from half of their excerpts.
2. **One sound core.** `src/audio/core` is plain arithmetic with no browser calls. The phone's audio
   thread and the offline renderer run the same code, so what is scored is what is heard.
3. **Layers, not chord loops.** A song is a list of layers (drone, swell, bass, pulse, chords, line,
   hits, air), each with its own clock, plus a harmony, a room and a tape tone.
4. **Endless notes from CC0 recordings.** The spectrum of each recording is kept and its phases are
   redrawn into a three-second loop with no seam. Struck notes keep their attack and get a
   ringing tail.
5. **Fit by search.** Structure is set by hand from measurements. Levels, filters, room, width and
   movement are then tuned by a search against the score.
6. **In between is the same thing.** Every setting is a number, so a place between two songs is a
   blend of their layers, rooms and harmonies, reached by gliding.

## What the score cannot say

It measures. It does not hear. A high score means the colour, movement, width and density are
close; whether a sound is beautiful, or whether a piano is convincing, needs James's ears.
