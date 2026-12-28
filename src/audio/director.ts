/**
 * Decides where the music is: inside one song, between two, or wandering through a session.
 * Pure bookkeeping over time, so it can be tested without a browser.
 */
import { blend, momentOf, type Moment } from './core/conductor';
import { getSongStudyById, songById, type SongStudyDef } from './studies';
import type { SessionArcChapter, SessionScope, WorldDef } from './types';
import { buildSessionMetaArc, getWorldById } from './worlds';

/** Seconds a movement of a world lasts, and how long the glide into the next one takes. */
const MOVEMENT = 210;
const GLIDE = 19;

export class Director {
  study: SongStudyDef | null = null;
  scene = 0;
  sceneAge = 0;
  /** Another song to lean toward, 0..1. */
  toward: { study: SongStudyDef; amount: number } | null = null;

  world: WorldDef;
  recipe = 0;
  nextRecipe = 1;
  age = 0;
  chapterAge = 0;
  arc: SessionArcChapter[] = [];
  scope: SessionScope = 'nearby';
  speed = 1;
  drift = true;
  private clock = 0;

  constructor(worldId: string, private readonly rnd: () => number = Math.random) {
    this.world = getWorldById(worldId);
    this.plan();
  }

  plan(): void {
    const head = this.arc[0]?.worldId === this.world.id ? this.arc[0] : null;
    const fresh = buildSessionMetaArc(this.world.id, this.scope, 5, this.rnd);
    this.arc = head ? [head, ...fresh.slice(1)] : fresh;
  }

  selectWorld(id: string, recipe = 0): void {
    this.study = null;
    this.toward = null;
    this.world = getWorldById(id);
    this.recipe = recipe % this.world.recipes.length;
    this.nextRecipe = (this.recipe + 1) % this.world.recipes.length;
    this.age = 0;
    this.chapterAge = 0;
    this.arc = [];
    this.plan();
  }
  selectStudy(id: string | null): void {
    this.study = id ? getSongStudyById(id) : null;
    this.toward = null;
    this.scene = 0;
    this.sceneAge = 0;
  }
  lean(id: string | null, amount: number): void {
    const s = id ? getSongStudyById(id) : null;
    this.toward = s && this.study && s.id !== this.study.id ? { study: s, amount: Math.max(0, Math.min(1, amount)) } : null;
  }
  jumpScene(i: number): void {
    if (!this.study) return;
    this.scene = Math.max(0, Math.min(this.study.sections.length - 1, i));
    this.sceneAge = 0;
  }
  jumpChapter(i: number): boolean {
    if (i <= 0 || i >= this.arc.length) return false;
    this.arc = this.arc.slice(i);
    this.enter(this.arc[0]);
    return true;
  }
  private enter(c: SessionArcChapter): void {
    this.world = getWorldById(c.worldId);
    this.recipe = Math.floor(this.rnd() * this.world.recipes.length);
    this.nextRecipe = (this.recipe + 1) % this.world.recipes.length;
    this.age = 0;
    this.chapterAge = 0;
    const more = buildSessionMetaArc(this.arc[this.arc.length - 1].worldId, this.scope, 6 - this.arc.length + 1, this.rnd).slice(1);
    this.arc = [...this.arc, ...more].slice(0, 5);
  }

  /** How far the glide into the next movement has come, 0..1. */
  get progress(): number { return Math.max(0, Math.min(1, (this.age - (MOVEMENT - GLIDE)) / GLIDE)); }

  /**
   * Moves time on. Returns how long the glide to the new moment should take, or 0 when
   * nothing has to change yet.
   */
  tick(sec: number): number {
    const s = sec * this.speed;
    const turn = Math.floor(this.clock / 80);
    this.clock += s;
    if (this.study) {
      this.sceneAge += s;
      const n = this.study.sections.length;
      if (this.sceneAge < this.study.sections[this.scene].sec) return 0;
      this.sceneAge = 0;
      if (this.scene < n - 1) this.scene++;
      else if (n > 2) this.scene = 1 + Math.floor(this.rnd() * (n - 2)); // round again, never back to the bare opening
      else this.scene = (this.scene + 1) % n;
      return 3.5;
    }
    const before = this.progress;
    this.age += s;
    this.chapterAge += s;
    if (this.drift && this.age >= MOVEMENT) {
      this.recipe = this.nextRecipe;
      const n = this.world.recipes.length;
      this.nextRecipe = (this.recipe + 1 + (n > 2 && this.rnd() < 0.4 ? 1 : 0)) % n;
      this.age = 0;
    } else if (!this.drift) this.age = Math.min(this.age, MOVEMENT - GLIDE);
    if (this.chapterAge > this.arc[0].durationMin * 60 && this.arc.length > 1) {
      const last = this.world.id;
      this.arc = this.arc.slice(1);
      this.enter(this.arc[0]);
      if (this.world.id !== last) return 11 / Math.max(1, this.speed / 2);
    }
    if (Math.floor(this.clock / 80) !== turn) return 4.5;
    return Math.floor(this.progress * 12) !== Math.floor(before * 12) ? 2 : 0;
  }

  /** The songs in play and their weights. */
  mix(): Record<string, number> {
    if (this.study) {
      const out: Record<string, number> = { [this.study.song.id]: 1 - (this.toward?.amount ?? 0) };
      if (this.toward) out[this.toward.study.song.id] = this.toward.amount;
      return out;
    }
    const out: Record<string, number> = {};
    const p = this.drift ? this.progress * this.progress * (3 - 2 * this.progress) : 0;
    for (const [r, w] of [[this.recipe, 1 - p], [this.nextRecipe, p]] as const) {
      if (w > 0.01) for (const [id, v] of Object.entries(this.world.recipes[r].blend)) out[id] = (out[id] ?? 0) + v * w;
    }
    return out;
  }

  moment(): Moment {
    const mix = Object.entries(this.mix()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const moments = mix.map(([id], i) => {
      const song = songById(id);
      const n = song.scenes.length;
      let scene = this.study?.song.id === id ? this.scene : 0;
      if (this.study && this.study.song.id !== id) scene = Math.min(n - 1, Math.round((this.scene / Math.max(1, this.study.sections.length - 1)) * (n - 1)));
      if (!this.study) scene = n > 1 ? 1 + ((Math.floor(this.clock / 80) + i) % (n - 1)) : 0;
      return momentOf(song, scene);
    });
    return blend(moments, mix.map((m) => m[1]));
  }
}
