/** Works out the moon's ground and the clouds away from the picture, and hands them over one by one. */
import { form, NAMES } from './cloudforms';
import { makeSkin } from './moonskin';

const out = self as unknown as { postMessage(m: unknown, move: Transferable[]): void; close(): void };
const skin = makeSkin();
out.postMessage({ skin }, [skin.tone.buffer, skin.east.buffer, skin.north.buffer]);
for (const name of NAMES) { const raw = form(name); out.postMessage({ name, raw }, [raw.mass.buffer, raw.lit.buffer]); }
out.close();
