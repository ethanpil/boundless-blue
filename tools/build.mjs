// Builds the live site: bundles src/ into dist/ and puts the new version in index.html and sw.js.
//   cd tools && npm ci && npm run build        (npm run build -- --check: only say whether dist/ is up to date)
// GitHub Pages serves the repository's root as it is, so dist/ is committed. .github/workflows/build.yml rebuilds it
// after a push to main if somebody forgot. For development nothing needs building: tools/serve.py sends dist/*.js to
// the modules in src/.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), check = process.argv.includes('--check');
const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };
const three = path.join(ROOT, 'tools/node_modules/three');
const opts = {
  bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'inline', charset: 'utf8', absWorkingDir: ROOT,
  alias: { three: path.join(three, 'build/three.module.js'), 'three/addons': path.join(three, 'examples/jsm') },
};
const bundle = async (entry, define = {}) => (await build({ ...opts, entryPoints: [entry], define })).outputFiles[0].text;
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

const worker = await bundle('src/worker/world.worker.js');
const main = await bundle('src/main.js', { WORKER_URL: JSON.stringify(`dist/worker.js?v=${hash(worker)}`) });
const start = await bundle('src/start.js');
const V = { start: hash(start), main: hash(main), worker: hash(worker) };

const out = { 'dist/worker.js': worker, 'dist/main.js': main, 'dist/start.js': start };
const sub = (s, re, to) => { if (!re.test(s)) throw new Error('no match for ' + re); return s.replace(re, to); };
let html = read('index.html');
for (const k of ['start', 'main']) html = sub(html, new RegExp(`dist/${k}\\.js(\\?v=\\w+)?`), `dist/${k}.js?v=${V[k]}`);
out['index.html'] = html;
const files = Object.keys(V).map((k) => `dist/${k}.js?v=${V[k]}`);
out['sw.js'] = sub(read('sw.js'), /const FILES = .*;/, `const FILES = ${JSON.stringify(files)};`);

const stale = Object.keys(out).filter((f) => read(f) !== out[f]);
if (check) { console.log(stale.length ? 'out of date: ' + stale.join(', ') : 'up to date'); process.exit(stale.length ? 1 : 0); }
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
for (const f of stale) fs.writeFileSync(path.join(ROOT, f), out[f]);
for (const k in V) console.log(`dist/${k}.js  ${(Buffer.byteLength(out[`dist/${k}.js`]) / 1024) | 0} KB  ${V[k]}`);
console.log(stale.length ? 'written: ' + stale.join(', ') : 'nothing changed');
