import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ is missing or empty — run `npm run build` first.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// Hashed assets are immutable; the shell and SW must always revalidate.
function cacheControl(urlPath) {
  if (urlPath.startsWith('/assets/') && /-[a-z0-9]{8,}\./i.test(urlPath)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'no-cache';
}

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  // Resolve inside dist only — reject anything that escapes it.
  let file = path.join(dist, urlPath);
  if (!file.startsWith(dist)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');

  // SPA fallback: unknown non-asset paths render the app shell.
  if (!fs.existsSync(file)) {
    if (path.extname(urlPath)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    file = path.join(dist, 'index.html');
  }

  const headers = {
    'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'cache-control': cacheControl(urlPath),
  };
  if (urlPath === '/sw.js') headers['service-worker-allowed'] = '/';

  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});

server.listen(port, host, () => {
  const nets = os.networkInterfaces();
  const lan = Object.values(nets)
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => n.address);

  console.log(`\n  MindGrid is running\n`);
  console.log(`  Local:    http://localhost:${port}`);
  for (const ip of lan) console.log(`  Network:  http://${ip}:${port}`);
  if (!lan.length) console.log('  Network:  (no LAN interface detected)');
  console.log(`\n  Open the Network URL in Safari on your iPhone (same Wi-Fi),`);
  console.log(`  then Share → Add to Home Screen to install.\n`);
});
