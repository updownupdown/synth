import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Session } from '../journey/session';

export const SessionContext = createContext<Session | null>(null);
/** The running evening. The component draws again whenever it changes, about twice a second while playing. */
export function useSession(): Session {
  const s = useContext(SessionContext)!;
  useSyncExternalStore(s.subscribe, s.snapshot);
  return s;
}
/** The running evening for things that read it every frame and never need drawing again. */
export const useQuietSession = (): Session => useContext(SessionContext)!;

/** Lets Android's back gesture close something that is open. */
export function useBack(open: boolean, close: () => void): void {
  const fn = useRef(close);
  fn.current = close;
  useEffect(() => {
    if (!open) return;
    const mark = Math.random();
    let popped = false;
    history.pushState({ open: mark }, '');
    const back = () => { popped = true; fn.current(); };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      if (!popped && history.state?.open === mark) history.back();
    };
  }, [open]);
}

export const clockText = (sec: number): string => { const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
export const lengthText = (min: number): string => (min < 100 ? `${Math.round(min)} minutes` : `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`);
