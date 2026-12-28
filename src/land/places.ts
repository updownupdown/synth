/**
 * Where everything lies on the map, and what any spot on it sounds and looks like.
 * World positions are the approved design's. Songs were laid out around the worlds that use them,
 * so a world's first movement, which is a blend of songs, comes out where the world's name stands.
 */
import { keyName, pitchName, usesSharps } from '../audio/naming';
import { SONG_STUDIES, songById, type SongStudyDef } from '../audio/studies';
import type { RecipeDef, SynthParams, WorldDef } from '../audio/types';
import { WORLDS } from '../audio/worlds';

export type Point = [number, number];

const HOME: Record<string, Point> = {
  'cathedral-strings': [503, 411], 'orbital-steelpan': [514, 135], 'midnight-felt': [110, 417], 'tape-clarinet': [351, 272],
  'sunlit-memory': [153, 209], 'shadowed-vault': [716, 408], 'minimalist-organ': [607, 589], 'dusty-salon': [307, 486],
};
const SONG_AT: Record<string, Point> = {
  'first-sleep': [482, 104], 'dont-blow-it': [569, 158], 'wear-seatbelt': [431, 168], puppet: [580, 222], 'death-dominion': [415, 366],
  'proton-accel': [500, 229], atomos: [462, 380], 'atomos-v': [447, 480], 'all-farewells': [410, 422], 'lord-debussy': [556, 440],
  'symphonie-pathetique': [606, 494], 'dont-bother': [404, 292], 'broken-harbors': [768, 378], impermanence: [214, 384], midwayer: [178, 344],
  paris: [320, 380], noumenon: [548, 584], dervish: [70, 446], 'for-steven': [300, 240], catherine: [668, 446], 'atrus-theme': [738, 470],
  gateroom: [646, 344], 'moiety-caves': [708, 304], 'gehn-speaks': [668, 388], 'taco-de-macque': [348, 514], 'aegina-airlines': [252, 454],
  'ballade-alain': [326, 434], sometimes: [168, 408], 'caden-cotard': [565, 646], 'bridgets-theme': [488, 454], 'shade-wings': [664, 564],
  pei: [216, 186], 'bless-morning': [106, 180],
};

export interface SongSpot { study: SongStudyDef; x: number; y: number }
export interface MoveSpot { world: WorldDef; recipe: RecipeDef; index: number; x: number; y: number }
export interface WorldSpot { world: WorldDef; x: number; y: number }

export const WORLD_SPOTS: WorldSpot[] = WORLDS.map((world) => ({ world, x: HOME[world.id][0], y: HOME[world.id][1] }));
export const SONG_SPOTS: SongSpot[] = SONG_STUDIES.map((study, i) => {
  const [x, y] = SONG_AT[study.song.id] ?? [60 + i * 21, 690];
  return { study, x, y };
});
const songSpot = (id: string): SongSpot => SONG_SPOTS.find((s) => s.study.song.id === id)!;
export const MOVE_SPOTS: MoveSpot[] = WORLDS.flatMap((world) => world.recipes.map((recipe, index) => {
  const [hx, hy] = HOME[world.id];
  if (index === 0) return { world, recipe, index, x: hx, y: hy };
  let x = 0, y = 0, s = 0;
  for (const [id, w] of Object.entries(recipe.blend)) { const p = songSpot(id); x += w * p.x; y += w * p.y; s += w; }
  // between its songs, drawn toward its world so it still belongs there
  return { world, recipe, index, x: Math.round((x / s) * 0.45 + hx * 0.55), y: Math.round((y / s) * 0.45 + hy * 0.55) };
}));

const dist = (x: number, y: number, p: { x: number; y: number }): number => Math.hypot(p.x - x, p.y - y);

// ---- what it sounds like

export interface Blend { mix: Record<string, number>; with: Partial<SynthParams> }
const EXACT = 9;

/** The songs a spot lies between and their weights, plus the sliders that belong to it. */
export function blendAt(x: number, y: number): Blend {
  const on = SONG_SPOTS.find((s) => dist(x, y, s) < EXACT);
  if (on) return { mix: { [on.study.song.id]: 1 }, with: {} };
  const pts = [
    ...SONG_SPOTS.map((s) => ({ d: dist(x, y, s), blend: { [s.study.song.id]: 1 } as Record<string, number>, extra: undefined as Partial<SynthParams> | undefined })),
    ...MOVE_SPOTS.map((m) => ({ d: dist(x, y, m), blend: m.recipe.blend, extra: m.recipe.with })),
  ].map((p) => ({ ...p, w: 1 / Math.pow(p.d * p.d + 80, 1.6) }));
  const total = pts.reduce((s, p) => s + p.w, 0);
  const all: Record<string, number> = {};
  const extra: Partial<SynthParams> = {};
  for (const p of pts) {
    const w = p.w / total;
    for (const [id, v] of Object.entries(p.blend)) all[id] = (all[id] ?? 0) + v * w;
    if (p.extra && w > 0.12) for (const [k, v] of Object.entries(p.extra)) if (typeof v === 'number') Object.assign(extra, { [k]: Math.round(v * Math.min(1, w * 1.6) * 100) / 100 });
  }
  const top = Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 4).filter((e, _, l) => e[1] > l[0][1] * 0.08);
  const sum = top.reduce((s, e) => s + e[1], 0);
  return { mix: Object.fromEntries(top.map(([id, v]) => [id, Math.round((v / sum) * 1000) / 1000])), with: extra };
}

/** The songs nearest in sound, closest first. */
export const songsAt = (x: number, y: number): SongStudyDef[] => Object.entries(blendAt(x, y).mix).sort((a, b) => b[1] - a[1]).map(([id]) => songSpot(id).study);

interface Key { tonic: number; scale: number[]; label: string }
/** The key a spot is in: the one of its strongest song, as in core/conductor.ts. */
export function keyAt(x: number, y: number): Key {
  const { harmony } = songById(songsAt(x, y)[0].song.id);
  const scale = harmony.scale.map((n) => (n + harmony.tonic) % 12);
  return { tonic: harmony.tonic, scale, label: keyName(harmony.tonic, scale) };
}
/** Which notes change on the way from one key to another, such as "E to E♭". */
export function keyChange(a: Key, b: Key): string {
  const out = a.scale.filter((n) => !b.scale.includes(n)), into = b.scale.filter((n) => !a.scale.includes(n));
  if (!out.length && !into.length) return 'same notes';
  if (out.length > 3) return b.label;
  const sa = usesSharps(a.tonic, a.scale), sb = usesSharps(b.tonic, b.scale);
  return out.map((n) => {
    const m = into.reduce((p, q) => (Math.abs(((q - n + 18) % 12) - 6) < Math.abs(((p - n + 18) % 12) - 6) ? q : p), into[0]);
    return m === undefined ? '' : `${pitchName(n, sa)} to ${pitchName(m, sb)}`;
  }).filter(Boolean).join(', ') || b.label;
}

// ---- what it looks like

/** How much of each world there is at a spot. Sums to 1. */
export function biomeAt(x: number, y: number): number[] {
  const f = WORLD_SPOTS.map((w) => 1 / Math.pow((w.x - x) ** 2 + (w.y - y) ** 2 + 1600, 2.2));
  const s = f.reduce((a, b) => a + b, 0);
  return f.map((v) => v / s);
}

export interface Place { title: string; sub: string; kind: 'song' | 'movement' | 'world' | 'between'; world: WorldDef; study?: SongStudyDef; move?: MoveSpot }

/** What to call a spot. */
export function placeAt(x: number, y: number): Place {
  const rank = biomeAt(x, y).map((v, i) => ({ v, world: WORLDS[i] })).sort((a, b) => b.v - a.v);
  const world = rank[0].world;
  const song = SONG_SPOTS.find((s) => dist(x, y, s) < EXACT);
  if (song) return { title: song.study.title, sub: song.study.artist, kind: 'song', world, study: song.study };
  const move = MOVE_SPOTS.find((m) => dist(x, y, m) < EXACT);
  if (move) return move.index === 0 ? { title: move.world.name, sub: move.world.subtitle, kind: 'world', world: move.world, move } : { title: move.recipe.name, sub: move.world.name, kind: 'movement', world: move.world, move };
  if (rank[0].v > 0.8) return { title: world.name, sub: '', kind: 'between', world };
  return { title: world.name, sub: `Mixed with ${rank[1].world.name}`, kind: 'between', world };
}

/** Sky top, sky low, four ridges from far to near, light. */
const PALETTES: Record<string, string[]> = {
  'cathedral-strings': ['#2a2740', '#cf9160', '#96685a', '#6a4a50', '#423444', '#1f1a29', '#fff0d4'],
  'orbital-steelpan': ['#04141e', '#35889a', '#2a6b7c', '#1b4f5f', '#103540', '#051820', '#dff7fb'],
  'midnight-felt': ['#101527', '#545e87', '#444e77', '#303859', '#1f253e', '#0e111f', '#ffd9a0'],
  'tape-clarinet': ['#13313a', '#92b8a4', '#679788', '#426f6c', '#264b4e', '#102a2f', '#f8f6da'],
  'sunlit-memory': ['#4d334f', '#eba271', '#bc745c', '#89514f', '#57373f', '#2a1d2b', '#ffe6bd'],
  'shadowed-vault': ['#110f1d', '#544d82', '#443e6c', '#2f2b4f', '#1d1a37', '#0c0b18', '#c3cdfb'],
  'minimalist-organ': ['#211834', '#9178b8', '#715b98', '#504271', '#342d4d', '#161225', '#eee0ff'],
  'dusty-salon': ['#312122', '#c68d69', '#9a6650', '#6e483f', '#46302f', '#201719', '#ffe3b8'],
};
const RGB = WORLDS.map((w) => PALETTES[w.id].map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16))));
export type Rgb = [number, number, number];
export type Palette = Rgb[];
export const paletteOf = (w: number[]): Palette => [0, 1, 2, 3, 4, 5, 6].map((j) => [0, 1, 2].map((c) => w.reduce((s, v, i) => s + v * RGB[i][j][c], 0)) as Rgb);
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: Rgb, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
