/**
 * Lets Android's back gesture close what is open, the latest first, one thing at a time.
 * The browser's history holds one entry for each open thing. The entries are counted up once everything of a moment
 * has settled, so one sheet taking the place of another touches nothing, and a step back never leaves the app.
 */
export class BackStack {
  private readonly open: Array<() => void> = [];
  private deep = 0;
  /** A step back that we asked for ourselves is on its way. */
  private busy = false;
  constructor(private readonly history: Pick<History, 'pushState' | 'go'>) {}

  /** Something opened. Returns what to call when it closes by other means. */
  add(close: () => void): () => void {
    this.open.push(close);
    queueMicrotask(this.level);
    return () => {
      const i = this.open.indexOf(close);
      if (i < 0) return; // the back gesture closed it
      this.open.splice(i, 1);
      queueMicrotask(this.level);
    };
  }
  /** The browser took a step back. */
  popped = (): void => {
    if (this.busy) { this.busy = false; this.level(); return; }
    this.deep = Math.max(0, this.deep - 1);
    this.open.pop()?.();
  };
  private level = (): void => {
    if (this.busy) return;
    for (; this.deep < this.open.length; this.deep++) this.history.pushState({ open: this.deep + 1 }, '');
    const extra = this.deep - this.open.length;
    if (extra > 0) { this.busy = true; this.deep -= extra; this.history.go(-extra); }
  };
}
