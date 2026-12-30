/**
 * Where everything lies on the map, and what any spot on it sounds and looks like.
 * The positions are computed from what the songs are made of (tools/map/layout.ts), so that neighbours
 * sound alike (alike.ts). Nothing stored may rely on them: a stop keeps the name of its place.
 */
import { momentOf } from '../audio/core/conductor';
import { keyName } from '../audio/naming';
import { written } from '../audio/shape';
import { currentMix, SONG_STUDIES, songById, type SongStudyDef } from '../audio/studies';
import type { RecipeDef, SynthParams, WorldDef } from '../audio/types';
import { WORLDS } from '../audio/worlds';
import layout from './layout.json';
import first from './layout-1.json';
import second from './layout-2.json';

export type Point = [number, number];

/** The part of the map everything lies in. */
export const BOX = { x0: 28, x1: 812, y0: 70, y1: 676 };
/** The layout of the map in use. Spots saved on an older one find their way with `movedSpot`. */
export const MAP = 3;
type Places = Record<string, Point>;
const HOME = layout.worlds as unknown as Places, SONG_AT = layout.songs as unknown as Places, MOVE_AT = layout.moves as unknown as Places;
/** World positions in the order of WORLDS. */
export const HOMES: Point[] = WORLDS.map((w) => HOME[w.id]);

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
  const [x, y] = (index && MOVE_AT[`${world.id}/${recipe.id}`]) || [HOME[world.id][0] + index * 34, HOME[world.id][1]];
  return { world, recipe, index, x, y };
}));

// ---- places with a name

/** A world of the listener's own: songs that give it its harmonies and character, and the sliders set by hand. */
export interface OwnWorld { id: string; name: string; mix: Record<string, number>; set: Partial<SynthParams>; x: number; y: number }
/** The listener's own worlds, kept by the session. They lie on the map like everything else. */
export let OWN_SPOTS: readonly OwnWorld[] = [];
export function setOwn(list: readonly OwnWorld[]): void { OWN_SPOTS = list.map((o) => ({ ...o, mix: currentMix(o.mix) })); } // a song in the mix may have been taken out since

/** Sliders the listener moved at a place and has not saved. The place itself stays as it was made. `at` is its name, or its spot as "x,y". */
export interface Change { at: string; set: Partial<SynthParams> }
/** Kept by the session, one for each changed place. */
export let CHANGES: readonly Change[] = [];
export function setChanges(list: readonly Change[]): void { CHANGES = list; }

const EXACT = 9;
interface Named { at: string; x: number; y: number }
const named = (songs: Array<{ id: string; x: number; y: number }>, moves: Array<{ world: string; id: string; x: number; y: number }>): Named[] => [...songs.map((q) => ({ at: `song:${q.id}`, x: q.x, y: q.y })), ...moves.map((m) => ({ at: `move:${m.world}/${m.id}`, x: m.x, y: m.y }))];
const NAMED = named(SONG_SPOTS.map((q) => ({ id: q.study.song.id, x: q.x, y: q.y })), MOVE_SPOTS.map((m) => ({ world: m.world.id, id: m.recipe.id, x: m.x, y: m.y })));
/** What lies exactly here, by a name that outlasts a new layout of the map. */
export function nameAt(x: number, y: number): string | undefined {
  const own = OWN_SPOTS.find((q) => dist(x, y, q) < EXACT);
  return own ? `own:${own.id}` : NAMED.find((q) => dist(x, y, q) < EXACT)?.at;
}
export function spotOf(at: string): Point | null {
  const q = at.startsWith('own:') ? OWN_SPOTS.find((o) => `own:${o.id}` === at) : NAMED.find((n) => n.at === at);
  return q ? [q.x, q.y] : null;
}
/** A place as changes know it: by name, or by its spot where it has none. */
export const placeKey = (x: number, y: number): string => nameAt(x, y) ?? `${Math.round(x)},${Math.round(y)}`;
/** Where such a place is now, or null when it is gone. */
export function pointOf(at: string): Point | null {
  const m = /^(-?\d+),(-?\d+)$/.exec(at);
  return m ? [Number(m[1]), Number(m[2])] : spotOf(at);
}
export function changeAt(x: number, y: number): Change | undefined {
  if (!CHANGES.length) return undefined;
  const at = placeKey(x, y);
  return CHANGES.find((c) => c.at === at);
}
/** Where a spot of an older layout of the map is now. In the first two, a movement lay between its songs, drawn toward its world. */
export function movedSpot(x: number, y: number, map: number): Point {
  if (map >= MAP) return [x, y];
  const before = map < 2 ? first : second, songs = before.songs as unknown as Places, homes = before.worlds as unknown as Places;
  const old = named(Object.entries(songs).map(([id, p]) => ({ id, x: p[0], y: p[1] })), WORLDS.flatMap((w) => w.recipes.map((q, i) => {
    const parts = Object.entries(q.blend), s = parts.reduce((a, [, v]) => a + v, 0), mean = (k: 0 | 1) => parts.reduce((a, [id, v]) => a + v * (songs[id]?.[k] ?? homes[w.id][k]), 0) / s;
    return { world: w.id, id: q.id, x: i ? Math.round(mean(0) * 0.45 + homes[w.id][0] * 0.55) : homes[w.id][0], y: i ? Math.round(mean(1) * 0.45 + homes[w.id][1] * 0.55) : homes[w.id][1] };
  }))).sort((a, b) => dist(x, y, a) - dist(x, y, b));
  const on = dist(x, y, old[0]) < EXACT ? spotOf(old[0].at) : null;
  if (on) return on;
  // between the same places as before
  let X = 0, Y = 0, W = 0;
  for (const q of old.slice(0, 3)) { const p = spotOf(q.at), w = 1 / (dist(x, y, q) ** 2 + 60); if (p) { X += w * p[0]; Y += w * p[1]; W += w; } }
  return W ? [Math.round(X / W), Math.round(Y / W)] : [x, y];
}

const dist = (x: number, y: number, p: { x: number; y: number }): number => Math.hypot(p.x - x, p.y - y);

// ---- what it sounds like

export interface Blend { mix: Record<string, number>; with: Partial<SynthParams> }
/** How strongly a place reaches over a distance, given squared. Wide enough that neighbours mix. */
export const pull = (d2: number): number => 1 / Math.pow(d2 + 80, 1.6);

/** The songs a spot lies between and their weights, plus the sliders that belong to it. */
export function blendAt(x: number, y: number): Blend {
  const mine = OWN_SPOTS.find((q) => dist(x, y, q) < EXACT);
  if (mine) return { mix: mine.mix, with: mine.set };
  const on = SONG_SPOTS.find((s) => dist(x, y, s) < EXACT);
  if (on) return { mix: { [on.study.song.id]: 1 }, with: {} };
  const pts = [
    ...SONG_SPOTS.map((s) => ({ d: dist(x, y, s), blend: { [s.study.song.id]: 1 } as Record<string, number>, extra: undefined as Partial<SynthParams> | undefined })),
    ...MOVE_SPOTS.map((m) => ({ d: dist(x, y, m), blend: m.recipe.blend, extra: m.recipe.with })),
  ].map((p) => ({ ...p, w: pull(p.d * p.d) }));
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

/** What is heard at a spot: the place as it was made, with the listener's changes over it. */
export function heardAt(x: number, y: number): Blend {
  const b = blendAt(x, y), c = changeAt(x, y);
  return c ? { mix: b.mix, with: { ...b.with, ...c.set } } : b;
}

/** The songs nearest in sound, closest first. */
export const songsAt = (x: number, y: number): SongStudyDef[] => Object.entries(blendAt(x, y).mix).sort((a, b) => b[1] - a[1]).map(([id]) => songSpot(id).study);

interface Key { tonic: number; scale: number[]; label: string }
/** The key a spot is in: the one of its strongest song, as in core/conductor.ts. */
export function keyAt(x: number, y: number): Key {
  const song = songById(songsAt(x, y)[0].song.id), tuned = !!changeAt(x, y) || OWN_SPOTS.some((q) => dist(x, y, q) < EXACT);
  const { harmony } = tuned ? written([{ with: heardAt(x, y).with }])(momentOf(song, 0), 0) : song; // the listener may have chosen another mode
  const scale = harmony.scale.map((n) => (n + harmony.tonic) % 12);
  return { tonic: harmony.tonic, scale, label: keyName(harmony.tonic, scale) };
}

// ---- what it looks like

/** How much of each world there is at a spot. Sums to 1. */
export function biomeAt(x: number, y: number): number[] {
  const f = WORLD_SPOTS.map((w) => 1 / Math.pow((w.x - x) ** 2 + (w.y - y) ** 2 + 1600, 2.2));
  const s = f.reduce((a, b) => a + b, 0);
  return f.map((v) => v / s);
}

export interface Place { title: string; sub: string; kind: 'song' | 'movement' | 'world' | 'between' | 'own'; world: WorldDef; study?: SongStudyDef; move?: MoveSpot; own?: OwnWorld }

/** What to call a spot. */
export function placeAt(x: number, y: number): Place {
  const rank = biomeAt(x, y).map((v, i) => ({ v, world: WORLDS[i] })).sort((a, b) => b.v - a.v);
  const world = rank[0].world;
  const own = OWN_SPOTS.find((q) => dist(x, y, q) < EXACT);
  if (own) return { title: own.name, sub: 'Your own world', kind: 'own', world, own };
  const song = SONG_SPOTS.find((s) => dist(x, y, s) < EXACT);
  if (song) return { title: song.study.title, sub: song.study.artist, kind: 'song', world, study: song.study };
  const move = MOVE_SPOTS.find((m) => dist(x, y, m) < EXACT);
  if (move) return move.index === 0 ? { title: move.world.name, sub: '', kind: 'world', world: move.world, move } : { title: move.recipe.name, sub: move.world.name, kind: 'movement', world: move.world, move };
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
