import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, 'dist');
const publicDir = path.join(root, 'public');

const watch = process.argv.includes('--watch');
const serve = process.argv.includes('--serve');
const dev = watch || serve;

/** Recursively copy a directory, skipping the HTML template we post-process. */
function copyDir(from, to, skip = new Set()) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst, skip);
    else fs.copyFileSync(src, dst);
  }
}

/** List every emitted file under dist as a root-relative URL path. */
function walkUrls(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkUrls(full, base));
    else out.push('/' + path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

async function build() {
  fs.rmSync(outdir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outdir, 'assets'), { recursive: true });

  const result = await esbuild.build({
    entryPoints: [path.join(root, 'src/main.ts')],
    bundle: true,
    format: 'esm',
    target: ['es2020', 'safari14'],
    platform: 'browser',
    outdir: path.join(outdir, 'assets'),
    entryNames: dev ? 'app' : 'app-[hash]',
    assetNames: 'media/[name]-[hash]',
    minify: !dev,
    sourcemap: dev ? 'inline' : false,
    metafile: true,
    legalComments: 'none',
    define: { __DEV__: String(dev) },
    loader: { '.png': 'file', '.svg': 'dataurl', '.woff2': 'file' },
  });

  // Resolve the hashed JS/CSS filenames esbuild produced.
  const outputs = Object.keys(result.metafile.outputs);
  const js = outputs.find((f) => f.endsWith('.js'));
  const css = outputs.find((f) => f.endsWith('.css'));
  const jsUrl = '/' + path.relative(outdir, path.resolve(root, js)).split(path.sep).join('/');
  const cssUrl = css
    ? '/' + path.relative(outdir, path.resolve(root, css)).split(path.sep).join('/')
    : null;

  copyDir(publicDir, outdir, new Set(['index.html', 'sw.js']));

  // index.html: inject hashed asset URLs.
  let html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  html = html
    .replace('%APP_CSS%', cssUrl ? `<link rel="stylesheet" href="${cssUrl}">` : '')
    .replace('%APP_JS%', `<script type="module" src="${jsUrl}"></script>`);
  fs.writeFileSync(path.join(outdir, 'index.html'), html);

  // Service worker: stamp a build-unique cache name and the precache manifest.
  const precache = walkUrls(outdir).filter(
    (u) => !u.endsWith('.map') && u !== '/sw.js'
  );
  const version = crypto
    .createHash('sha256')
    .update(precache.join('|') + fs.readFileSync(path.resolve(root, js)))
    .digest('hex')
    .slice(0, 12);

  const sw = fs
    .readFileSync(path.join(publicDir, 'sw.js'), 'utf8')
    .replace('%CACHE_VERSION%', version)
    .replace('%PRECACHE%', JSON.stringify(['/', ...precache], null, 2));
  fs.writeFileSync(path.join(outdir, 'sw.js'), sw);

  const bytes = fs.statSync(path.resolve(root, js)).size;
  console.log(
    `✓ built dist/  js ${(bytes / 1024).toFixed(1)}kB` +
      (cssUrl ? `  css ${(fs.statSync(path.resolve(root, css)).size / 1024).toFixed(1)}kB` : '') +
      `  sw ${version}`
  );
}

await build();

if (watch) {
  const ctx = await esbuild.context({ entryPoints: [], bundle: false });
  await ctx.dispose();
  fs.watch(path.join(root, 'src'), { recursive: true }, debounce(build, 80));
  fs.watch(publicDir, { recursive: true }, debounce(build, 80));
  console.log('… watching src/ and public/');
}

if (serve) {
  await import('./serve.mjs');
}

function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a).catch(console.error), ms);
  };
}
