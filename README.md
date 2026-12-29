# synth

An ambient instrument that never repeats. It has studied 32 pieces of ambient, chamber and film
music, plays new music that belongs beside each of them, and can stand anywhere in between.

Live app: **[updownupdown.github.io/synth](https://updownupdown.github.io/synth/)**. It installs to
the home screen, works offline and updates itself ([docs/PWA.md](docs/PWA.md)).

## What it does

- **Map:** every studied song and world has a place on it. Press one to make it home.
  One slider says how far the music may go from there: not at all, close by, or across the whole map, with
  the way shown on the map. A spot between two songs sounds like both. The songs'
  melodies are not in here, and neither are their recordings.
- **Landscape:** the land you are in, drawn by the music. Its four hills are the instruments,
  bass in front and high sounds behind, as high as they are loud. The twelve notes circle the moon, and those of the chord light up. Notes that sound lift a bird or a light.
  Posts on the hills stand where the chord changes. A faint ring crosses the sky with the notes on it: a long arc is a note that is held. The low clouds grow with the size of the room, and high thin clouds come with its shimmer.
- **Worlds of your own:** copy any place, set its instruments and its room, and it joins the map where it
  sounds most at home.
- **Harmony on screen:** chord names are built from the notes that sound, not looked up.

## How it works

| Part | Where |
|---|---|
| Sound: voices, room, tape, limiter | `src/audio/core/synth.ts` |
| Instruments made from recordings | `src/audio/core/tables.ts` |
| Music: layers, harmonies, blending | `src/audio/core/conductor.ts` |
| The studied songs, as numbers | `src/audio/songs.json`, `src/audio/studies.ts` |
| Sessions, sliders, chord names | `director.ts`, `shape.ts`, `naming.ts` in `src/audio/` |
| The evening, the drawing, the screens | `src/journey/`, `src/land/`, `src/ui/` |
| Measuring and tuning | `tools/sound/`, explained in [docs/SOUND_PLAN.md](docs/SOUND_PLAN.md) |

The sound is plain arithmetic in an audio worklet. The same code runs in Node, faster than real
time, so a change to the sound can be scored against the reference recordings before it ships.

All bundled recordings are CC0 or public domain and credited in the app.

## Develop

```sh
npm install
npm run dev
npm test
npm run build   # type-check, build, then the offline worker and build number (docs/PWA.md)
```
