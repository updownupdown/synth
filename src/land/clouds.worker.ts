/** Works out the clouds away from the picture and hands them over one by one. */
import { form, NAMES } from './cloudforms';

const out = self as unknown as { postMessage(m: unknown, move: Transferable[]): void; close(): void };
for (const name of NAMES) { const raw = form(name); out.postMessage({ name, raw }, [raw.mass.buffer, raw.lit.buffer]); }
out.close();
