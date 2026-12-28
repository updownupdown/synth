// Which build this is, whether it is the newest, and when a newer one may take its place. The rule that matters: music is never
// cut off, and a page never runs on with another build's files. See docs/PWA.md.

export interface Build {
  n: string;
  id: string;
  at: string;
}
export type UpdateStatus =
  | 'dev' // not a published build
  | 'checking'
  | 'latest'
  | 'saving' // first visit: storing everything for offline use
  | 'downloading' // a newer build is on its way to the phone
  | 'ready' // a newer build is on the phone and waits
  | 'offline'; // couldn't ask the site
export interface UpdateState {
  build: Build | null;
  status: UpdateStatus;
  saved: boolean; // opens without a connection
  progress: { got: number; of: number } | null;
  playing: boolean;
}

const PLAYING = 'synth-playing'; // the worker looks for this lock before it takes over (src/pwa/sw.js)
const FADE_MS = 3000; // a stopped session still rings out for a moment
const AWAY_MS = 10 * 60_000; // coming back after this long counts as opening the app anew
const RETRY_MS = 2 * 60_000;
const HOUR = 60 * 60_000;

function readBuild(): Build | null {
  const [n, id, at] = (document.querySelector('meta[name="synth-build"]')?.getAttribute('content') ?? '').split(' ');
  return n && id && at ? { n, id, at } : null;
}
const BUILD = typeof document === 'undefined' ? null : readBuild();

let state: UpdateState = { build: BUILD, status: BUILD ? 'checking' : 'dev', saved: false, progress: null, playing: false };
const listeners = new Set<() => void>();
export const getUpdateState = () => state;
export function subscribeToUpdates(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let base = '/';
let reg: ServiceWorkerRegistration | null = null;
let answer: 'none' | 'same' | 'newer' | 'unreachable' = 'none'; // what the site last said
let lastLook = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let touched = false; // the app has been used since it was opened, so a reload would lose something
let asked = false; // the update button was pressed
let swapped = false; // a newer build's worker now serves this page
let release: (() => void) | null = null; // lets go of the playing lock
let fading: ReturnType<typeof setTimeout> | undefined;

function refresh(more: Partial<UpdateState> = {}): void {
  const controlled = !!navigator.serviceWorker?.controller;
  const status: UpdateStatus = !BUILD
    ? 'dev'
    : swapped || reg?.waiting
      ? 'ready'
      : reg?.installing
        ? controlled
          ? 'downloading'
          : 'saving'
        : answer === 'newer'
          ? 'downloading'
          : answer === 'same'
            ? 'latest'
            : answer === 'unreachable'
              ? 'offline'
              : 'checking';
  state = { ...state, saved: controlled, ...more, status };
  if (status !== 'saving' && status !== 'downloading') state.progress = null;
  listeners.forEach((fn) => fn());
}

const silent = () => !state.playing && !release;

function holdLock(): void {
  const held = new Promise<void>((ok) => (release = ok));
  const ended = () => {
    release = null;
    if (state.playing) holdLock();
    else settle();
  };
  // only once the lock is really gone does the worker agree to take over
  const lock = navigator.locks ? navigator.locks.request(PLAYING, { mode: 'shared' }, () => held) : held;
  void lock.catch(() => held).then(ended);
}

/** Move to the newer build if this is a moment when nobody would notice, or if it was asked for. */
function settle(): void {
  if (!silent()) return;
  if (swapped) {
    // this page runs old code on new files, so it goes as soon as it is quiet, but never round in circles
    const last = Number(sessionStorage.getItem('synth.reloaded') ?? 0);
    if (!asked && Date.now() - last < 20_000) return;
    sessionStorage.setItem('synth.reloaded', String(Date.now()));
    location.reload();
  } else if (reg?.waiting && (asked || !touched)) {
    reg.waiting.postMessage({ type: 'take-over' });
  }
}

/** Tell the updater whether the app is making sound. While it is, no build can replace this one, in any open tab. */
export function setPlaying(on: boolean): void {
  if (on === state.playing) return;
  refresh({ playing: on });
  clearTimeout(fading);
  if (!on) {
    fading = setTimeout(() => release?.(), FADE_MS);
  } else if (!release) {
    holdLock();
  }
}

export function updateNow(): void {
  asked = true;
  settle();
}

/** Ask the site which build is newest, and fetch it in the background if it isn't this one. */
export async function lookForUpdate(minGapMs = 60_000): Promise<void> {
  if (!BUILD || !reg || Date.now() - lastLook < minGapMs) return;
  lastLook = Date.now();
  clearTimeout(retry);
  try {
    const res = await fetch(new URL(`version.json?${lastLook}`, reg.scope), {
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const newest = (await res.json()) as Build;
    answer = newest.id === BUILD.id ? 'same' : 'newer';
  } catch {
    answer = 'unreachable';
  }
  refresh();
  if (answer === 'unreachable') return;
  await (reg.active ? reg.update() : register()).catch(() => {});
  tryAgainLater();
  refresh();
}

/** For when the download broke off, or the site hasn't caught up with its own deploy yet. What did arrive is kept. */
function tryAgainLater(): void {
  if (!reg || reg.installing || reg.waiting || swapped || (reg.active && answer !== 'newer')) return;
  clearTimeout(retry);
  retry = setTimeout(() => void lookForUpdate(0), RETRY_MS);
}

async function register(): Promise<void> {
  const found = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' });
  if (found === reg) return;
  reg = found;
  reg.addEventListener('updatefound', () => watch(found.installing));
  watch(reg.installing);
}

function watch(worker: ServiceWorker | null): void {
  if (!worker) return;
  refresh();
  worker.addEventListener('statechange', () => {
    refresh();
    if (worker.state === 'installed') settle();
    if (worker.state === 'redundant')
      setTimeout(() => {
        refresh();
        tryAgainLater();
      }, 1000);
  });
}

export async function startUpdates(at: string): Promise<void> {
  if (!BUILD || !('serviceWorker' in navigator)) return;
  base = at;
  const sw = navigator.serviceWorker;

  const touch = () => (touched = true);
  window.addEventListener('pointerdown', touch, { capture: true, passive: true });
  window.addEventListener('keydown', touch, { capture: true });

  sw.addEventListener('controllerchange', () => {
    refresh();
    sw.controller?.postMessage({ type: 'hello' });
  });
  sw.addEventListener('message', ({ data }) => {
    if (data?.type === 'progress') refresh({ progress: { got: data.got, of: data.of } });
    if (data?.type === 'hello' && data.id !== BUILD.id) {
      swapped = true;
      refresh();
      settle();
    }
  });

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      return;
    }
    if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && silent()) touched = false;
    settle();
    void lookForUpdate();
  });
  window.addEventListener('online', () => void lookForUpdate(5000));
  setInterval(() => void lookForUpdate(), HOUR);

  // Android may clear the storage of a site when space runs short; an installed app can ask to be spared
  if (window.matchMedia('(display-mode: standalone)').matches) void navigator.storage?.persist?.().catch(() => {});

  try {
    await register();
  } catch {
    answer = 'unreachable';
    refresh();
    return;
  }
  settle(); // a build that finished downloading last time
  await lookForUpdate(0);
}
