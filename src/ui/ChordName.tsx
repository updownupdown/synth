import { useEffect, useRef, useState } from 'react';

interface Said { id: number; name: string }
/** The name of the chord. When it changes, the old one leaves upwards while the new one arrives; styles.css moves them. */
export function ChordName({ name }: { name: string }) {
  const count = useRef(0), [now, setNow] = useState<Said>({ id: 0, name }), [gone, setGone] = useState<Said | null>(null);
  // where chords change faster than the names move, the one that was still leaving is dropped, so there are never more than two
  if (now.name !== name) { setGone(now); setNow({ id: ++count.current, name }); }
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 260); return () => clearTimeout(t); }, [gone]);
  return <span>{gone && <strong key={gone.id} className="gone" aria-hidden="true">{gone.name}</strong>}<strong key={now.id}>{now.name}</strong></span>;
}
