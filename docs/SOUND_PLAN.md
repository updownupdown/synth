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
*different* song in the set), v11 averaged **-7** over its 32 studies: a study was on average a
little further from its song than an unrelated song was. For 4 of 32 the right song was the
nearest one.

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

## Where it stands

Each song is rendered by the shipped code from settings in `songs.json`, on performances the
tuning never saw. Totals weigh the five groups 32/18/18/14/18, each held between -150 and 100.

<!-- scores -->
| song | v11 | now | timbre | movement | attack | space | harmony | nearest recording |
|---|---|---|---|---|---|---|---|---|
| all-farewells | 9 | **79** | 79 | 56 | 94 | 81 | 88 | itself |
| noumenon | -4 | **79** | 85 | 80 | 85 | 63 | 76 | itself |
| atomos | 26 | **78** | 75 | 86 | 112 | 55 | 72 | itself |
| caden-cotard | 17 | **78** | 69 | 88 | 99 | 80 | 61 | itself |
| midwayer | 64 | **77** | 105 | 101 | 41 | 75 | 48 | itself |
| broken-harbors | 40 | **75** | 86 | 73 | 82 | 33 | 83 | itself |
| atrus-theme | 13 | **75** | 67 | 74 | 63 | 91 | 92 | itself |
| ballade-alain | -11 | **73** | 100 | 64 | 63 | 18 | 87 | itself |
| atomos-v | -36 | **70** | 53 | 87 | 73 | 59 | 88 | itself |
| lord-debussy | 21 | **69** | 67 | 52 | 74 | 92 | 64 | itself |
| symphonie-pathetique | 38 | **69** | 69 | 33 | 84 | 77 | 86 | itself |
| gateroom | -31 | **69** | 70 | 49 | 68 | 90 | 71 | itself |
| for-steven | -10 | **65** | 93 | 54 | 71 | 20 | 57 | itself |
| dont-bother | 24 | **62** | 63 | 67 | 80 | 84 | 20 | atomos |
| dervish | 51 | **61** | 82 | 53 | 28 | 52 | 73 | itself |
| first-sleep | -72 | **60** | 53 | 99 | 43 | 23 | 77 | itself |
| wear-seatbelt | -57 | **60** | 35 | 109 | 27 | 57 | 105 | itself |
| paris | 9 | **60** | 71 | 61 | 56 | 84 | 24 | itself |
| bridgets-theme | 5 | **58** | 88 | 51 | 95 | -80 | 81 | caden-cotard |
| proton-accel | -16 | **57** | 28 | 90 | 82 | 71 | 38 | itself |
| sometimes | -39 | **57** | 79 | 69 | 95 | -25 | 30 | itself |
| moiety-caves | -55 | **56** | 59 | 55 | 38 | 104 | 38 | atrus-theme |
| dont-blow-it | -42 | **53** | 45 | 74 | 47 | 17 | 80 | itself |
| pei | -25 | **53** | 35 | 41 | 96 | 80 | 32 | lord-debussy |
| bless-morning | new | **52** | 83 | 86 | 25 | 17 | 19 | itself |
| shade-wings | 18 | **50** | 85 | 41 | 19 | -11 | 74 | caden-cotard |
| gehn-speaks | -17 | **49** | 45 | 48 | 57 | 57 | 44 | itself |
| puppet | -22 | **47** | 51 | 43 | 39 | 46 | 51 | itself |
| aegina-airlines | -80 | **46** | 77 | 53 | 57 | -3 | 12 | itself |
| death-dominion | 13 | **45** | 19 | 52 | 89 | 86 | 8 | proton-accel |
| impermanence | 5 | **42** | 91 | 39 | 13 | -27 | 42 | caden-cotard |
| taco-de-macque | -32 | **30** | 55 | 35 | 53 | 4 | -20 | sometimes |
| catherine | -22 | **23** | 31 | -37 | 8 | 89 | 30 | symphonie-pathetique |
| **mean** | -7 | **60** | 66 | 61 | 62 | 47 | 55 | itself 24 of 33 |
<!-- /scores -->

Cost of the heaviest place in the app (three dense songs blended): 7.5% of one server core, 80 MB
of instrument tables. Not measured on a phone.

## Running it

The recordings and their measurements stay outside the repo. With `REF` holding one WAV or MP3 per
song id:

```sh
cd tools/sound
python3 features.py REF/song.mp3 FEATURES/song.npz        # measure a recording
python3 analyse.py REF/song.mp3 ANALYSIS/song.json        # sections, width, harmonies as sets
npx esbuild build.ts --bundle --platform=node --format=esm --outfile=build.mjs
npx esbuild render.ts --bundle --platform=node --format=esm --outfile=render.mjs
node build.mjs ANALYSIS base.json                         # layers from author.ts + harmonies
python3 fit.py base.json FEATURES render.mjs OUT song --evals 80 [--from OUT0/song.json]
python3 why.py FEATURES render.mjs OUT/song.json          # what still differs
python3 pack.py OUT base.json ../../src/audio/songs.json  # what the app ships
python3 report.py ../../src/audio/songs.json FEATURES render.mjs v11.json ../../docs/SOUND_PLAN.md
```

Set `SYNTH_ROOT` to the repo so the renderer finds `public/samples`. Needs ffmpeg, numpy and scipy.

## What the score cannot say

It measures. It does not hear. A high score means the colour, movement, width and density are
close; whether a sound is beautiful, or whether a piano is convincing, needs James's ears.

## What listening changed (December 28, after build 27)

James listened to six songs, then four more. His ears found faults that the score rewards, so the score
no longer decides alone.

- **Noise that came and went** sounded like waves. The tuning had used it to fill gaps between notes, 15 to 40 dB
  above the noise floor of the recordings. `mend.py` lays it still and at the measured floor. `flutter` and drive
  are turned down until the sound is no rougher than the recording.
- **Whole songs breathe.** In All Farewells Are Sudden everything swells and falls about 18 dB every nine seconds.
  15-second scores cannot see this. `breath.py` measures it, `Song.breath` plays it.
- **Chords keep their own notes** and follow each other as in the recording (`chords.py`, `rechord.py`).
- **Every part has its own tone.** `tint.py` matches six broad controls per part (`Scene.eq`).
- **Look at the picture first.** For simple synth music the best results came from reading a spectrogram, naming
  what is there (a hum, a pipe that slides, thuds in pairs, a wooden rattle) and modelling each thing, then
  running `tint.py`. All three Riven pieces done this way were recognised as themselves by the second judge on
  the first try. This beat tuning many sampled instruments, so try it first for any song that sounds wrong.

New in the engine: roles `pad` (held chords that move by the nearest step), `run` (quick quiet figures) and `roll`
(a rattle), instruments `synth` (partials given as numbers, five drifting oscillators) and `log` (modelled hollow
wood), layer settings `tone`, `beat`, `slide` and `pump` (bellows). Bowed and blown sounds now play stretches of
the real recording instead of a smoothed spectrum.

- **A chord arrived, and another a second later.** Struck chords and swells kept their own clock. In 63% of the
  changes the piano struck between 0.2 and 1.2 seconds away from the new harmony. Now the strike is the change.
- **Aimless shifting.** The chord reader counted a note coming or going over one held chord as a new chord. James heard
  it in Moiety Caves, where one low note is held and single pipe tones overlap above it. `calm.py` joins such
  harmonies and moves how long they last halfway to a second, independent reading. The second judge preferred it.
- **Quick moves between songs sounded broken**, because the ringing room was resized and the echo slid to its new time,
  which bends pitch. A new room now opens while the old one rings out (`cross.ts` renders such moves).
- **Held notes were too clean**, not too still: `held.py` found their slow and quick movement about right. Real ones
  carry a little noise of bow, breath or felt that comes and goes with the note. `Layer.bow` adds it, `bowfit.py`
  finds how much, and it is kept at 0.1 or less (0.05 where James heard harshness), because the score alone would
  take more than sounds clean.

- **One player.** Bass, figure and tune used to be three layers with three clocks. The role `hand` plays them as one
  pianist: a figure that is invented once and kept, and a tune that is said, answered and then rests.
  `Harmony.loop` keeps a song's chords in their order. Both come from a study of how these pieces are composed.
- **Instruments that are not in the recording.** Tuning had filled solo piano pieces with quiet strings, because they
  raised the score. Without them the second judge put Paris 2nd instead of 25th among 33 songs, and For Steven 1st
  instead of 3rd. Before adding a layer, look for it in the spectrogram.
- **Width by region.** `widen.py` sets the difference between left and right in four regions from the recording. No song
  lost by it on the second judge beyond its noise (about 5 points), and some gained a lot on the first.

| Second judge and score, 15 s passages | build 42 | build 48 | now |
| --- | --- | --- | --- |
| Paris | 31 / -25 | 34 / -21 | 68 / 49 |
| For Steven | 50 / 35 | 45 / 34 | 83 / 48 |
| First Sleep | 45 / 3 | 45 / -4 | 55 / 33 |
| Don't Blow It | 39 / -47 | 28 / -41 | 42 / 13 |
| Hi Energy Proton Accelerator | 15 / 10 | 18 / 17 | 43 / 15 |
| Moiety Caves | -4 / 73 | 7 / 96 | 26 / 96 |

(First number `score.py`, second `second.py`, one performance each.)

- **Instruments that are in the recording and were missed.** A Symphonie Pathetique has a slow piano from half a minute
  in, and All Farewells Are Sudden a piano in its later parts. `heard.py` found the first by counting struck notes.

- **Strings that switched on and off.** Every swell ended with its chord, all voices together, with a gap before the next
  stroke. `gaps.py` plays each held part alone and found it in 12 songs. `Layer.legato` gives every voice its own bow:
  strokes keep their length, last across chords their note belongs to, and the next begins before the last is gone.
  A bow never starts just before a change it can't survive (that made stubs of notes). The scores fell a little in Puppet and Sometimes; it stays because James named the fault.

- **A piano that sounded cheap.** Measured note by note (new notes only, overtones against their own fundamental), the
  pianos in the recordings all fall by about 18 dB per octave of overtones, low notes as much as high ones, and the notes
  around middle C are the loudest. Our upright's low notes had second and third overtones 10 to 25 dB louder than the
  note itself, only nine notes were recorded, and a tape EQ of up to 14 dB hid it. `tools/sound/felt.py` now makes the
  piano from 16 recorded notes of the same CC0 upright (VSCO 2 CE): each voiced overtone by overtone to that slope, its
  ring evened most of the way (the beating of its strings stays), its own knock put back 24 dB under the note, and the
  faint answer of the open strings added. The engine plays higher notes lighter and lets the dampers be heard when a
  chord lets go. It is 0.9 MB, the old one was 1.7.
- **The echo belongs in the piano, not in the room** (James, build 60: "crystal", "doesn't feel intimate or grounded").
  Three causes. The tone matcher had lifted the treble of lone pianos to imitate tape hiss, which makes a note glassy:
  songs with a piano may no longer be lifted there. Notes faded too evenly: a real string loses 20 to 40 dB a second
  at first and then sings on at 5 to 10, so `felt.py` fades in two parts. And the ring came from the reverb: the open
  strings are now 4 dB louder and ring longer, the dampers fall within a second, and the room of a lone piano is about a
  second long and 8 dB down. Overtones above A4 were 5 to 10 dB too strong, measured against Paris, For Steven, Threnody
  and Ab Ovo. After changing a sample, set `CLIP_CACHE` to a new folder: `clips.ts` keeps decoded samples by name.
- **One piano from the bottom to the top** (James, build 86: "plucked strings instead of soft felt mallet", "metallic
  aftertone"; high and low notes "don't sound like they're from the same instrument"). In the upright's samples overtones 2 to 4
  gained 8 to 12 dB on the note itself in the first seconds, strayed 4 to 5 dB from a smooth line, and began in 20 ms. Four pianos
  were compared by ear; James chose a real grand, the Osiris Piano (CC0): "most natural/warm", then its version "with a little
  wood". `felt.py` now leads those 18 notes part of the way to one rule, with gains under 3 dB and starts of 32 to 60 ms. The
  creaks James heard were keys coming back up in the recording; they and the hammer's thud are taken out, the wood is kept.
  This replaces the two notes on the upright above.
- **A tune that returns** (composition study, version 5): in Paris the tune is composed once for its round and comes back
  with it. 23 of James's 31 labels on it were Good or Great.
- **A space that would not hold still.** `tint.py` used to match the tone and loudness of every part of a song to the same
  part of its recording, so tone controls moved by up to 13 dB and levels by up to 15 at each change of part. James heard
  it as the room coming and going, and as "huge volume shifts". Now one tone holds for the whole song, a part may lean
  1.2 dB from it, the softest and loudest part lie 3.5 dB apart, and every change of part takes 9 seconds. The likeness
  scores fall a little by this, because the recordings do change. It stays because James asked for it.
- **They Will Shade Us and Pei, rebuilt over minutes.** The first is one low piano strike every 3.5 s stepping down a
  scale, held strings above, a slow string line from two minutes in, and high violins at the top of the arch; the piano
  and harp runs are gone. The second goes in rounds of half a minute that begin on a bare fifth and fill from below.

- **Paris, corrected** (the composition study's version 4). Chords hold only what the low and inner notes play, a part
  changes where its round comes home, and the tune keeps to one scale. James: "much better; some moments are quite good".
  James asked for less reverb, so its room went from 5.7 s to 3.2 s, which is also nearer to how fast the recording fades.

`nudge.py` makes small bounded corrections (room, one tone, balance) that both judges together prefer.

`heard.py` scores only what James has pointed out by ear: how many notes begin, how fast and how loud, register,
steps, swells, jumps in loudness, a low end that hits, clicks and roughness. It says in words what is furthest off,
so read it first when a song sounds wrong. Furthest off on December 28: Atrus' Theme (too few notes), Catherine (James
likes it, so leave it), and Paris (too many notes at once).

Checks: `score.py` (one judge, used for tuning), `second.py` (another; no setting was fitted to it, but since build 48 it
has been used to choose between versions of a song, so its gains since then count for less), `strikes.py` (how many
notes begin, how fast, how loud), `long.py` (loudness over minutes, roughness, clicks), `breath.py`.
None of them hears. James does.

### Builds 68 to 71 (Dec 28, late)

- **Fades.** Held layers in All Farewells and Our Lord Debussy are pads now: a note two chords share sounds on, only the others move, each under the end of its old note. The shared swell went from 18 and 13 dB to 7.5 and 5, and the bass takes hardly any part in it. Drones overlap at a change of chord everywhere, and a bass that the next chord also stands on lies on.
- **Chords.** `tools/sound/chroma.py` compares the notes a song holds with its recording's. All 32 agree in which notes, so what sounded wrong was their order and pace: chords of 1.5 to 3 seconds were the reader's, not the record's. Fixed so far in All Farewells, Our Lord Debussy and Sometimes.
- **Piano.** Voicing the samples had lifted the old recording's hiss between the overtones (now gated in `felt.py`), the damper sound had a pitch and was heard as beeps (now far quieter), low notes were spread too wide.
- **Patterns** (`hand.ts`). The figure used to be drawn once and kept for the whole song. Now one thing about it changes at a time and it comes home with the chords; it keeps its pace under a short chord instead of rushing. `tools/sound/again.py` measures how much comes back within a minute: Ballade 71% to 52%, For Steven 29 to 17, Taco 35 to 25.
- **Drums** with a `tone` are a skin struck by hand. The noise of the old drum rang on for a quarter of a second, a real slap is over in 60 ms.
- **Wandering** keeps home's key and visits only places that `land/alike.ts` finds close.

### Builds 81 and 82 (Dec 29)

- **Paris's opening.** The record begins with a tune alone: quick notes that fall into a long one, a breath, and again, for under 50 seconds, with no bass. Ours came once a second for 80 seconds over struck low notes; half of its harmonies had been read from the record's silence. `unaccompanied()` in tune.ts composes four phrases (said, answered, said higher, brought home), new for every evening. Judge 1 likes it less (-28 against -16), because the record's room rumble is no longer hidden by our bass notes; judge 2 is unchanged.
- **A hand shows the whole chord** (`hand.ts`). Its figure picked the nearest chord note for each finger, so Ballade's home chord often came without its third and with the same note struck twice. Every note of the chord now gets its turn before one comes back.
- **Held notes under changing chords only where the record has them.** All Farewells had come to stand on one bass note 70% of the time (record about a third). It goes round its four basses again. Share of changes over a low note that stays, record / Dec 28 before the change / now: All Farewells 30 / 26 / 7%, Our Lord Debussy 33 / 45 / 30%, Sometimes 0 / 32 / 1%, Ballade 45 / 46 / 40%. (A first version of the count compared whole pictures and took a chord of nothing but overtones of its bass for a change; it said 22 and 45% for Ballade. It now asks for a note that is clearly there on one side and gone on the other.) `tools/sound/pedal.py` measures sound, `held-bass.ts` counts the written harmonies.
- **Worlds of the listener's own.** `KIND` gives every instrument its own slider (`SINGLE_VOICES` in worlds.ts). `FAMILY` and the old family sliders stay for worlds saved earlier, which sound exactly as before (20,000 random ones compared). `mode` recolours a stop's chords, `walk` slows them or puts them over one low note. Both are 'song' unless somebody picks something else.

## Round 87: the faults every song shared

Heard in build 86 and traced to shared causes. Measured, not listened to.

- **Held notes hold still.** Tones made from recordings were bands of noise with random phases, so a single note swung by up to 16 dB about once a second. `steady()` in `tables.ts` gathers each overtone into one line and leaves only a trace of the band.
- **Drums without clicks.** The place a drum is struck is now chosen once for each stroke, not again every block. A drum with several beats to the bar plays one figure for eight bars.
- **Chords that are heard.** A held part now prefers a note the new chord brings, and a note the new chord lacks is gone within about two seconds. The same chord written twice in a row is one long chord. A bass that steps under held notes is `figure` on the chord, not three chords.
- **A deep bass that rests.** `budget: { share, stay }` on a bass layer is an upper limit, taken from the recording with `tools/sound/deep.py`. Songs without a bass get none.
- **No added noise.** All noise layers and tape hiss are out, apart from a quiet wind in the two caves.

Catherine's Theme and Moiety Caves play the same notes as before.

## Songs as phrases

A song with an entry in `src/audio/arcs.json` no longer walks through fixed parts. `core/arc.ts` writes a chain of phrases that build, arrive, hold, let go and rest, and one line from 0 to 1 that everything follows: who plays, how many notes, how high, how bright, and last and least how loud. Lengths and heights were measured in the recordings; no notes are stored. Catherine's Theme and Moiety Caves have no entry and play as before.

- **Volume moves least.** When few are playing, those few make up for most of what is missing (`DEPTH`), so a quiet phrase is thin and not faint.
- **A steady pulse stays steady.** `pulse` and `run` parts keep their pace through a phrase and only get stronger.
- **Struck notes must be heard.** `tools/sound/masked.py` measures them note by note against what is held in the same range. An average over the whole song said Symphonie's piano was loud enough when it was covered.
- **Short visits begin at a middling height**, or every change of place would be a drop in volume.
- **The piano** is the Osiris grand (CC0), chosen by James among four without knowing which was which.

## What may be held, and for how long (December 29, evening)

James heard "a whine, brutal and constant" in B flat major between Hi Energy Proton Accelerator and Death Shall Have No Dominion.
It was Proton's glass: heard in an eighth of that song, but given its loudest level for all of it by the song's plan, and holding
chords with three or four neighbouring semitones. One piercing tone stood out for 90% of the time there, against 21% in the pleasant
place nearby. Eleven of 128 places checked were over 60%, around Proton and Don't Blow It. Now none is (the spot itself: 32%).

- Held notes don't lie a semitone or a minor ninth against each other (`smooth` in `core/conductor.ts`); a voice with nowhere to go waits.
  `rub: true` on a layer switches it off (Catherine's Theme, which is as it was, note for note, like Moiety Caves).
- High bare tones (glass, saw, synth, organ, reed) get one breath in a long chord, not all of it (`glint`).
- Where the bass stays on one note, held voices above leave that note to it (`above`).
- Proton's clusters became two chords after each other, over the B flat that lies under the recording.
- A clarinet turned up is one player with `breaths`: a phrase of a few notes, then 8 to 25 seconds of rest. It sounds for about 35%
  of the time, where it used to sound for all of it.
- Checks: `tools/sound/place.ts` plays any spot of the map, `pierce.py` measures the piercing tone, `rubs.py` counts held notes that rub.

Measured, not heard.

## Between songs, theory writes the chords (December 30, 2026)

James asked what his other app, vesper, does better, and heard "really quick, odd chord changes" in Tape Clarinet. Up to build 109 a
place between songs drew its chords from both songs' lists in turn. Two lists mixed have no direction. Vesper blends the *rules* for
making chords, and each chord there has a job. Synth now does that too, with rules read from the songs. **A song by itself keeps its own
chords, note for note.** Only Don't Bother changed: its horn tune had been read as chords, so it moved every few seconds where the
recording stands still.

- **Who writes:** `core/harmonist.ts`, pure and without a clock. It searches several chords ahead (home, away, leaning, arriving), in
  phrases that follow the same line as everything else (`arc.ts`). It never leaves the key.
- **What the songs give:** `habits.json`, made by `tools/sound/habits.py`: how long a chord stays, how often the bass stands on each step of
  the scale, how it moves, and the song's own chords. A place between songs weighs these. No notes of a tune are in there.
- **A direction:** an opening phrase, an answer that begins the same and ends elsewhere, and every third round a while around another step of the key.
  No chord is under 4.6 s, or over 16 s unless it is home.
- **The bass is announced:** a short step leads into a new bass note when it moves far. Some thirds arrive late, from a note held over.
- **A change of key is a chord:** the last one before it leans into the new home where there is time for it.
- **One band:** `band()` in `core/conductor.ts` allows one pianist, two patterns at most and one clock. One part has the tune at a time and the others keep off it.
- **Calmer:** a place between songs breathes at most 7 dB deep (`CALMER`), and its line doesn't fall below 0.28 (`LOWEST` in `route.ts`). A tune stands at most 4 dB above the held parts (`ABOVE`), so its rests leave no hole.

Measured, not heard, over 48 places with 20 seeds of 20 minutes each (`tools/sound/harmonies.ts`, then `harmonies.py`). Vesper is its own
eight worlds, run through the same measure.

| | Up to build 109 | Vesper | Now |
| --- | --- | --- | --- |
| Time in chords shorter than 5 s | 13% | 0% | 1% |
| Time with a note outside the key | 17% | 12% | 0% |
| Going to a chord and straight back | 24% | 3% | 1% |
| Stretches of four chords not heard before | 38% | 15% | 87% |
| Different openings over 20 seeds | 42% | 34% | 95% |
| Kinds of chord in a place | 11.8 | 8.7 | 15.8 |
| Chords with notes a semitone apart | 43% | 44% | 2% |
| Voices' average step, in semitones | 0.60 | 0.71 | 0.74 |
| Volume from its quietest to its loudest (5th to 95th percentile), 2 to 4 minutes a place | 10.3 dB | 17.4 dB | 9.0 dB |
| Largest usual change within 5 s (95th percentile) | 5.4 dB | 8.9 dB | 4.6 dB |

Volume is from 22 of the 24 named places and seven of vesper's worlds. Look at short visits too: a route of three stops of a minute showed a
chord of 77 s and a hole of 15 dB that four minutes in one place had hidden.

**To go back:** `BETWEEN.theory = false` in `core/conductor.ts` gives the blends of build 109 again, chord for chord (checked for 48 places).
`THEORY=0` does the same for `tools/sound/place.ts`.
