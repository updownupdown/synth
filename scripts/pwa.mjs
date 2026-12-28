// Runs after `vite build`: stamps the build number into the page, lists every file of the build with its content hash in the
// offline worker, and writes version.json, which an open app compares itself with. No dependencies. See docs/PWA.md.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.wasm': 'application/wasm',
};
const PLACE = '<meta name="synth-build" content="dev" />';

export function stamp(dist, { n, at }) {
  const build = { n: String(n), id: `${n}-${Date.parse(at).toString(36)}`, at };
  const page = join(dist, 'index.html');
  const html = readFileSync(page, 'utf8');
  if (!html.includes(PLACE)) throw new Error(`index.html has lost its ${PLACE}`);
  writeFileSync(page, html.replace(PLACE, `<meta name="synth-build" content="${build.n} ${build.id} ${build.at}" />`));

  const files = {};
  const paths = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(dist, join(f.parentPath, f.name)).split(sep).join('/'))
    .filter((p) => p !== 'sw.js' && p !== 'version.json' && !p.endsWith('.map') && !p.split('/').pop().startsWith('.'))
    .sort();
  for (const path of paths) {
    const hash = createHash('sha256').update(readFileSync(join(dist, path))).digest('hex').slice(0, 32);
    files[path] = [hash, TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'];
  }
  const worker = readFileSync(fileURLToPath(new URL('../src/pwa/sw.js', import.meta.url)), 'utf8')
    .replace('__BUILD__', () => JSON.stringify(build))
    .replace('__FILES__', () => JSON.stringify(files));
  writeFileSync(join(dist, 'sw.js'), worker);
  writeFileSync(join(dist, 'version.json'), JSON.stringify(build));
  return { build, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  // the number of the GitHub Actions run that made the build; builds made elsewhere have none
  const { build, files } = stamp(dist, { n: process.env.GITHUB_RUN_NUMBER ?? 'local', at: new Date().toISOString() });
  console.log(`build ${build.n} (${build.id}): ${Object.keys(files).length} files listed for offline use`);
}
