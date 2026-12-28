import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Session } from '../journey/session';

export const SessionContext = createContext<Session | null>(null);
/** The running evening. The component draws again whenever it changes, about twice a second while playing. */
export function useSession(): Session {
  const s = useContext(SessionContext)!;
  useSyncExternalStore(s.subscribe, s.snapshot, s.snapshot);
  return s;
}
/** The running evening for things that read it every frame and never need drawing again. */
export const useQuietSession = (): Session => useContext(SessionContext)!;

/** What is open now, the latest last. One listener serves them all, so a step back closes one thing only. */
const open: Array<() => void> = [];
let own = 0; // steps back that we asked for ourselves
window.addEventListener('popstate', () => { if (own > 0) own--; else open.pop()?.(); });

/** Lets Android's back gesture close something that is open. */
export function useBack(on: boolean, close: () => void): void {
  const fn = useRef(close);
  fn.current = close;
  useEffect(() => {
    if (!on) return;
    const me = () => fn.current();
    open.push(me);
    history.pushState({ open: open.length }, '');
    return () => {
      const i = open.indexOf(me);
      if (i < 0) return; // the back gesture closed it
      open.splice(i, 1);
      own++;
      history.back();
    };
  }, [on]);
}

export const clockText = (sec: number): string => { const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
export const lengthText = (min: number): string => (min < 100 ? `${Math.round(min)} minutes` : `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`);
