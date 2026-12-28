/**
 * Keeps Android treating the app as a music player: a silent loop in an ordinary audio element
 * is what gives a page a media notification, lock-screen buttons and the right to go on with
 * the screen off. The music itself comes from the audio thread. Does nothing where unsupported.
 */
export interface MediaButtons { play(): void; pause(): void; next(): void; previous(): void }

/** Ten seconds of silence as a WAV file: browsers give no controls to shorter sounds. */
function silence(): Blob {
  const rate = 8000;
  const n = rate * 10;
  const b = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * 2, true);
  return new Blob([b.buffer], { type: 'audio/wav' });
}

export class Background {
  private el: HTMLAudioElement | null = null;
  private url = '';
  private shown = '';

  constructor(private readonly icon: string, private readonly buttons: MediaButtons) {}

  /** Call from a tap, or the browser refuses. */
  start(): void {
    try {
      if (!this.el) {
        this.url = URL.createObjectURL(silence());
        this.el = new Audio(this.url);
        this.el.loop = true;
        this.wire();
      }
      this.el.play().catch(() => { /* the music plays without it */ });
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    } catch { /* the music plays without it */ }
  }
  stop(): void {
    this.el?.pause();
    if (this.el && 'mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  }
  show(title: string, artist: string): void {
    const mark = `${title}|${artist}`;
    if (!this.el || mark === this.shown || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    this.shown = mark;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: 'synth', artwork: [{ src: this.icon, sizes: '512x512', type: 'image/png' }] });
  }
  private wire(): void {
    if (!('mediaSession' in navigator)) return;
    const on = (a: MediaSessionAction, f: () => void) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* not offered here */ } };
    on('play', () => this.buttons.play());
    on('pause', () => this.buttons.pause());
    on('nexttrack', () => this.buttons.next());
    on('previoustrack', () => this.buttons.previous());
  }
  dispose(): void {
    this.stop();
    if (this.url) URL.revokeObjectURL(this.url);
    this.el = null;
  }
}
