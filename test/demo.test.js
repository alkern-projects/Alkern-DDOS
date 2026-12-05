'use strict';
// DEMO=1: every page's API route answers from generated data, with all outbound network calls blocked.
// node --test runs each file in its own process, so the environment set here does not leak into other tests.
process.env.DEMO = '1';
delete process.env.SL_URL;
delete process.env.SL_API_TOKEN;

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');

// Any attempt to reach the outside world fails the test.
const outbound = [];
const block = what => (...args) => { outbound.push(what); throw new Error(`network call in demo mode: ${what}`); };
https.request = block('https.request');
https.get = block('https.get');
const LOCAL = /^(127\.0\.0\.1|localhost|::1)$/;
const lookup = dns.lookup;
dns.lookup = function (host, ...args) {
  if (!LOCAL.test(host)) { outbound.push(`dns ${host}`); throw new Error('network call in demo mode'); }
  return lookup.call(this, host, ...args);
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = typeof args[0] === 'object' ? args[0] : { port: args[0], host: args[1] };
  if (o.host && !LOCAL.test(o.host)) { outbound.push(`connect ${o.host}`); throw new Error('network call in demo mode'); }
  return connect.apply(this, args);
};

const { handle } = require('../server.js');
const DOCS = /^(192\.0\.2|198\.51\.100|203\.0\.113)\./;

let server, base;
test.before(async () => {
  server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const get = p => new Promise((resolve, reject) => {
  http.get(base + p, res => {
    const chunks = [];
    res.on('data', c => chunks.push(c));
    res.on('end', () => {
      const body = Buffer.concat(chunks);
      let json = null;
      try { json = JSON.parse(body.toString('utf8')); } catch { /* binary download */ }
      resolve({ status: res.statusCode, headers: res.headers, body, json });
    });
  }).on('error', reject);
});

test('status says demo and configured, without a key', async () => {
  const r = await get('/api/status');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.demo, true);
  assert.strictEqual(r.json.sl.configured, true);
});

test('dashboard has a full window, ongoing alerts and a peak', async () => {
  const d = (await get('/api/sl/dashboard')).json;
  assert.ok(d.kpi.alerts > 300, `alerts ${d.kpi.alerts}`);
  assert.ok(d.kpi.ongoing >= 3 && d.kpi.ongoingHigh >= 1);
  assert.ok(d.kpi.peak.bps > 1e10);
  assert.ok(d.perHour.length >= 24);
  assert.ok(d.topMisuse.length && d.topTargets.length && d.topRouters.length && d.topManagedObjects.length);
});

test('alerts, filters and the alert drawer', async () => {
  const all = (await get('/api/sl/alerts?ongoing=0')).json;
  assert.ok(all.count > 300);
  for (const a of all.alerts) assert.match(a.target, DOCS);
  const high = (await get('/api/sl/alerts?ongoing=0&importance=High')).json;
  assert.ok(high.count > 0 && high.alerts.every(a => a.importance === 'High'));
  const live = (await get('/api/sl/alerts?ongoing=1')).json;
  assert.ok(live.count >= 3 && live.alerts.every(a => a.ongoing));
  const one = (await get(`/api/sl/alerts/${live.alerts[0].id}`)).json;
  assert.ok(one.points.length >= 8 && one.annotations.length >= 1 && one.threshold > 0);
});

test('mitigations, traffic, inventory and reports', async () => {
  const m = (await get('/api/sl/mitigations')).json;
  assert.ok(m.count > 10 && m.ongoing > 0);
  for (const by of ['', 'router', 'interface', 'application', 'customer']) {
    const t = (await get(`/api/sl/traffic?period=24h&by=${by}`)).json;
    assert.ok(t.items.length > 0 && t.items[0].in.samples.length > 10 && t.bins.step > 0, by);
  }
  for (const kind of ['routers', 'tms-ports', 'managed-objects']) {
    const inv = await get(`/api/sl/inventory/${kind}`);
    assert.ok(inv.json.count > 0, kind);
    assert.ok(!/not-sent-to-the-browser/.test(inv.body.toString()), `${kind} leaks a secret field`);
  }
  const rep = (await get('/api/sl/reports')).json;
  assert.ok(rep.configured.length && rep.results.length);
  const pdf = await get(`/api/sl/reports/download?name=${encodeURIComponent(rep.configured[0].name)}&time=last&format=pdf`);
  assert.strictEqual(pdf.status, 200);
  assert.strictEqual(pdf.body.subarray(0, 5).toString(), '%PDF-');
});

test('the read-only guard still applies in demo mode', async () => {
  assert.strictEqual((await get('/api/sl/nothing')).status, 404);
  assert.throws(() => require('../sightline.js').assertReadOnly('GET', '/admin/routers?action=update'), /read-only/);
});

test('no outbound network call was made', () => {
  assert.deepStrictEqual(outbound, []);
});
