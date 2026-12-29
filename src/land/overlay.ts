/** Other ways to look at the same map: who leads at each place, and what kind of space it sounds in. */
import { momentOf, type Moment } from '../audio/core/conductor';
import { SONG_STUDIES } from '../audio/studies';
import type { IconName } from '../ui/icons';
import { SONG_SPOTS, WORLD_SPOTS } from './places';
import { iconOf, musicOf, nameOf, roomOf, type Room } from './players';

export interface Mark { key: string; title: string; x: number; y: number; world: boolean; icon: IconName; who: string; room: Room }
/** How much of each instrument is heard, 0..1 of the whole. The deep bass and the wind carry, they don't lead. */
function heard(list: Array<{ m: Moment; share: number }>): Map<string, { icon: IconName; power: number }> {
  const out = new Map<string, { icon: IconName; power: number }>();
  let all = 0;
  for (const { m, share } of list) for (const l of m.layers) {
    if (l.role === 'air' || l.inst === 'sub') continue;
    const p = share * 10 ** (l.level / 14), who = nameOf(l), q = out.get(who);
    all += p;
    if (q) q.power += p; else out.set(who, { icon: iconOf(l), power: p });
  }
  for (const q of out.values()) q.power /= all || 1;
  return out;
}
let made: Mark[] | null = null;
export function marks(): Mark[] {
  if (made) return made;
  const songs = SONG_STUDIES.map(({ song }) => { const all = song.scenes.reduce((a, s) => a + s.dur, 0); return heard(song.scenes.map((s, i) => ({ m: momentOf(song, i), share: s.dur / all }))); });
  const worlds = WORLD_SPOTS.map((w) => { const at = musicOf([{ mix: w.world.recipes[0].blend, minutes: 10, cross: 0, seed: 1 }]), l = [20, 90, 200, 320].map((t) => ({ m: at(t), share: 0.25 })); return { l: heard(l), room: roomOf(l[1].m.space) }; });
  // what many songs have says less about one of them than what few have
  const usual = (who: string) => songs.reduce((a, s) => a + (s.get(who)?.power ?? 0), 0) / songs.length;
  const lead = (s: ReturnType<typeof heard>): { who: string; icon: IconName } => { let best = { who: '', icon: 'strings' as IconName }, top = 0; for (const [who, q] of s) { const v = q.power / (usual(who) + 0.12); if (v > top) { top = v; best = { who, icon: q.icon }; } } return best; };
  return (made = [
    ...SONG_SPOTS.map((q, i) => ({ key: q.study.id, title: q.study.title, x: q.x, y: q.y, world: false, ...lead(songs[i]), room: roomOf(q.study.song.space) })),
    ...WORLD_SPOTS.map((w, i) => ({ key: w.world.id, title: w.world.name, x: w.x, y: w.y, world: true, ...lead(worlds[i].l), room: worlds[i].room })),
  ]);
}
