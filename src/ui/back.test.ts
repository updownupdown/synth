import { describe, expect, it } from 'vitest';
import { BackStack } from './back';

/** A history whose steps back arrive later, like a browser's. `at` 0 is the app itself; below it the app is left. */
const browser = () => {
  const h = { at: 0, top: 0, pushState() { h.at++; h.top = h.at; }, go(n: number) { setTimeout(() => { h.at += n; b.popped(); }, 1); } }, b: BackStack = new BackStack(h as never);
  return { h, b, press: () => { h.at--; b.popped(); } };
};
const settle = () => new Promise((r) => setTimeout(r, 12));

describe('the back gesture', () => {
  it('stays in the app when one sheet takes the place of another and is closed', async () => {
    const { h, b } = browser(), shut = b.add(() => {});
    await settle();
    shut();
    const shut2 = b.add(() => {});
    await settle();
    expect(h.at).toBe(1);
    shut2();
    await settle();
    expect(h.at).toBe(0);
  });
  it('closes the latest thing first and keeps the count when things change while a step is on its way', async () => {
    const { h, b, press } = browser(), closed: string[] = [];
    b.add(() => closed.push('a')); const c = b.add(() => closed.push('c'));
    await settle();
    c();
    await Promise.resolve();
    b.add(() => closed.push('d')); // opened before the step back has arrived
    await settle();
    expect(h.at).toBe(2);
    press(); press();
    expect(closed).toEqual(['d', 'a']);
    await settle();
    expect(h.at).toBe(0);
  });
});
