'use strict';
// Alkern DDOS: local server that serves the alerts page and reads NetScout Sightline (read-only).
// The API token is read from .env and never sent to the browser.

const http = require('http');
const fs = require('fs');
const path = require('path');

// .env values take priority over system environment variables of the same name (loaded before sightline.js reads them).
try {
  const vars = require('util').parseEnv(fs.readFileSync(path.join(__dirname, '.env'), 'utf8'));
  for (const [k, v] of Object.entries(vars)) if (v) process.env[k] = v;
} catch { /* no .env: fall back to system environment variables */ }

const sl = require('./sightline.js');

const VERSION = require('./package.json').version;
const PORT = Number(process.env.PORT) || 3300;
const HOST = process.env.HOST || '127.0.0.1';
// React front end (web/, built with esbuild-wasm), built into public/next/ and committed.
const STATIC = { '/': 'public/next/index.html', '/index.html': 'public/next/index.html', '/next/app.js': 'public/next/app.js', '/next/app.css': 'public/next/app.css' };
const MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const loopback = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';

const SL_ROUTES = [
  [/^\/api\/sl\/about$/, () => sl.about()],
  [/^\/api\/sl\/dashboard$/, q => sl.dashboard(q)],
  [/^\/api\/sl\/alerts$/, q => sl.alerts(q)],
  [/^\/api\/sl\/alerts\/(\d{1,15})$/, (q, m) => sl.alert(m[1])],
  [/^\/api\/sl\/mitigations$/, q => sl.mitigations(q)],
  [/^\/api\/sl\/traffic$/, q => sl.traffic(q)],
  [/^\/api\/sl\/inventory\/(routers|tms-ports|managed-objects)$/, (q, m) => sl.inventory(m[1], q)],
  [/^\/api\/sl\/reports$/, () => sl.reports()],
];

function handle(req, res) {
  // Bound to localhost: reject other Host headers (blocks DNS-rebinding use of the token).
  if (loopback && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return send(res, 403, { error: 'Forbidden host' });
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/api/status') {
    // Only whether Sightline is set up and which leader: never the token.
    return send(res, 200, { version: VERSION, demo: sl.demo(), sl: { configured: sl.configured(), console: sl.configured() ? sl.console() : null } });
  }

  if (url.pathname.startsWith('/api/sl/')) {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    if (url.pathname === '/api/sl/reports/download') {
      if (!sl.configured()) return send(res, 503, { error: 'Sightline is not configured' });
      sl.reportDownload(url.searchParams).then(r => {
        res.writeHead(200, { 'Content-Type': r.type, 'Content-Disposition': `attachment; filename="${r.filename}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
        res.end(r.body);
      }).catch(e => send(res, e.status || 500, { error: e.message }));
      return;
    }
    for (const [re, fn] of SL_ROUTES) {
      const m = url.pathname.match(re);
      if (!m) continue;
      if (!sl.configured()) return send(res, 503, { error: 'Sightline is not configured: set SL_URL and SL_API_TOKEN in .env' });
      fn(url.searchParams, m).then(data => send(res, 200, data)).catch(e => send(res, e.status || 500, { error: e.message }));
      return;
    }
    return send(res, 404, { error: 'Not found' });
  }

  const asset = url.pathname.match(/^\/assets\/([a-z0-9-]+\.(?:png|ico|svg))$/);
  const file = req.method === 'GET' && (STATIC[url.pathname] || (asset && 'assets/' + asset[1]));
  if (!file) return send(res, 404, 'Not found', 'text/plain');
  fs.readFile(path.join(__dirname, file), (err, data) =>
    err ? send(res, err.code === 'ENOENT' ? 404 : 500, 'Not found', 'text/plain') : send(res, 200, data, MIME[path.extname(file)]));
}

// `npm test` requires this file; only `node server.js` starts the server.
if (require.main === module) {
  const openBrowser = u => {
    if (process.env.OPEN_BROWSER === '1' && process.platform === 'win32') {
      require('child_process').spawn('cmd', ['/c', 'start', '', u], { detached: true, stdio: 'ignore' }).unref();
    }
  };
  const appUrl = `http://${loopback ? 'localhost' : HOST}:${PORT}`;
  http.createServer(handle).on('error', e => {
    if (e.code === 'EADDRINUSE') {
      console.log(`Alkern DDOS is already running on port ${PORT}.`);
      openBrowser(appUrl);
      process.exit(0);
    }
    throw e;
  }).listen(PORT, HOST, () => {
    console.log(`Alkern DDOS v${VERSION} running at ${appUrl}`);
    console.log(sl.demo() ? 'Demo mode: generated data for a fictional network, no Sightline leader is contacted.'
      : sl.configured() ? `Sightline: ${sl.console()} (read-only)` : 'Sightline not configured: copy .env.example to .env and fill in SL_URL and SL_API_TOKEN.');
    openBrowser(appUrl);
  });
}

module.exports = { handle, STATIC };
