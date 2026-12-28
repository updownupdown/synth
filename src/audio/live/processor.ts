/// <reference lib="webworker" />
/**
 * The audio thread: writes the music and makes the sound. The page only says where to go
 * next, so nothing here depends on the screen staying awake or on timers.
 */
import { Conductor, perform, type Command, type Moment, type PlannedChord } from '../core/conductor';
import type { Instrument, Role } from '../core/model';
import { BLOCK, SynthCore } from '../core/synth';
import type { SoundTable } from '../core/tables';
import type { Cue, CueSheet } from '../route';

export type ToAudio =
  | { k: 'tables'; inst: Instrument; tables: SoundTable[] }
  | { k: 'aim'; moment: Moment; sec: number; fresh: boolean }
  | { k: 'replan' }
  | { k: 'skip'; id: number }
  | { k: 'gate'; open: boolean; sec: number }
  | { k: 'master'; gain: number }
  /** A journey to follow from route time `t` on. Null stops following. */
  | { k: 'route'; sheet: CueSheet; t: number; evening: PlannedChord[]; end: 'stay' | 'fade' | 'loop'; endAt: number }
  | { k: 'free' }
  /** Stops the messages that only pictures need. */
  | { k: 'quiet'; on: boolean };

/** A note as it is written, a little before it sounds. `t` is in the audio thread's seconds. */
export interface NoteOut { t: number; midi: number; sec: number; vel: number; inst: Instrument; role: Role; id: string; loud: number }
export type FromAudio =
  | { k: 'plan'; now: number; plan: PlannedChord[] }
  | { k: 'notes'; notes: NoteOut[]; all: boolean }
  /** Route time `t` was at audio time `now`. */
  | { k: 'place'; t: number; now: number }
  /** The evening faded out as asked. */
  | { k: 'over' }
  | { k: 'levels'; now: number; levels: Partial<Record<Instrument, number>> };

declare const sampleRate: number;
declare const registerProcessor: (name: string, c: unknown) => void;
declare class AudioWorkletProcessor { readonly port: MessagePort; constructor(options?: unknown); }

const AHEAD = 0.4;
/** Seconds the last fade to silence takes. */
const FADE = 14;

class SynthProcessor extends AudioWorkletProcessor {
  private readonly core = new SynthCore(sampleRate);
  private readonly conductor: Conductor;
  private count = 0;
  private sent = '';
  private running = false;
  private quiet = false;
  private closing = false;
  private sheet: CueSheet | null = null;
  private next = 0;
  /** Audio time at route time zero. */
  private origin = 0;
  /** How much of the last place has been gone round again. */
  private round = 0;
  private evening: PlannedChord[] = [];
  private end: 'stay' | 'fade' | 'loop' = 'stay';
  private endAt = Infinity;
  private recent: NoteOut[] = [];

  constructor(options: { processorOptions: { seed: number } }) {
    super(options);
    this.conductor = new Conductor(options.processorOptions.seed);
    this.port.onmessage = (e: MessageEvent<ToAudio>) => this.take(e.data);
  }

  private take(m: ToAudio): void {
    const { core, conductor } = this;
    switch (m.k) {
      case 'tables': core.setInstrument(m.inst, m.tables); break;
      case 'aim':
        if (m.fresh && this.running) { conductor.restart(core.now + 0.08, 0.3); this.drop(); }
        conductor.aim(m.moment, core.now, this.running ? m.sec : 0.02);
        this.running = true;
        this.write();
        break;
      case 'replan': conductor.rethink(core.now); this.write(); break;
      case 'skip': conductor.skipTo(m.id, core.now + 0.05); this.drop(); this.write(); break;
      case 'gate': core.setGate(m.open, m.sec); if (m.open) this.closing = false; break;
      case 'master': core.setMaster(m.gain, 0.06); break;
      case 'route':
        this.sheet = m.sheet;
        this.evening = m.evening;
        this.end = m.end;
        this.endAt = m.endAt;
        this.begin(m.t);
        break;
      case 'free':
        if (!this.sheet) break;
        this.sheet = null;
        conductor.follow(null, 0, core.now);
        break;
      case 'quiet':
        this.quiet = m.on;
        if (!m.on) {
          this.recent = this.recent.filter((n) => n.t + n.sec > core.now);
          this.levels();
          this.port.postMessage({ k: 'notes', notes: this.recent, all: true } satisfies FromAudio);
          if (this.sheet) this.place();
        }
        break;
    }
  }

  private drop(): void {
    this.recent = [];
    if (!this.quiet) this.port.postMessage({ k: 'notes', notes: [], all: true } satisfies FromAudio);
  }
  private place(): void { this.port.postMessage({ k: 'place', t: this.core.now - this.origin, now: this.core.now } satisfies FromAudio); }
  private levels(): void { this.port.postMessage({ k: 'levels', now: this.core.now, levels: this.core.readLevels() } satisfies FromAudio); }

  /** Follows the route from a time in it. */
  private begin(t: number): void {
    this.origin = this.core.now - t;
    this.round = 0;
    this.next = 0;
    this.conductor.follow(this.evening, this.origin, this.core.now);
    this.follow();
    this.place();
    if (this.running) this.write();
  }

  /** Takes the route's next steps when their time comes. */
  private follow(): void {
    const s = this.sheet;
    if (!s) return;
    let due: Cue | null = null;
    const time = this.core.now - this.origin;
    if (this.end === 'fade' && time > this.endAt - FADE) {
      this.end = 'stay';
      this.core.setGate(false, Math.max(1, this.endAt - time));
      this.closing = true;
    } else if (this.end === 'loop' && time >= this.endAt) {
      this.conductor.aim(s.first, this.core.now, 3);
      this.begin(0);
      return;
    }
    if (this.closing && time >= this.endAt) { this.closing = false; this.port.postMessage({ k: 'over' } satisfies FromAudio); }
    let t = time - this.round;
    for (;;) {
      while (this.next < s.cues.length && s.cues[this.next].at <= t) due = s.cues[this.next++];
      const span = s.loop.to - s.loop.from;
      if (!(span > 0) || t < s.loop.to) break;
      // the last place goes round for as long as anyone listens
      this.round += span;
      t -= span;
      this.next = s.cues.findIndex((c) => c.at > s.loop.from);
      if (this.next < 0) this.next = s.cues.length;
    }
    if (!due) return;
    this.conductor.aim(due.moment, this.core.now, due.sec);
    this.place();
  }

  /** Tells the page which notes were just written. */
  private tell(commands: Command[]): void {
    const { conductor } = this;
    const loudest = conductor.loudest();
    const fresh: NoteOut[] = [];
    for (const c of commands) {
      if (c.k !== 'notes') continue;
      for (const n of c.notes) {
        const l = conductor.layerOn(n.slot);
        if (l && l.role !== 'air') fresh.push({ t: n.t, midi: Math.round(n.midi), sec: n.dur, vel: n.vel, inst: l.inst, role: l.role, id: l.id, loud: Math.min(1, Math.pow(10, (l.level - loudest) / 20)) });
      }
    }
    if (!fresh.length) return;
    this.recent = this.recent.filter((n) => n.t + n.sec > this.core.now).concat(fresh);
    if (!this.quiet) this.port.postMessage({ k: 'notes', notes: fresh, all: false } satisfies FromAudio);
  }

  private write(): void {
    if (!this.running) return;
    this.follow();
    const commands = this.conductor.advance(this.core.now + AHEAD);
    perform(this.core, commands);
    this.tell(commands);
    const plan = this.conductor.ahead(this.core.now, 9);
    const mark = plan.map((c) => `${c.id}:${c.sounding.join('.')}`).join();
    if (mark !== this.sent) {
      this.sent = mark;
      this.port.postMessage({ k: 'plan', now: this.core.now, plan } satisfies FromAudio);
    }
  }

  process(_in: Float32Array[][], outputs: Float32Array[][]): boolean {
    const L = outputs[0][0];
    const R = outputs[0][1] ?? L;
    if (L.length !== BLOCK) return true;
    if (this.count % 48 === 0) this.write();
    this.core.process(L, R);
    if (++this.count % 14 === 0 && !this.quiet) this.levels();
    return true;
  }
}
registerProcessor('synth-core', SynthProcessor);
