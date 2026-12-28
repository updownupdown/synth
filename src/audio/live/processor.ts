/// <reference lib="webworker" />
/**
 * The audio thread: writes the music and makes the sound. The page only says where to go
 * next, so nothing here depends on the screen staying awake or on timers.
 */
import { Conductor, perform, type Moment, type PlannedChord } from '../core/conductor';
import type { Instrument } from '../core/model';
import { BLOCK, SynthCore } from '../core/synth';
import type { SoundTable } from '../core/tables';

export type ToAudio =
  | { k: 'tables'; inst: Instrument; tables: SoundTable[] }
  | { k: 'aim'; moment: Moment; sec: number; fresh: boolean }
  | { k: 'replan' }
  | { k: 'skip'; id: number }
  | { k: 'gate'; open: boolean; sec: number }
  | { k: 'master'; gain: number }
  | { k: 'hold'; on: boolean };
export type FromAudio =
  | { k: 'plan'; now: number; plan: PlannedChord[] }
  | { k: 'levels'; levels: Partial<Record<Instrument, number>> };

declare const sampleRate: number;
declare const registerProcessor: (name: string, c: unknown) => void;
declare class AudioWorkletProcessor { readonly port: MessagePort; constructor(options?: unknown); }

const AHEAD = 0.4;

class SynthProcessor extends AudioWorkletProcessor {
  private readonly core = new SynthCore(sampleRate);
  private readonly conductor: Conductor;
  private count = 0;
  private sent = '';
  private running = false;
  private held = false;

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
        if (m.fresh && this.running) { conductor.restart(core.now + 0.12, 1.2); }
        conductor.aim(m.moment, core.now, this.running ? m.sec : 0.02);
        this.running = true;
        this.write();
        break;
      case 'replan': conductor.rethink(core.now); this.write(); break;
      case 'skip': conductor.skipTo(m.id, core.now + 0.05); this.write(); break;
      case 'gate': core.setGate(m.open, m.sec); break;
      case 'master': core.setMaster(m.gain, 0.06); break;
      case 'hold': this.held = m.on; break;
    }
  }

  private write(): void {
    if (!this.running) return;
    if (!this.held) perform(this.core, this.conductor.advance(this.core.now + AHEAD));
    const plan = this.conductor.ahead(this.core.now, 9);
    const mark = plan.map((c) => c.id).join();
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
    if (++this.count % 14 === 0) this.port.postMessage({ k: 'levels', levels: this.core.readLevels() } satisfies FromAudio);
    return true;
  }
}
registerProcessor('synth-core', SynthProcessor);
