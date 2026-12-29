/** Makes an empty canvas. Set from outside so the pictures can also be made without a browser. */
export let blank = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const setBlank = (f: typeof blank): void => { blank = f; };
