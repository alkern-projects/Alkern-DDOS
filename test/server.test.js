'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { handle } = require('../server.js');
const sl = require('../sightline.js');

let server, base;
test.before(async () => {
  server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const req = (p, opt = {}) => new Promise((resolve, reject) => {
  http.request(base + p, opt, res => {
    let body = '';
    res.on('data', c => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, body }));
  }).on('error', reject).end();
});

test('status never contains the token', async () => {
  const r = await req('/api/status');
  assert.strictEqual(r.status, 200);
  if (process.env.SL_API_TOKEN) assert.ok(!r.body.includes(process.env.SL_API_TOKEN));
});

test('foreign Host header is refused', async () => {
  assert.strictEqual((await req('/api/status', { headers: { Host: 'evil.example' } })).status, 403);
});

test('only GET reaches Sightline', async () => {
  assert.strictEqual((await req('/api/sl/alerts', { method: 'POST' })).status, 405);
  assert.throws(() => sl.assertReadOnly('POST'), /read-only/);
  assert.doesNotThrow(() => sl.assertReadOnly('GET'));
});

test('URL cleanup and alert row mapping', () => {
  assert.strictEqual(sl.cleanUrl('192.0.2.10/arborws/'), 'https://192.0.2.10');
  const row = sl.alertRow({ id: '42', type: 'DoS Host Alert', importance: 'high', ongoing: false, start: '2026-10-20T10:00:00', duration: '60',
    resource: { cidr: '203.0.113.5/32', managedObjects: [{ name: 'Cust A' }] }, misuseTypes: ['UDP', 'DNS Amplification'], max_impact_bps: '2000000000' });
  assert.deepStrictEqual([row.importance, row.target, row.bps, row.misuse, row.managedObject, row.stop],
    ['High', '203.0.113.5/32', 2e9, 'UDP, DNS Amplification', 'Cust A', '2026-10-20T10:01:00.000Z']);
});

test('alert filters: importance and up, direction, ongoing, free text', () => {
  const r = { id: '7', importance: 'Medium', direction: 'Incoming', ongoing: true, target: '198.51.100.9/32', managedObject: 'Cust B', misuse: 'TCP SYN', router: 'core-1', type: '' };
  const q = s => new URLSearchParams(s);
  assert.ok(sl.matches(r, q('importance=Medium&direction=Incoming&ongoing=1&q=syn')));
  assert.ok(!sl.matches(r, q('importance=High')));
  assert.ok(!sl.matches(r, q('direction=Outgoing')));
  assert.ok(!sl.matches({ ...r, ongoing: false }, q('ongoing=1')));
  assert.ok(sl.matches(r, q('q=core-1')));
});

test('mitigation row', () => {
  const m = sl.mitigationRow({ id: '5', type: 'tms_mitigation', name: 'x', description: 'Auto%20for%20alert%201', ongoing: true, is_learning: true, learning_cancelled: true, start: '2026-10-19T14:09:51' });
  assert.deepStrictEqual([m.type, m.description, m.learning, m.start], ['TMS', 'Auto for alert 1', false, '2026-10-19T14:09:51Z']);
});

test('read-only guard: allowlist, admin needs action=list, no queue / update', () => {
  for (const p of ['/alerts?format=json', '/traffic?query=x', '/reports/download?name=a', '/admin/routers?action=list', '/admin/tms_ports?action=list', '/admin/managed_object?limit=5']) {
    assert.doesNotThrow(() => sl.assertReadOnly('GET', p), p);
  }
  for (const p of ['/admin/routers?action=update', '/admin/routers', '/admin/devices?action=update', '/admin/managed_object?action=update', '/reports/queue?name=a', '/admin/tms?action=show_schema']) {
    assert.throws(() => sl.assertReadOnly('GET', p), /read-only/, p);
  }
});

test('traffic XML parsing', () => {
  const xml = `<peakflow><query-reply><sample_info duration="300" earliest_bin="1792487400"/>
    <item id="7" name="Bundle-Ether1"><key id="7" name="Bundle-Ether1" snmp_speed="100000000000" router="core-1" description="TO &amp; FROM"/>
    <class type="in"><current value="10"/><avg value="8"/><max value="12"/><pct95 value="11"/><sample value="5|10|12"/></class>
    <class type="out"><current value="3"/><max value="4"/></class></item></query-reply></peakflow>`;
  const t = sl.parseTraffic(xml);
  assert.deepStrictEqual(t.bins, { start: 1792487400000, step: 300000 });
  const i = t.items[0];
  assert.deepStrictEqual([i.name, i.router, i.description, i.speed, i.in.max, i.in.samples, i.out.current], ['Bundle-Ether1', 'core-1', 'TO & FROM', 1e11, 12, [5, 10, 12], 3]);
  assert.throws(() => sl.parseTraffic('<error-list><error>No query specified</error></error-list>'), /No query specified/);
  assert.match(sl.trafficQuery({ period: '24h', unit: 'bps', by: 'router', limit: 10 }), /start_ascii="24 hours ago".*<filter type="router" binby="1"\/>/);
});

test('router secrets never leave the server', () => {
  const r = sl.pick({ name: 'r1', snmp_community: 'c0mm', md5_secret: 's', snmp_authpassword: 'p', snmp_privkey: 'k' }, sl.ROUTER_FIELDS);
  assert.deepStrictEqual(r, { name: 'r1' });
});
