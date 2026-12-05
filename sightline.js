'use strict';
// NetScout Sightline (Peakflow SP 9.x): read-only client for the Web Services API (/arborws). Reads alerts only.
// Auth: SL_API_TOKEN = the Web Services API key (Administration > Web Services API, account group custom_system_user1),
// sent as ?api_key=. The key never reaches the browser.

const fs = require('fs');
const https = require('https');
const path = require('path');

// Accepts "host", "https://host/" or ".../api/sp"; always talks HTTPS.
const cleanUrl = u => {
  const v = String(u || '').trim().replace(/\/+$/, '').replace(/\/(api\/sp(\/v\d+)?|arborws)$/i, '');
  return !v ? '' : /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : `https://${v}`;
};
// DEMO=1: no leader, no key, no network. demo.js answers the same API calls with generated data.
const DEMO = /^(1|true|yes|on)$/i.test(String(process.env.DEMO || '').trim());
const demo = DEMO ? require('./demo.js') : null;
const SL = DEMO ? { url: demo.LEADER, token: '' } : { url: cleanUrl(process.env.SL_URL), token: process.env.SL_API_TOKEN || '' };
const configured = () => DEMO || Boolean(SL.token && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(SL.url));

// ---------- TLS ----------
// Sightline leaders usually run a self-signed certificate. Instead of switching TLS checks off, pin it:
// certs/sightline.pem (SL_CA_FILE) is trusted as the root and SL_TLS_FINGERPRINT replaces the host-name check.
const normPin = s => String(s || '').toUpperCase().replace(/[^0-9A-F]/g, '').replace(/(..)(?!$)/g, '$1:');
const PIN = normPin(process.env.SL_TLS_FINGERPRINT);
const CA_FILE = path.resolve(__dirname, process.env.SL_CA_FILE || 'certs/sightline.pem');
let tlsOpts = null;
function tlsOptions() {
  if (tlsOpts) return tlsOpts;
  tlsOpts = {};
  if (fs.existsSync(CA_FILE)) tlsOpts.ca = fs.readFileSync(CA_FILE);
  if (PIN) {
    tlsOpts.checkServerIdentity = (host, cert) => (cert.fingerprint256 === PIN ? undefined
      : Object.assign(new Error(`certificate ${cert.fingerprint256} does not match SL_TLS_FINGERPRINT`), { code: 'ERR_PIN_MISMATCH' }));
  }
  return tlsOpts;
}
const tlsHint = e => {
  const code = String(e.code || e.cause?.code || '');
  if (code === 'ERR_PIN_MISMATCH') return `${e.message} (the leader certificate changed: check it, then run tools/pin-cert.js again)`;
  if (/CERT|SELF_SIGNED|ALTNAME|UNABLE_TO_VERIFY/i.test(code)) return `TLS certificate not trusted (${code}): run "node tools/pin-cert.js" to pin the leader certificate`;
  return e.name === 'TimeoutError' ? 'timed out' : code || e.message;
};

// ---------- HTTP ----------
// GET only, on an allowlist of read functions. The admin functions also take action=update (changes router / TMS /
// device config) and reports/queue runs a report, so admin calls must say action=list and queue is not on the list.
const READ_PATHS = /^\/(alerts|mitigations\/status|traffic|reports\/(configured|results|download)|admin\/(managed_object|routers|tms_ports))$/;
function assertReadOnly(method, p = '/alerts') {
  const u = new URL(p, 'https://x');
  const action = u.searchParams.get('action');
  if (method !== 'GET' || !READ_PATHS.test(u.pathname) || (action && action !== 'list') || (u.pathname.startsWith('/admin/') && u.pathname !== '/admin/managed_object' && action !== 'list')) {
    throw Object.assign(new Error(`Blocked: Alkern DDOS is read-only (${method} ${u.pathname}${action ? ` action=${action}` : ''})`), { status: 403 });
  }
}

function get(p, timeout = 30000, raw = false) {
  assertReadOnly('GET', p);
  if (DEMO) return Promise.resolve().then(() => demo.respond(p, raw));
  return new Promise((resolve, reject) => {
    const req = https.request(`${SL.url}/arborws${p}${p.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(SL.token)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...tlsOptions(),
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('error', reject);
      res.on('end', () => {
        if (raw && res.statusCode === 200) return resolve({ type: res.headers['content-type'] || 'application/octet-stream', body: Buffer.concat(chunks) });
        const text = Buffer.concat(chunks).toString('utf8');
        let data;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(data);
        const hint = res.statusCode === 401 || res.statusCode === 403 ? ' (check SL_API_TOKEN: the Web Services API key, enabled)' : res.statusCode === 404 ? ' (not found)' : '';
        const detail = typeof data === 'string' ? data.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : data?.error || data?.message || '';
        reject(Object.assign(new Error(`Sightline HTTP ${res.statusCode}${hint}${detail ? `: ${String(detail).slice(0, 200)}` : ''}`), { status: res.statusCode === 404 ? 404 : 502 }));
      });
    });
    req.setTimeout(timeout, () => req.destroy(Object.assign(new Error('timed out'), { name: 'TimeoutError' })));
    req.on('error', e => reject(Object.assign(new Error(`Sightline not reachable: ${tlsHint(e)}`), { status: 502 })));
    req.end();
  });
}

// ---------- Alerts ----------
const cap = s => (s ? String(s)[0].toUpperCase() + String(s).slice(1) : '');
// Times come without a zone and are UTC.
const utc = t => (t ? (/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`) : '');

// One /arborws/alerts item -> a flat row for the table. Fields differ per alert type, so everything is optional.
function alertRow(a) {
  const r = a.resource || {};
  const start = utc(a.start);
  const stop = !a.ongoing && start && a.duration ? new Date(Date.parse(start) + Number(a.duration) * 1000).toISOString() : '';
  return {
    id: a.id,
    type: [a.type, a.classification].filter(Boolean).join(' · '),
    importance: cap(a.importance),
    ongoing: Boolean(a.ongoing),
    start,
    stop,
    target: r.cidr || '',
    managedObject: (r.managedObjects || []).map(m => m.name).join(', '),
    misuse: (a.misuseTypes || []).join(', '),
    bps: Number(a.max_impact_bps) || 0,
    pps: Number(a.max_impact_pps) || 0,
    severity: a.severity_pct != null ? Number(a.severity_pct) : null,
    // max_impact_boundary is a router name, or the boundary kind ("network", "managed object"); then the annotations
    // ("... detected by host detection at router "x"") name the router.
    router: (/^(network|managed object)$/i.test(a.max_impact_boundary || '') ? '' : a.max_impact_boundary)
      || (a.annotations || []).map(n => (/at router "([^"]+)"/.exec(n.content || '') || [])[1]).find(Boolean) || '',
    direction: a.direction || '',
    link: `${SL.url}/page?id=host_alert&alert_id=${encodeURIComponent(a.id)}`,
  };
}

const list = data => {
  if (!Array.isArray(data)) throw Object.assign(new Error('Sightline returned no list (is the key enabled?)'), { status: 502 });
  return data;
};

// /arborws has no per-alert or time filter, so the newest SL_ALERT_LIMIT alerts (default 5000, ~1 day here) are
// read once a minute and everything (table, detail, dashboard) is worked out from that window.
const LIMIT = Math.min(Math.max(Number(process.env.SL_ALERT_LIMIT) || 5000, 100), 20000);
const TTL = 60 * 1000;
const cached = (fn) => {
  const c = { at: 0, data: null, pending: null };
  return (fresh = false) => {
    if (!fresh && c.data && Date.now() - c.at < TTL) return Promise.resolve(c.data);
    if (!c.pending) c.pending = fn().then(d => { c.data = d; c.at = Date.now(); return d; }).finally(() => { c.pending = null; });
    return c.pending;
  };
};
const rawAlerts = cached(async () => list(await get(`/alerts?format=json&limit=${LIMIT}`, 120000)));
// Ongoing alerts straight from Sightline's own search ("ongoing"), so long-running ones older than the window show up.
const rawOngoing = cached(async () => list(await get('/alerts?format=json&limit=5000&filter=ongoing', 120000)).filter(a => a.ongoing));
// The default limit is 10; 1000 covers the mitigation history shown in the UI.
const rawMitigations = cached(async () => list(await get('/mitigations/status?format=json&limit=1000', 60000)));

const IMP_RANK = { High: 3, Medium: 2, Low: 1 };
function matches(r, q) {
  const s = (q.get('q') || '').trim().toLowerCase();
  if (q.get('ongoing') === '1' && !r.ongoing) return false;
  if (q.get('importance') && (IMP_RANK[r.importance] || 0) < (IMP_RANK[q.get('importance')] || 0)) return false;
  if (q.get('direction') && r.direction !== q.get('direction')) return false;
  return !s || [r.id, r.target, r.managedObject, r.misuse, r.router, r.type].some(v => String(v).toLowerCase().includes(s));
}

// Newest first, filtered by ongoing / importance (and up) / direction / free text. all=1 returns every match (CSV).
async function alerts(q = new URLSearchParams()) {
  const fresh = q.get('fresh') === '1';
  const [raw, live] = await Promise.all([rawAlerts(fresh), q.get('ongoing') === '1' ? rawOngoing(fresh) : null]);
  const rows = (live || raw).map(alertRow).filter(r => matches(r, q));
  const show = q.get('all') === '1' ? rows : rows.slice(0, 500);
  return { count: rows.length, shown: show.length, window: windowOf(raw), alerts: show, at: new Date().toISOString() };
}
const windowOf = raw => ({ alerts: raw.length, from: utc(raw.at(-1)?.start), to: utc(raw[0]?.start), limit: LIMIT });

// One alert from the window, with the annotations and the impact series for the detail drawer.
async function alert(id) {
  const a = (await rawAlerts()).find(x => x.id === String(id)) || (await rawOngoing()).find(x => x.id === String(id));
  if (!a) throw Object.assign(new Error(`Alert ${id} is not in the newest ${LIMIT} alerts`), { status: 404 });
  return {
    ...alertRow(a),
    threshold: Number(a.threshold) || null,
    unit: a.unit || '',
    fast: Boolean(a.is_fast_detected),
    annotations: (a.annotations || []).map(n => ({ at: utc(n.added), author: n.author || '', text: n.content || '' })),
    points: (a.impact_bps_points || []).map((b, i) => ({ bps: Number(b) || 0, pps: Number(a.impact_pps_points?.[i]) || 0 })),
  };
}

function mitigationRow(m) {
  const start = utc(m.start);
  let desc = m.description || '';
  try { desc = decodeURIComponent(desc); } catch { /* keep as is */ }
  return {
    id: m.id,
    name: m.name || '',
    type: m.type === 'tms_mitigation' ? 'TMS' : m.type === 'flowspec' ? 'Flowspec' : cap(m.type),
    ongoing: Boolean(m.ongoing),
    auto: Boolean(m.is_automitigation),
    learning: Boolean(m.is_learning) && !m.learning_cancelled,
    alertId: m.alert_id || '',
    managedObject: m.managed_object_name || '',
    user: m.user || '',
    description: desc,
    start,
    stop: utc(m.stop),
    duration: Number(m.duration) || 0,
  };
}

async function mitigations(q = new URLSearchParams()) {
  const rows = (await rawMitigations(q.get('fresh') === '1')).map(mitigationRow);
  return { count: rows.length, ongoing: rows.filter(r => r.ongoing).length, mitigations: rows, at: new Date().toISOString() };
}

// ---------- Dashboard ----------
const WIB = 7 * 3600 * 1000;
const bump = (m, k, n = 1) => k && m.set(k, (m.get(k) || 0) + n);
const top = (m, n = 8) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

async function dashboard(q = new URLSearchParams()) {
  const fresh = q.get('fresh') === '1';
  const [raw, live, mit] = await Promise.all([rawAlerts(fresh), rawOngoing(fresh), rawMitigations(fresh).catch(() => [])]);
  const rows = raw.map(alertRow);
  const ongoing = live.map(alertRow);
  const hours = new Map(), misuse = new Map(), targets = new Map(), routers = new Map(), mos = new Map();
  const imp = { High: 0, Medium: 0, Low: 0 }, dir = { Incoming: 0, Outgoing: 0 };
  for (const r of rows) {
    const h = r.start && new Date(Date.parse(r.start) + WIB).toISOString().slice(0, 13);
    if (h) {
      const b = hours.get(h) || { High: 0, Medium: 0, Low: 0 };
      if (r.importance in b) b[r.importance]++;
      hours.set(h, b);
    }
    if (r.importance in imp) imp[r.importance]++;
    if (r.direction in dir) dir[r.direction]++;
    for (const m of r.misuse.split(', ')) bump(misuse, m);
    bump(targets, r.target);
    bump(routers, r.router);
    for (const m of r.managedObject.split(', ')) bump(mos, m);
  }
  const peak = rows.reduce((p, r) => (r.bps > (p?.bps || 0) ? r : p), null);
  const m = mit.map(mitigationRow);
  return {
    window: windowOf(raw),
    kpi: {
      ongoing: ongoing.length,
      ongoingHigh: ongoing.filter(r => r.importance === 'High').length,
      alerts: rows.length,
      high: imp.High,
      targets: targets.size,
      peak: peak && { bps: peak.bps, pps: peak.pps, id: peak.id, target: peak.target },
      mitigations: m.length,
      mitigationsOngoing: m.filter(x => x.ongoing).length,
    },
    // Hour buckets in WIB, oldest first.
    perHour: [...hours.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([h, c]) => ({ hour: `${h}:00`, ...c })),
    importance: imp,
    direction: dir,
    topMisuse: top(misuse),
    topTargets: top(targets),
    topRouters: top(routers),
    topManagedObjects: top(mos),
    ongoingHigh: ongoing.filter(r => r.importance === 'High').sort((a, b) => b.bps - a.bps).slice(0, 10),
    at: new Date().toISOString(),
  };
}

// ---------- Traffic (/arborws/traffic, Peakflow XML query) ----------
const PERIODS = { '1h': '1 hour ago', '6h': '6 hours ago', '24h': '24 hours ago', '7d': '7 days ago', '30d': '30 days ago' };
const SPLITS = ['router', 'interface', 'application', 'protocol', 'country', 'customer', 'aspath', 'tos', 'nexthop'];
const xmlText = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const attrs = s => Object.fromEntries([...String(s || '').matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], xmlText(m[2])]));

function trafficQuery({ period, unit, by, limit }) {
  return '<?xml version="1.0" encoding="utf-8"?><peakflow version="2.0"><query type="traffic">'
    + `<time start_ascii="${PERIODS[period]}" end_ascii="now"/><unit type="${unit}"/><search limit="${limit}" timeout="30"/>`
    + '<class type="in"/><class type="out"/>'
    + (by ? `<filter type="${by}" binby="1"/>` : '')
    + '</query></peakflow>';
}

// Query-reply XML -> { bins: {start, step}, items: [{ name, router, description, speed, in: {current, avg, max, pct95, samples}, out }] }.
function parseTraffic(xml) {
  const err = /<error>([^<]*)<\/error>/.exec(xml);
  if (err) throw Object.assign(new Error(`Sightline traffic query: ${xmlText(err[1])}`), { status: 502 });
  const info = attrs((/<sample_info ([^>]*)\/>/.exec(xml) || [])[1]);
  const items = [...xml.matchAll(/<item ([^>]*)>([\s\S]*?)<\/item>/g)].map(([, head, body]) => {
    const key = attrs((/<key ([^>]*)\/>/.exec(body) || [])[1]);
    const item = { id: key.id || attrs(head).id, name: key.name || attrs(head).name || key.id || '', router: key.router || '', description: key.description || '', speed: Number(key.snmp_speed) || 0 };
    for (const [, type, c] of body.matchAll(/<class type="(\w+)">([\s\S]*?)<\/class>/g)) {
      const v = k => Number((new RegExp(`<${k} value="([^"]*)"`).exec(c) || [])[1]) || 0;
      item[type] = { current: v('current'), avg: v('avg'), max: v('max'), pct95: v('pct95'), samples: ((/<sample value="([^"]*)"/.exec(c) || [])[1] || '').split('|').filter(Boolean).map(Number) };
    }
    return item;
  });
  return { bins: { start: Number(info.earliest_bin) * 1000 || null, step: Number(info.duration) * 1000 || null }, items };
}

const trafficCache = new Map();
async function traffic(q = new URLSearchParams()) {
  const opt = {
    period: PERIODS[q.get('period')] ? q.get('period') : '24h',
    unit: q.get('unit') === 'pps' ? 'pps' : 'bps',
    by: SPLITS.includes(q.get('by')) ? q.get('by') : '',
    limit: Math.min(Math.max(Number(q.get('limit')) || 10, 1), 50),
  };
  const key = JSON.stringify(opt);
  const hit = trafficCache.get(key);
  if (hit && q.get('fresh') !== '1' && Date.now() - hit.at < TTL) return hit.data;
  const xml = await get(`/traffic?format=xml&query=${encodeURIComponent(trafficQuery(opt))}`, 90000);
  const data = { ...opt, ...parseTraffic(typeof xml === 'string' ? xml : ''), splits: SPLITS, at: new Date().toISOString() };
  trafficCache.set(key, { at: Date.now(), data });
  return data;
}

// ---------- Inventory (admin list functions; config, not health) ----------
// Only these fields leave the server: router configs also hold SNMP communities, BGP MD5 secrets and the like.
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== '').map(k => [k, o[k]]));
const ROUTER_FIELDS = ['gid', 'name', 'description', 'tags', 'snmp_ip', 'snmp_version', 'bgp_ip', 'bgp_as', 'local_as', 'flow_export_ip', 'flow_sample_rate',
  'flow_ignored', 'flow_ignored_ipv6', 'collector', 'capability_flowspec', 'capability_blackhole', 'capability_v6', 'mitigation_default_flowspec', 'mitigation_default_blackhole'];
const PORT_FIELDS = ['gid', 'name', 'device', 'type', 'description', 'address', 'address_v6', 'nexthop', 'nexthop_v6', 'snmp_id', 'vlan', 'physical_ports', 'action_mitigate', 'parent'];
const MO_FIELDS = ['gid', 'name', 'description', 'tags', 'family', 'match_type', 'match', 'parent_name', 'num-children', 'autodetected', 'business_type'];

// All pages of an admin list (limit 500 per page, at most 20 pages).
async function adminList(p) {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const body = await get(`${p}${p.includes('?') ? '&' : '?'}limit=500&page=${page}`, 60000);
    const rows = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : null;
    if (!rows) throw Object.assign(new Error('Sightline returned no list (the key\'s account group may not allow it)'), { status: 502 });
    out.push(...rows);
    if (rows.length < 500) break;
  }
  return out;
}
const INV_TTL = 10 * 60 * 1000;
const inventoryCache = new Map();
const INVENTORY = {
  routers: { path: '/admin/routers?action=list', fields: ROUTER_FIELDS },
  'tms-ports': { path: '/admin/tms_ports?action=list', fields: PORT_FIELDS },
  'managed-objects': { path: '/admin/managed_object', fields: MO_FIELDS },
};
async function inventory(kind, q = new URLSearchParams()) {
  const def = INVENTORY[kind];
  if (!def) throw Object.assign(new Error('Unknown inventory'), { status: 404 });
  const hit = inventoryCache.get(kind);
  if (hit && q.get('fresh') !== '1' && Date.now() - hit.at < INV_TTL) return hit.data;
  const rows = (await adminList(def.path)).map(r => pick(r, def.fields));
  const data = { kind, count: rows.length, rows, at: new Date().toISOString() };
  inventoryCache.set(kind, { at: Date.now(), data });
  return data;
}

// ---------- Reports (wizard reports: list, results, download; never queue) ----------
async function reports() {
  const [configured, results] = await Promise.all([get('/reports/configured?format=json&limit=500'), get('/reports/results?format=json&limit=500')]);
  return {
    configured: list(configured).map(r => pick(r, ['id', 'name', 'type', 'description', 'schedule', 'recipient', 'last_changed_by'])),
    results: list(results).map(r => ({ ...pick(r, ['id', 'name', 'type', 'description', 'request_time', 'requested_by']), at: utc(r.request_time_iso), query: (r.query_type || []).join(', ') })),
  };
}
const FORMATS = { pdf: 'PDF', csv: 'CSV', xml: 'XML' };
async function reportDownload(q) {
  const name = String(q.get('name') || '');
  const time = String(q.get('time') || 'last');
  const format = FORMATS[String(q.get('format') || '').toLowerCase()];
  if (!name || name.length > 200 || !format || !/^(last|\d{1,12}(\.\d{1,6})?)$/.test(time)) throw Object.assign(new Error('name, time (last or epoch) and format (pdf, csv, xml) are needed'), { status: 400 });
  const r = await get(`/reports/download?${new URLSearchParams({ name, request_time: time, format })}`, 120000, true);
  if (!r.body?.length) throw Object.assign(new Error('Sightline returned an empty report'), { status: 502 });
  // Errors come back with HTTP 200, as {"errors": [...]} or an XML <error-list>.
  const head = r.body.subarray(0, 4000).toString('utf8');
  const err = /^\s*\{\s*"errors"/.test(head) ? (() => { try { return JSON.parse(r.body.toString('utf8')).errors.join('; '); } catch { return head; } })()
    : (/<error-list>\s*<error>([^<]*)<\/error>/.exec(head) || [])[1];
  if (err) throw Object.assign(new Error(`Sightline: ${xmlText(err)}${/Unknown report/.test(err) ? ' (only wizard reports can be downloaded; classic reports cannot)' : ''}`), { status: 404 });
  return { ...r, filename: `${name.replace(/[^\w.-]+/g, '_')}-${time}.${format.toLowerCase()}` };
}

// Key check: reading one alert succeeds only with a valid, enabled key.
async function about() {
  list(await get('/alerts?format=json&limit=1'));
  return { ok: true, version: '' };
}

module.exports = {
  configured, demo: () => DEMO, alerts, alert, mitigations, dashboard, traffic, inventory, reports, reportDownload, about,
  alertRow, mitigationRow, matches, parseTraffic, trafficQuery, pick, ROUTER_FIELDS, assertReadOnly, cleanUrl, console: () => SL.url,
};
