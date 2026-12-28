// synth's offline worker. scripts/pwa.mjs fills in the two constants below after every build and writes the result to
// dist/sw.js, so the file list always follows the build. Nothing here is kept by hand. See docs/PWA.md.
const BUILD = __BUILD__; // { n, id, at }
const FILES = __FILES__; // path -> [content hash, type], for everything in dist/

// The files are kept by content hash in a database of our own. A file that didn't change between builds has the same hash, so
// it is never downloaded twice, and two builds can sit side by side. It isn't the Cache API, because every app on this
// github.io address shares that one, and some of them clear all of it when they update.
const PLAYING = 'synth-playing'; // the lock a page holds while it makes sound (src/pwa/updates.ts)
const SCOPE = new URL(self.registration.scope);

const done = (req) =>
  new Promise((ok, no) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
const finished = (tx) =>
  new Promise((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onabort = tx.onerror = () => no(tx.error);
  });
let opening = null;
function open() {
  opening ??= (async () => {
    const req = indexedDB.open('synth-offline', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('files'); // hash -> bytes
      req.result.createObjectStore('builds'); // build id -> { at, hashes }
    };
    const db = await done(req);
    db.onclose = db.onversionchange = () => {
      db.close();
      opening = null;
    };
    return db;
  })().catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}
const storedHashes = async () => new Set(await done((await open()).transaction('files').objectStore('files').getAllKeys()));
const load = async (hash) => done((await open()).transaction('files').objectStore('files').get(hash));
async function save(hash, body) {
  const tx = (await open()).transaction('files', 'readwrite');
  tx.objectStore('files').put(body, hash);
  await finished(tx);
}

async function hashOf(body) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  return Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

// Fetch a file and accept it only if it is byte for byte the one this build was made with. Just after a deploy the site can
// still hand out an older copy; the hash in the address gets past that.
async function fetchExact(path, hash) {
  let why = 'wrong contents';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt === 2) await new Promise((r) => setTimeout(r, 1500));
      const url = new URL(attempt ? `${path}?h=${hash}` : path, SCOPE);
      const res = await fetch(url, attempt ? { cache: 'reload' } : {});
      if (!res.ok) {
        why = `status ${res.status}`;
        continue;
      }
      const body = await res.arrayBuffer();
      if ((await hashOf(body)) === hash) return body;
      why = 'wrong contents';
    } catch (err) {
      why = String(err);
    }
  }
  throw new Error(`${path}: ${why}`);
}

async function tellPages(message) {
  for (const page of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) page.postMessage(message);
}

// Install: get whatever isn't on the phone yet. If it breaks off halfway, what arrived stays and the next try goes on from there.
async function download() {
  const wanted = new Map(Object.entries(FILES).map(([path, [hash]]) => [hash, path]));
  const tx = (await open()).transaction('builds', 'readwrite');
  tx.objectStore('builds').put({ at: BUILD.at, hashes: [...wanted.keys()] }, BUILD.id);
  await finished(tx);
  const have = await storedHashes();
  const missing = [...wanted].filter(([hash]) => !have.has(hash));
  let next = 0,
    got = 0;
  const work = async () => {
    while (next < missing.length) {
      const [hash, path] = missing[next++];
      await save(hash, await fetchExact(path, hash));
      got++;
      await tellPages({ type: 'progress', id: BUILD.id, got, of: missing.length });
    }
  };
  await Promise.all([work(), work(), work(), work()]);
}

// Activate: drop files that neither this build nor a newer one (which may be downloading right now) uses.
async function tidy() {
  const tx = (await open()).transaction(['files', 'builds'], 'readwrite');
  const end = finished(tx);
  const files = tx.objectStore('files'),
    builds = tx.objectStore('builds');
  const keep = new Set(Object.values(FILES).map(([hash]) => hash));
  const ids = await done(builds.getAllKeys());
  const all = await done(builds.getAll());
  all.forEach((b, i) => {
    if (b.at > BUILD.at) b.hashes.forEach((h) => keep.add(h));
    else if (ids[i] !== BUILD.id) builds.delete(ids[i]);
  });
  for (const hash of await done(files.getAllKeys())) if (!keep.has(hash)) files.delete(hash);
  await end;
}

self.addEventListener('install', (event) => event.waitUntil(download()));
self.addEventListener('activate', (event) =>
  event.waitUntil(
    tidy()
      .catch(() => {}) // leftovers do no harm
      .then(() => self.clients.claim()),
  ),
);

// A new build waits until no page is open, or until a page asks for it. It never takes over while any page is making sound.
self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'hello') event.source?.postMessage({ type: 'hello', id: BUILD.id });
  if (type === 'take-over')
    event.waitUntil(
      (async () => {
        const { held } = await navigator.locks.query();
        if (!held.some((lock) => lock.name === PLAYING)) await self.skipWaiting();
      })(),
    );
});

let whole = false; // the app itself (everything but the sounds) is known to be stored
async function appIsWhole() {
  if (whole) return true;
  const have = await storedHashes();
  whole = Object.entries(FILES).every(([path, [hash]]) => path.startsWith('samples/') || have.has(hash));
  return whole;
}

async function serve(path, request) {
  const [hash, type] = FILES[path];
  const isPage = path === 'index.html';
  try {
    // if part of the app went missing, the page comes from the site, so that it can't open broken
    if (isPage && !(await appIsWhole())) return await fetch(request);
  } catch {
    // no connection: do the best we can with what is here
  }
  let body = await load(hash).catch(() => null);
  if (!body) {
    try {
      body = await fetchExact(path, hash);
      save(hash, body).catch(() => {});
    } catch {
      return isPage ? fetch(request) : Response.error();
    }
  }
  return new Response(body, { headers: { 'Content-Type': type, 'Content-Length': String(body.byteLength) } });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(SCOPE.pathname.length)) || 'index.html';
  // anything not in the build, version.json above all, goes straight to the site
  if (Object.hasOwn(FILES, path)) event.respondWith(serve(path, request));
});
