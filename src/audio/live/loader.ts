/** Fetches, decodes and prepares instruments, a few at a time, and hands them to the audio thread. */
import { filesFor, type Clip, type SoundTable } from '../core/tables';
import type { Instrument } from '../core/model';
import type { SampleBankState } from '../samples';
import type { Built, BuildJob } from './builder';

const READY_MADE: ReadonlySet<Instrument> = new Set<Instrument>(['sub', 'drum', 'air', 'synth']);

export class Loader {
  private readonly worker: Worker;
  private readonly wanted: Instrument[] = [];
  private readonly state = new Map<Instrument, 'queued' | 'loading' | 'ready' | 'failed'>();
  private busy = 0;
  private readonly built = new Map<Instrument, (t: SoundTable[]) => void>();

  constructor(
    private readonly ctx: BaseAudioContext, private readonly baseUrl: string,
    private readonly deliver: (inst: Instrument, tables: SoundTable[]) => void, private readonly changed: () => void,
  ) {
    this.worker = new Worker(new URL('./builder.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<Built>) => { this.built.get(e.data.inst)?.(e.data.tables); this.built.delete(e.data.inst); };
  }

  /** Asks for instruments. Urgent ones go to the front of the queue. */
  want(list: Instrument[], urgent: boolean): void {
    for (const inst of [...list].reverse()) {
      if (READY_MADE.has(inst)) continue;
      const s = this.state.get(inst);
      if (s === 'loading' || s === 'ready') continue;
      const at = this.wanted.indexOf(inst);
      if (at >= 0) { if (!urgent) continue; this.wanted.splice(at, 1); }
      this.state.set(inst, 'queued');
      if (urgent) this.wanted.unshift(inst); else this.wanted.push(inst);
    }
    this.pump();
  }
  has(inst: Instrument): boolean { return READY_MADE.has(inst) || this.state.get(inst) === 'ready'; }

  report(): SampleBankState {
    const all = [...this.state.values()];
    const loaded = all.filter((s) => s === 'ready').length;
    const failed = all.filter((s) => s === 'failed').length;
    return { status: all.length === 0 ? 'idle' : loaded + failed < all.length ? 'loading' : failed ? 'error' : 'ready', loaded, total: all.length };
  }

  private pump(): void {
    while (this.busy < 2 && this.wanted.length) {
      const inst = this.wanted.shift()!;
      this.busy++;
      this.state.set(inst, 'loading');
      this.changed();
      this.make(inst).then(
        (t) => { this.state.set(inst, 'ready'); this.deliver(inst, t); },
        () => { this.state.set(inst, 'failed'); },
      ).finally(() => { this.busy--; this.changed(); this.pump(); });
    }
  }

  private async clip(file: string): Promise<[string, Clip] | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`${this.baseUrl}samples/${file}`);
        if (!r.ok) throw new Error(String(r.status));
        const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
        const left = b.getChannelData(0).slice();
        return [file, { rate: b.sampleRate, left, right: b.numberOfChannels > 1 ? b.getChannelData(1).slice() : left.slice() }];
      } catch { await new Promise((ok) => setTimeout(ok, 400 * (attempt + 1))); }
    }
    return null;
  }

  private async make(inst: Instrument): Promise<SoundTable[]> {
    const files = filesFor(inst);
    const clips = (await Promise.all(files.map((f) => this.clip(f)))).filter((c): c is [string, Clip] => c !== null);
    if (files.length && !clips.length) throw new Error('no recordings');
    return new Promise((done) => {
      this.built.set(inst, done);
      const job: BuildJob = { inst, clips, rate: this.ctx.sampleRate };
      this.worker.postMessage(job, clips.flatMap(([, c]) => [c.left.buffer, c.right.buffer]) as Transferable[]);
    });
  }

  dispose(): void { this.worker.terminate(); }
}
