// Runs the real worker (src/pwa/sw.js) and the real page side (src/pwa/updates.ts) against a small stand-in for the browser
// and for GitHub Pages, through whole histories of deploys, visits and listening sessions. Run with `node --test`.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { stamp } from './pwa.mjs';

const BASE = 'https://example.test/synth/';
const pageCode = stripTypeScriptTypes(
  readFileSync(new URL('../src/pwa/updates.ts', import.meta.url), 'utf8').replace(/^export /gm, ''),
);
const settleDown = async () => {
  for (let i = 0; i < 300; i++) await new Promise((r) => setImmediate(r));
};

// ---- a database that keeps its contents between workers, like IndexedDB
class FakeDB {
  stores = new Map();
  open() {
    const req = {};
    queueMicrotask(() => {
      req.result = this.handle();
      if (!this.stores.size) req.onupgradeneeded();
      req.onsuccess();
    });
    return req;
  }
  handle() {
    return {
      createObjectStore: (name) => this.stores.set(name, new Map()),
      close() {},
      transaction: () => {
        let open = 0,
          ended = false;
        const tx = {};
        const end = () => setImmediate(() => !open && !ended && ((ended = true), tx.oncomplete?.()));
        const run = (work) => {
          assert.ok(!ended, 'used a transaction that had already ended');
          const req = {};
          open++;
          setImmediate(() => {
            req.result = work();
            req.onsuccess?.();
            open--;
            end();
          });
          return req;
        };
        tx.objectStore = (name) => {
          const m = this.stores.get(name);
          return {
            get: (k) => run(() => m.get(k)),
            put: (v, k) => run(() => void m.set(k, v)),
            delete: (k) => run(() => void m.delete(k)),
            getAll: () => run(() => [...m.values()]),
            getAllKeys: () => run(() => [...m.keys()]),
          };
        };
        end();
        return tx;
      },
    };
  }
}

// ---- the published site: whatever was deployed last
class Site {
  online = true;
  log = [];
  stale = new Map(); // path -> old body, for as long as an edge still hands it out at the plain address
  number = 14;
  files = {};
  deploy(changes = {}, removed = []) {
    this.files = { ...this.files, ...changes };
    for (const r of removed) delete this.files[r];
    this.number++;
    const src = mkdtempSync(join(tmpdir(), 'synth-pwa-'));
    const all = {
      'index.html': '<head><meta name="synth-build" content="dev" /></head>',
      'manifest.webmanifest': '{}',
      ...this.files,
    };
    for (const [path, body] of Object.entries(all)) {
      mkdirSync(dirname(join(src, path)), { recursive: true });
      writeFileSync(join(src, path), body);
    }
    const at = new Date(Date.UTC(2026, 11, 28, 0, this.number)).toISOString();
    const { build, files } = stamp(src, { n: this.number, at });
    this.dir = src;
    this.build = build;
    this.listed = files;
    return build;
  }
  async fetch(input) {
    const url = new URL(typeof input === 'string' ? input : (input.url ?? input));
    const path = url.pathname.slice('/synth/'.length) || 'index.html';
    this.log.push(path);
    if (!this.online) throw new TypeError('Failed to fetch');
    if (this.stale.has(path) && !url.search) return new Response(this.stale.get(path));
    try {
      return new Response(readFileSync(join(this.dir, path)));
    } catch {
      return new Response('not found', { status: 404 });
    }
  }
}

// ---- one phone: a browser with its database, workers, open pages and locks
class Phone {
  db = new FakeDB();
  active = null;
  waiting = null;
  installing = null;
  pages = new Set();
  locks = [];
  now = Date.UTC(2026, 11, 28);
  constructor(site) {
    this.site = site;
  }
  worker(code) {
    const phone = this;
    const w = { code, state: 'installing', on: {}, watchers: [] };
    const self = {
      registration: { scope: BASE },
      addEventListener: (type, fn) => (w.on[type] = fn),
      clients: {
        claim: async () => [...phone.pages].forEach((p) => p.controlBy(w)),
        matchAll: async () => [...phone.pages].map((p) => ({ postMessage: (data) => p.receive(data) })),
      },
      skipWaiting: async () => {
        if (phone.waiting === w) await phone.activate();
      },
    };
    vm.runInContext(
      code,
      vm.createContext({
        self,
        indexedDB: { open: () => phone.db.open() },
        navigator: { locks: { query: async () => ({ held: phone.locks.map((name) => ({ name })) }) } },
        fetch: (i) => phone.site.fetch(i),
        setTimeout: (fn) => setImmediate(fn),
        URL,
        Response,
        crypto,
      }),
    );
    w.fire = async (type, event = {}) => {
      const waits = [];
      let answer;
      w.on[type]({ ...event, waitUntil: (p) => waits.push(p), respondWith: (p) => (answer = p) });
      await Promise.all(waits);
      return answer;
    };
    w.move = (s) => {
      w.state = s;
      w.watchers.forEach((fn) => fn());
    };
    w.view = {
      get state() {
        return w.state;
      },
      addEventListener: (_, fn) => w.watchers.push(fn),
      postMessage: (data, page) => void w.fire('message', { data, source: { postMessage: (d) => page?.receive(d) } }),
    };
    return w;
  }
  async activate() {
    const w = this.waiting;
    this.waiting = null;
    this.active?.move('redundant');
    this.active = w;
    w.move('activating');
    await w.fire('activate');
    w.move('activated');
  }
  /** What the browser does on register() and update(). */
  async check() {
    if (this.installing) return;
    const res = await this.site.fetch(`${BASE}sw.js?`); // throws when offline
    const code = await res.text();
    if (code === (this.waiting ?? this.active)?.code) return;
    const w = (this.installing = this.worker(code));
    this.pages.forEach((p) => p.found?.());
    void w.fire('install').then(
      async () => {
        this.installing = null;
        this.waiting?.move('redundant');
        this.waiting = w;
        w.move('installed');
        if (!this.active) await this.activate();
      },
      (err) => {
        this.installing = null;
        this.failure = err;
        w.move('redundant');
      },
    );
  }
  async get(path, by = this.active, mode = 'no-cors') {
    const answer = by && (await by.fire('fetch', { request: { url: BASE + path, method: 'GET', mode } }));
    return answer ? await answer : this.site.fetch(BASE + path);
  }
  async open() {
    const page = new Page(this);
    await page.load();
    return page;
  }
  async close(page) {
    page.gone = true;
    this.pages.delete(page);
    if (!this.pages.size && this.waiting) await this.activate();
    await settleDown();
  }
  stored() {
    return this.db.stores.get('files')?.size ?? 0;
  }
}

class Page {
  loads = 0;
  store = new Map();
  constructor(phone) {
    this.phone = phone;
  }
  async load() {
    this.loads++;
    this.controller = this.phone.active;
    const html = await (await this.phone.get('', this.controller, 'navigate')).text();
    const content = html.match(/name="synth-build" content="([^"]*)"/)[1];
    this.number = Number(content.split(' ')[0]);
    this.run(content);
    this.phone.pages.add(this);
    void this.api.startUpdates('/synth/');
    await settleDown();
  }
  run(content) {
    const page = this,
      phone = this.phone;
    this.on = {};
    this.found = null;
    this.timers = [];
    this.hidden = false;
    const listen = (type, fn) => (this.on[type] ??= []).push(fn);
    const mine = this.loads;
    const alive = () => !page.gone && page.loads === mine;
    const registration = {
      scope: BASE,
      get waiting() {
        return phone.waiting && page.view(phone.waiting);
      },
      get installing() {
        return phone.installing && page.view(phone.installing);
      },
      update: () => phone.check(),
      addEventListener: (_, fn) => (page.found = () => alive() && fn()),
    };
    const context = vm.createContext({
      document: {
        querySelector: () => ({ getAttribute: () => content }),
        addEventListener: listen,
        get hidden() {
          return page.hidden;
        },
      },
      window: { addEventListener: listen, matchMedia: () => ({ matches: true }) },
      navigator: {
        storage: { persist: async () => true },
        locks: {
          request: async (name, _, fn) => {
            phone.locks.push(name);
            await fn();
            phone.locks.splice(phone.locks.indexOf(name), 1);
          },
        },
        serviceWorker: {
          get controller() {
            return page.controller && page.view(page.controller);
          },
          addEventListener: (type, fn) => listen(`sw:${type}`, fn),
          register: async () => {
            await phone.check().catch((err) => {
              if (!phone.active) throw err; // an existing registration is returned even without a connection
            });
            return registration;
          },
        },
      },
      sessionStorage: { getItem: (k) => page.store.get(k) ?? null, setItem: (k, v) => page.store.set(k, v) },
      location: { reload: () => alive() && void page.load() },
      setTimeout: (fn, ms) => page.timers.push({ fn: () => alive() && fn(), at: phone.now + ms }),
      clearTimeout: (id) => id && page.timers[id - 1] && (page.timers[id - 1].fn = () => {}),
      setInterval: (fn, ms) => page.timers.push({ fn: () => alive() && fn(), at: phone.now + ms, every: ms }),
      Date: class extends Date {
        static now = () => phone.now;
      },
      AbortSignal,
      URL,
      fetch: (i) => phone.site.fetch(i),
    });
    vm.runInContext(pageCode, context);
    this.api = vm.runInContext('({ startUpdates, setPlaying, updateNow, getUpdateState, lookForUpdate })', context);
  }
  view(worker) {
    return {
      get state() {
        return worker.state;
      },
      addEventListener: worker.view.addEventListener,
      postMessage: (data) => worker.view.postMessage(data, this),
    };
  }
  emit(type, event) {
    for (const fn of this.on[type] ?? []) fn(event);
  }
  receive(data) {
    if (!this.gone) this.emit('sw:message', { data });
  }
  controlBy(worker) {
    if (this.controller === worker) return;
    this.controller = worker;
    this.emit('sw:controllerchange');
  }
  get status() {
    return this.api.getUpdateState().status;
  }
  touch() {
    this.emit('pointerdown');
  }
  async play(on = true) {
    this.touch();
    this.api.setPlaying(on);
    await settleDown();
  }
  async pass(ms) {
    const until = this.phone.now + ms;
    for (;;) {
      const due = this.timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      this.phone.now = Math.max(this.phone.now, due.at);
      if (due.every) due.at += due.every;
      else due.at = Infinity;
      due.fn();
      await settleDown();
    }
    this.phone.now = until;
    await settleDown();
  }
  async away(ms) {
    this.hidden = true;
    this.emit('visibilitychange');
    this.phone.now += ms;
    this.hidden = false;
    this.emit('visibilitychange');
    await settleDown();
  }
  async sound(name) {
    const res = await this.phone.get(`samples/${name}`, this.controller);
    return res.type !== 'error' && res.ok ? res.text() : null;
  }
}

const sounds = (n, body = 'v1') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`samples/s${i}.mp3`, `${body}-${i}`]));
const MINUTE = 60_000;
async function setUp() {
  const site = new Site();
  site.deploy({ 'assets/app-1.js': 'code 1', ...sounds(20) });
  const phone = new Phone(site);
  const page = await phone.open();
  return { site, phone, page };
}

test('first visit stores the whole build and shows its number', async () => {
  const { site, phone, page } = await setUp();
  assert.equal(page.number, 15);
  assert.equal(phone.stored(), Object.keys(site.listed).length);
  assert.equal(page.status, 'latest');
  assert.equal(page.api.getUpdateState().saved, true);
  assert.equal(page.loads, 1);
});

test('opens and has its sounds with no connection', async () => {
  const { site, phone, page } = await setUp();
  await phone.close(page);
  site.online = false;
  const again = await phone.open();
  assert.equal(again.number, 15);
  assert.equal(again.status, 'offline');
  assert.equal(await again.sound('s7.mp3'), 'v1-7');
});

test('an untouched app moves to a new build by itself and downloads only what changed', async () => {
  const { site, phone, page } = await setUp();
  site.deploy({ 'samples/s3.mp3': 'v2-3', 'assets/app-2.js': 'code 2' }, ['assets/app-1.js', 'samples/s4.mp3']);
  site.log = [];
  await page.pass(60 * MINUTE); // the hourly look
  assert.equal(page.number, 16);
  assert.equal(page.loads, 2);
  assert.equal(page.status, 'latest');
  assert.equal(await page.sound('s3.mp3'), 'v2-3');
  assert.deepEqual(
    site.log.filter((p) => p !== 'version.json' && p !== 'sw.js').sort(),
    ['assets/app-2.js', 'index.html', 'samples/s3.mp3'],
  );
  assert.equal(phone.stored(), Object.keys(site.listed).length, 'files of the old build are cleared');
});

test('music is never cut off, and the old build keeps its own files', async () => {
  const { site, phone, page } = await setUp();
  await page.play();
  site.deploy({ 'samples/s3.mp3': 'v2-3' });
  await page.pass(5 * 60 * MINUTE);
  await page.away(60 * MINUTE);
  assert.equal(page.status, 'ready');
  assert.equal(page.loads, 1);
  assert.equal(await page.sound('s3.mp3'), 'v1-3');
  page.api.updateNow(); // even a press waits
  await settleDown();
  assert.equal(page.loads, 1);
  await page.play(false);
  assert.equal(page.loads, 1, 'the last notes ring out first');
  await page.pass(4000);
  assert.equal(page.number, 16);
});

test('a paused app that is in use waits for a press, a long absence or the next opening', async () => {
  for (const how of ['press', 'absence', 'reopen']) {
    const { site, phone, page } = await setUp();
    await page.play();
    await page.play(false);
    site.deploy({ 'samples/s3.mp3': 'v2-3' });
    await page.pass(60 * MINUTE);
    assert.equal(page.status, 'ready');
    await page.away(2 * MINUTE);
    assert.equal(page.loads, 1);
    let now = page;
    if (how === 'press') page.api.updateNow();
    if (how === 'absence') await page.away(11 * MINUTE);
    if (how === 'reopen') {
      await phone.close(page);
      now = await phone.open();
      assert.equal(now.loads, 1, 'no reload needed');
    }
    await settleDown();
    assert.equal(now.number, 16, how);
    assert.equal(await now.sound('s3.mp3'), 'v2-3');
  }
});

test('a visit after several missed builds goes straight to the newest', async () => {
  const { site, phone, page } = await setUp();
  await phone.close(page);
  for (let i = 2; i <= 6; i++) site.deploy({ 'samples/s0.mp3': `v${i}-0`, [`assets/app-${i}.js`]: `code ${i}` }, [`assets/app-${i - 1}.js`]);
  const again = await phone.open();
  assert.equal(again.number, 20);
  assert.equal(again.status, 'latest');
  assert.equal(phone.stored(), Object.keys(site.listed).length);
  assert.equal(await again.sound('s0.mp3'), 'v6-0');
});

test('a second open tab that plays holds the update back', async () => {
  const { site, phone, page } = await setUp();
  const other = await phone.open();
  await other.play();
  site.deploy({ 'samples/s3.mp3': 'v2-3' });
  await page.pass(60 * MINUTE);
  assert.equal(page.status, 'ready');
  assert.equal(phone.active.code.includes('"n":"15"'), true);
  assert.equal(other.loads, 1);
  assert.equal(await other.sound('s3.mp3'), 'v1-3');
});

test('a download that breaks off goes on where it stopped, and the old build stays whole', async () => {
  const { site, phone, page } = await setUp();
  site.deploy(sounds(20, 'v2'));
  let left = 9;
  const real = site.fetch.bind(site);
  site.fetch = async (i) => {
    const path = String(i.url ?? i);
    if (path.includes('/samples/') && left-- <= 0) throw new TypeError('connection lost');
    return real(i);
  };
  page.touch();
  await page.pass(60 * MINUTE);
  assert.ok(phone.failure, 'the first try fails');
  assert.equal(await page.sound('s19.mp3'), 'v1-19');
  site.fetch = real;
  site.log = [];
  await page.pass(3 * MINUTE); // tries again by itself
  assert.equal(page.status, 'ready');
  const fetched = site.log.filter((p) => p.startsWith('samples/')).length;
  assert.ok(fetched <= 11, `fetched ${fetched} of 20 again`);
});

test('an old copy still handed out after a deploy is not taken for the new one', async () => {
  const { site, page } = await setUp();
  site.deploy({ 'samples/s3.mp3': 'v2-3' });
  site.stale.set('samples/s3.mp3', 'v1-3');
  await page.pass(60 * MINUTE);
  assert.equal(page.number, 16);
  assert.equal(await page.sound('s3.mp3'), 'v2-3');
});

test('a build that takes over does not clear files of an even newer one', async () => {
  const { site, phone, page } = await setUp();
  page.touch();
  site.deploy({ 'samples/s3.mp3': 'v2-3' });
  await page.pass(60 * MINUTE);
  assert.equal(page.status, 'ready');
  // a third build has begun to download when the second takes over
  site.deploy({ 'samples/s3.mp3': 'v3-3', 'samples/s5.mp3': 'v3-5' });
  const third = phone.worker(await (await site.fetch(`${BASE}sw.js`)).text());
  await third.fire('install');
  await phone.activate();
  site.online = false;
  assert.equal(await (await phone.get('samples/s5.mp3', third)).text(), 'v3-5');
});

test('a page and sounds still come from the site if the stored copy is lost', async () => {
  const { phone, page } = await setUp();
  await phone.close(page);
  phone.db.stores.get('files').clear();
  const again = await phone.open();
  assert.equal(again.number, 15);
  assert.equal(await again.sound('s2.mp3'), 'v1-2');
});

test('the build step refuses a page without a place for the number', () => {
  const dir = mkdtempSync(join(tmpdir(), 'synth-pwa-'));
  cpSync(new URL('../index.html', import.meta.url), join(dir, 'index.html'));
  assert.equal(stamp(dir, { n: 1, at: '2026-12-28T00:00:00Z' }).build.n, '1'); // the real index.html has it
  assert.throws(() => stamp(dir, { n: 2, at: '2026-12-28T00:00:00Z' }), /synth-build/);
});
