/**
 * The songs the instrument has studied. Each one is a set of layers, harmonies and a room that
 * were tuned by measurement (docs/SOUND_PLAN.md). The notes played are always new.
 */
import type { Song } from './core/model';
import { keyName } from './naming';
import data from './songs.json';
import arcs from './arcs.json';
import type { Arc } from './core/arc';

export interface StudySection {
  name: string;
  sec: number;
}

export interface SongStudyDef {
  id: string;
  title: string;
  artist: string;
  album: string;
  accent: string;
  /** What the piece is made of, in a sentence or two. */
  about: string;
  key: string;
  song: Song;
  sections: StudySection[];
}

const SONGS = new Map((data as unknown as Song[]).map((s) => [s.id, s]));
/** Songs that were taken out, and the one that stands in for each in what people saved earlier. */
const RETIRED: Record<string, string> = { 'bless-morning': 'pei' };
/** A mix from an earlier version, with only songs that are still here. */
export function currentMix(mix: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, w] of Object.entries(mix)) { const now = RETIRED[id.replace(/^study-/, '')] ?? id; out[now] = (out[now] ?? 0) + w; }
  return out;
}
export const songById = (id: string): Song => {
  const s = SONGS.get(RETIRED[id] ?? id);
  if (!s) throw new Error(`no song ${id}`);
  return s;
};

/** What a phrase is for, in a word. */
const AIMS = { rest: 'Resting', build: 'Building', hold: 'Holding', high: 'High', release: 'Letting go' };
/** The parts of a song as they are played: the phrases of its plan, or its fixed parts. */
const partsOf = (s: Song): StudySection[] => {
  const arc = (arcs as unknown as Record<string, Arc | undefined>)[s.id];
  const names = arc?.steps.map((p) => (p.arrive ? 'Arriving' : AIMS[p.aim])) ?? [];
  return arc ? arc.steps.map((p, k) => { const again = names.slice(0, k).filter((n) => n === names[k]).length; return { name: again ? `${names[k]} ${again + 1}` : names[k], sec: p.sec }; }) : s.scenes.map((c) => ({ name: c.name, sec: c.exact ? c.dur : Math.max(40, Math.min(150, c.dur)) }));
};

const study = (id: string, song: string, title: string, artist: string, album: string, accent: string, about: string): SongStudyDef => {
  const s = songById(song);
  const { tonic, scale } = s.harmony;
  return {
    id, title, artist, album, accent, about, song: s, key: keyName(tonic, scale.map((n) => (n + tonic) % 12)),
    sections: partsOf(s),
  };
};

export const SONG_STUDIES: SongStudyDef[] = [
  study("study-first-sleep", "first-sleep", "First Sleep", "Cliff Martinez", "Solaris", "#7fc8d6",
    "A steelpan pulse holds the same two notes while only the bass underneath steps from place to place. Strings and glassy highs come and go above it."),
  study("study-atomos", "atomos", "Atomos I", "A Winged Victory for the Sullen", "Atomos", "#d6b376",
    "Organ, reeds and strings change one note at a time over a very slow bass. Piano arrives late and low."),
  study("study-atomos-v", "atomos-v", "Atomos V", "A Winged Victory for the Sullen", "Atomos", "#dfb97e",
    "A still reed chord with gently falling inner notes. Wide strings enter, then a deep bass that rocks between two notes."),
  study("study-all-farewells", "all-farewells", "All Farewells Are Sudden", "A Winged Victory for the Sullen", "A Winged Victory for the Sullen", "#c9a977",
    "Strings and horn breathe in and out about every nine seconds over a deep floor, almost to silence. Later a piano sets a chord on each swell."),
  study("study-lord-debussy", "lord-debussy", "Our Lord Debussy", "A Winged Victory for the Sullen", "The Undivided Five", "#d8be89",
    "Slow piano notes and bass, one every second and a half, with strings that rise behind them."),
  study("study-symphonie-pathetique", "symphonie-pathetique", "A Symphonie Pathetique", "A Winged Victory for the Sullen", "A Winged Victory for the Sullen", "#c9ad78",
    "A slow piano chord every five seconds, a single note after it, over one low E flat held almost throughout. Strings gather behind."),
  study("study-dont-bother", "dont-bother", "Don't Bother They're Here", "Stars of the Lid", "And Their Refinement of the Decline", "#c8a66a",
    "Horn and string swells about eight seconds long, warm and low, overlapping so there is never a gap."),
  study("study-broken-harbors", "broken-harbors", "Broken Harbors", "Stars of the Lid", "The Tired Sounds of Stars of the Lid", "#bfa06b",
    "Long, warm swells around one home chord, very wide apart in time."),
  study("study-dont-blow-it", "dont-blow-it", "Don't Blow It", "Cliff Martinez", "Solaris", "#6cc8dc",
    "The same kind of fixed steelpan pulse as First Sleep, thinner and darker, over a sub bass that walks three steps and starts again."),
  study("study-everybody-wants", "puppet", "Maybe You're My Puppet", "Cliff Martinez", "Solaris", "#6fa9c4",
    "Quicker steelpan and bell patterns that shift against each other over a held bass, in a wide echoing space."),
  study("study-death-dominion", "death-dominion", "Death Shall Have No Dominion", "Cliff Martinez", "Solaris", "#73b2cc",
    "Low strings hold one note while a wide, trembling band of high strings swells and falls."),
  study("study-proton-accel", "proton-accel", "Hi Energy Proton Accelerator", "Cliff Martinez", "Solaris", "#8cd6e6",
    "Bright, dense block chords that barely move for half a minute at a time, then near silence, then low strings."),
  study("study-wear-seatbelt", "wear-seatbelt", "Wear Your Seatbelt", "Cliff Martinez", "Solaris", "#64bed4",
    "A tight steelpan pulse on two notes over a slow three-step bass, with glass and violins opening late."),
  study("study-impermanence", "impermanence", "Impermanence", "Joep Beving", "Prehension", "#e6d5b8",
    "An unbroken piano ripple with its own long wash, changing harmony underneath almost unnoticed."),
  study("study-midwayer", "midwayer", "Midwayer", "Joep Beving", "Solipsism", "#e2cfb0",
    "Dark felt piano: a rolling left hand and a sparse, newly made line above it."),
  study("study-paris", "paris", "Paris s'enflamme", "Joep Beving", "Henosis", "#d8bc9b",
    "Restless piano figures that thicken over five minutes, then fall away."),
  study("study-noumenon", "noumenon", "Noumenon", "Joep Beving", "Hermetism", "#c2b0d8",
    "Piano chords repeated at a slow, steady beat, with organ and strings held behind them."),
  study("study-dervish", "dervish", "Dervish", "Joep Beving", "Hermetism", "#e0c9a3",
    "Slow, dark piano with a lot of air between the notes. The bass and the line answer each other."),
  study("study-for-steven", "for-steven", "For Steven", "Joep Beving", "Hermetism", "#dec59e",
    "Close, soft piano that moves in small steps around one note and grows fuller near the end."),
  study("study-catherine", "catherine", "Catherine's Theme", "Robyn Miller", "Riven Soundtrack", "#8c9fc4",
    "One plain synth: a low held note, then a few more above it, all beating slowly against each other."),
  study("study-atrus-theme", "atrus-theme", "Atrus' Theme", "Robyn Miller", "Riven Soundtrack", "#7a94bd",
    "A low synth note struck again every few seconds, a trembling pad, quick wandering notes and soft drums far back."),
  study("study-gateroom", "gateroom", "Gateroom", "Robyn Miller", "Riven Soundtrack", "#7189b5",
    "Two humming notes held in the middle, thuds in pairs, a wooden rattle that climbs, a sliding pipe and falling wind."),
  study("study-moiety-caves", "moiety-caves", "Moiety Caves", "Robyn Miller", "Riven Soundtrack", "#6c92a8",
    "Pipes slide in one by one, then a throbbing bass and rattling wood arrive and sink away again, in waves of about twenty seconds."),
  study("study-gehn-speaks", "gehn-speaks", "Gehn Speaks", "Robyn Miller", "Riven Soundtrack", "#8d85a8",
    "A deep note that throbs about once a second under bell tones and a voice that slides down, with far-off thuds."),
  study("study-taco-de-macque", "taco-de-macque", "Taco DE Macque", "The Dead Texan", "The Dead Texan", "#c99b7a",
    "Block piano chords over tape noise and a low rumble, with strings swelling through the middle."),
  study("study-aegina-airlines", "aegina-airlines", "Aegina Airlines", "The Dead Texan", "The Dead Texan", "#d49d7d",
    "Almost mono: worn piano chords about every five seconds, with low noise rolling past like a sea."),
  study("study-ballade-alain", "ballade-alain", "La Ballade D'alain Georges", "The Dead Texan", "The Dead Texan", "#c48d7a",
    "A piano pattern that comes round every five and a half seconds while strings swell slowly through it."),
  study("study-sometimes", "sometimes", "Sometimes", "Goldmund", "Sometimes", "#e2cba5",
    "Two soft piano chords, a breath, and round again. A bass joins half way."),
  study("study-caden-cotard", "caden-cotard", "Caden Cotard", "Greg Haines", "Where We Were", "#b6a3d1",
    "A single low pedal for minutes, then a bass that climbs step by step under growing strings, organ and noise."),
  study("study-bridgets-theme", "bridgets-theme", "Bridget's Theme", "Adam Wiltzie", "Salero / Travels in Constants", "#c9a68a",
    "Wide layered strings over a bass that changes every few seconds. Very little attack anywhere."),
  study("study-shade-wings", "shade-wings", "They Will Shade Us With Their Wings", "Max Richter", "Songs from Before", "#a9b6cf",
    "A bass scale that descends without end under a fast piano and harp shimmer."),
  study("study-pei", "pei", "Pei", "Hammock", "Columbus", "#9dbbd4",
    "Strings held in wide, bright chords that lean on two or three harmonies, with a low bowed note under them that comes and goes."),
];

export function getSongStudyById(id: string): SongStudyDef | null {
  return SONG_STUDIES.find((s) => s.id === id) ?? null;
}

/** The study made from a song, by song id. */
export const studyOf = (song: string): SongStudyDef => SONG_STUDIES.find((s) => s.song.id === song) ?? SONG_STUDIES[0];
