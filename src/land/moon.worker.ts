/** Works out the moon's ground away from the picture, and hands it over. */
import { makeSkin } from './moonskin';

const out = self as unknown as { postMessage(m: unknown, move: Transferable[]): void; close(): void };
const skin = makeSkin();
out.postMessage(skin, [skin.tone.buffer, skin.east.buffer, skin.north.buffer]);
out.close();
