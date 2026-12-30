# Handoff

Where things stand, for whoever picks this up next. Sound is explained in
[SOUND_PLAN.md](SOUND_PLAN.md) (current scores included), installing and updating in
[PWA.md](PWA.md). [SONIC_NOTES.md](SONIC_NOTES.md) is the history of v1 to v11.

## State

- **Sound engine:** rebuilt in December 2026. One `AudioWorklet` writes and plays the music. The page
  only says where to go, so nothing depends on page timers.
- **Songs:** 32, in `src/audio/songs.json`. That file is generated. Change `tools/sound/author.ts`
  (what a song is built from) or run the tuning, never the JSON by hand.
- **Interface:** rebuilt on December 28, 2026 from the mockups James approved. **Map** picks one home
  and how far the music may go from it, **Landscape** shows what plays, **Settings** is a sheet over either. At distance 0 one place plays without end; further out the music strolls inside the ring, and from there on it makes a round trip of eight places. Any place can be changed while it plays, and saved by hand as a world of the listener's own. Code is in
  `src/journey/`, `src/land/` and `src/ui/`; the map is the only place that knows where a song sits
  (`src/land/places.ts`). The screens no longer offer a mood or a fixed key; the engine still can. The land of the whole evening is laid out ahead
  and scrolled through, from the harmonies the engine writes (`getEvening()`).
- **Not verified:** nobody but James has judged how it sounds, and it has not been run on a real Pixel 7
  by the person who built it.

## What the screens can draw

All of it is on `SynthEngine` (`src/audio/engine.ts`).

| Call | What it gives |
| --- | --- |
| `travel(stops, { from?, sec?, fresh?, end? })` | Follows a route. A stop is `{ mix, minutes, cross?, with?, seed? }`. `end` says what happens when the last stop is over: `stay`, `fade` or `loop`. `mix` is song ids and weights, `cross` the seconds of travel from the previous stop (22 if left out), `with` the sliders that differ there. The audio thread holds the whole route, so it needs no page timers. Call it again to edit while playing: `from: getPlace()` carries on at the same spot, `from: { stop: 2 }` jumps. The last stop goes on for good. |
| `getEvening()` | `{ version, chords: [{ id, at, sec, step }] }`: every harmony of the route before any of it plays, in route seconds. The same stops, seeds, mood, key and pace give the same ones, and an edit leaves the other stops as they are. `EngineStateInfo.evening` is the version. The chord playing now has the same `uid` as its `id` here. |
| `goTo(mix, { sec, fresh?, with? })` | One place, now. |
| `getPlace()` | `{ stop, sec, crossing, time, mix }` at this instant, cheap enough for every frame. `EngineStateInfo.place` has it at each change. |
| `getRoute()` | The stops, with slider changes made there. |
| `setParams(p, 'everywhere' or 'here')` | A slider move for the whole journey (default) or for the stop we are at. `resetParams` undoes either. |
| `with: { mode, walk }` | Chord mood and chord movement of one stop (types.ts). Single instruments: `SINGLE_VOICES`; where the sliders stand: `shown()` in shape.ts. |
| `setKey(key, 'stay' or 'auto')` | Fixes the key, keeps the one sounding, or follows the music. |
| `onNotes(notes)` | Each pitched note or drum hit up to half a second before it sounds: `at` (performance.now), `midi`, `sec`, `vel`, `inst`, `role`, `id` of its layer, `loud`. Nothing while the page is hidden. |
| `getSounding()` | The notes held or ringing now, lowest first. For the bar at "now". |
| `getLayers()` | Each strand, loudest first: `id`, `inst`, `role`, `voice` (its slider), range, `loud` in the mix, live `level`. |
| `progression` | The current chord and the next seven. Names come from the notes the audible layers can play. `short` leaves out the added colours, for small labels. |

Crossings glide in small steps. The key changes half-way, through a chord that shares notes with the
last one. Harmonies are written in `evening.ts` from each stop's seed, and the audio thread plays exactly
those. Single notes stay improvised.

`live/background.ts` plays a silent loop beside the music, so Android should show a media
notification with play, pause, next and previous. That has not been tried on a phone.

## Chords between songs (December 30, 2026)

A place between songs no longer mixes the songs' chord lists. `core/harmonist.ts` writes its chords from music theory with habits taken from
those songs, and one pianist and one leading part play at a time. Songs by themselves are as they were, apart from Don't Bother, whose
chords had been misread. `BETWEEN.theory = false` in `core/conductor.ts` brings the old blends back. Reasons and numbers are at the end of
[SOUND_PLAN.md](SOUND_PLAN.md). James has not judged it yet.

`naming.ts` now calls a major chord over its third by its own name (F/A), where it used to say Am(♭13).

## Paper and map (December 30, 2026)

James liked the grainy paper and the map of his other app, vesper. Synth has both in its own way.

- **Paper** (`src/land/paper.ts`): one square of 512 screen points, worked out once at the start and laid as a pattern over every finished picture. It is
  lit a little from the top left and about as light as it is dark. `LIGHT` and `DARK` set its strength.
- **Map** (`src/land/map.ts`): the light of a world, the terraces and the lines all come from `groundAt`. `LIGHTS` holds the colour of each world on
  the map; the landscape keeps its own palettes in `places.ts`. It is painted once per size.
- **Drawing time**, in software without a graphics chip, middle of 54 pictures: 412 by 850 at 2.625 points 13.9 ms, and 1.8 ms more for the paper;
  1440 by 900 8.4 ms and 1.0 ms more. Not measured on a Pixel 7.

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
3. James's notes on the new interface, and a try on his Pixel 7: swipes, the screen off, battery.
