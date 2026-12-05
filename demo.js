'use strict';
// Demo mode (DEMO=1): answers the Web Services API calls from sightline.js with generated data for a fictional
// ISP ("Acme Networks"), so the app can be tried without a Sightline leader. Nothing here touches the network.
//
// The answers have the same shape as the real leader's (JSON for alerts, mitigations, admin lists and reports,
// Peakflow XML for traffic), so the normal parsing code in sightline.js runs unchanged. The data is seeded: the
// same alerts, targets and IDs every time, with times placed relative to now.
//
// Only documentation address space is used (RFC 5737: 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24),
// private-use documentation ASNs (RFC 5398: 64496-64511) and example.net host names.

const SEED = 0x5eed1e;
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const LOCAL_OFFSET = 7 * HOUR; // the UI shows times in UTC+7, so the traffic curve peaks in that evening

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const noise = (...k) => rng(hash(k.join('|')))();
const pickW = (r, list) => { const total = list.reduce((s, x) => s + x[1], 0); let v = r() * total; for (const x of list) if ((v -= x[1]) < 0) return x[0]; return list[0][0]; };
const pick = (r, list) => list[Math.floor(r() * list.length)];
const between = (r, a, b) => a + r() * (b - a);
const ts = ms => new Date(ms).toISOString().slice(0, 19); // Sightline sends UTC without a zone
const round = (n, step) => Math.round(n / step) * step;

// ---------- The fictional network ----------
const ROUTERS = [
  { name: 'edge-r1.example.net', desc: 'Edge, transit AS64497 / AS64498', ip: '192.0.2.1', share: 0.27 },
  { name: 'edge-r2.example.net', desc: 'Edge, transit AS64499', ip: '192.0.2.2', share: 0.22 },
  { name: 'peer-r1.example.net', desc: 'Peering, IX fabric', ip: '192.0.2.3', share: 0.19 },
  { name: 'border-r1.example.net', desc: 'Border, hosting data centre A', ip: '192.0.2.4', share: 0.14 },
  { name: 'border-r2.example.net', desc: 'Border, hosting data centre B', ip: '192.0.2.5', share: 0.1 },
  { name: 'core-r1.example.net', desc: 'Core, aggregation', ip: '192.0.2.6', share: 0.08 },
];
const EDGE = [['edge-r1.example.net', 5], ['edge-r2.example.net', 4], ['peer-r1.example.net', 3], ['border-r1.example.net', 2], ['border-r2.example.net', 1]];

const MOS = [
  { name: 'Hosting-DC-A', prefix: '203.0.113.0/25', family: 'customer', type: 'Hosting', tags: 'hosting, dc-a' },
  { name: 'Hosting-DC-B', prefix: '203.0.113.128/26', family: 'customer', type: 'Hosting', tags: 'hosting, dc-b' },
  { name: 'Cloud-Edge', prefix: '203.0.113.192/26', family: 'customer', type: 'Cloud', tags: 'cloud' },
  { name: 'Customer-Retail-01', prefix: '198.51.100.0/26', family: 'customer', type: 'Broadband', tags: 'retail' },
  { name: 'Customer-Retail-02', prefix: '198.51.100.64/26', family: 'customer', type: 'Broadband', tags: 'retail' },
  { name: 'Customer-Retail-03', prefix: '198.51.100.128/26', family: 'customer', type: 'Broadband', tags: 'retail' },
  { name: 'Customer-Enterprise-01', prefix: '198.51.100.192/27', family: 'customer', type: 'Enterprise', tags: 'enterprise, sla-gold' },
  { name: 'Customer-Enterprise-02', prefix: '198.51.100.224/27', family: 'customer', type: 'Enterprise', tags: 'enterprise' },
  { name: 'Gaming-Platform', prefix: '192.0.2.64/26', family: 'customer', type: 'Content', tags: 'gaming, sla-gold' },
  { name: 'DNS-Resolvers', prefix: '192.0.2.128/27', family: 'customer', type: 'Infrastructure', tags: 'infra, dns' },
  { name: 'Mail-Cluster', prefix: '192.0.2.160/28', family: 'customer', type: 'Infrastructure', tags: 'infra' },
];
const PARENT = { 'Hosting-DC-A': 'Hosting', 'Hosting-DC-B': 'Hosting', 'Cloud-Edge': 'Hosting', 'Customer-Retail-01': 'Retail', 'Customer-Retail-02': 'Retail',
  'Customer-Retail-03': 'Retail', 'Customer-Enterprise-01': 'Enterprise', 'Customer-Enterprise-02': 'Enterprise' };

// Targets with a fixed host and managed object; a handful of them draw most of the attacks.
const TARGETS = [
  ['192.0.2.77', 'Gaming-Platform', 14], ['203.0.113.10', 'Hosting-DC-A', 11], ['203.0.113.45', 'Hosting-DC-A', 8], ['192.0.2.80', 'Gaming-Platform', 7],
  ['203.0.113.140', 'Hosting-DC-B', 6], ['198.51.100.23', 'Customer-Retail-01', 5], ['203.0.113.201', 'Cloud-Edge', 5], ['198.51.100.200', 'Customer-Enterprise-01', 4],
  ['192.0.2.130', 'DNS-Resolvers', 4], ['203.0.113.12', 'Hosting-DC-A', 3], ['198.51.100.97', 'Customer-Retail-02', 3], ['198.51.100.150', 'Customer-Retail-03', 3],
  ['203.0.113.163', 'Hosting-DC-B', 2], ['198.51.100.230', 'Customer-Enterprise-02', 2], ['192.0.2.165', 'Mail-Cluster', 2], ['198.51.100.41', 'Customer-Retail-01', 2],
  ['203.0.113.88', 'Hosting-DC-A', 2], ['198.51.100.180', 'Customer-Retail-03', 1], ['203.0.113.222', 'Cloud-Edge', 1], ['198.51.100.71', 'Customer-Retail-02', 1],
].map(([ip, mo, w]) => [{ ip, mo }, w]);

// Misuse sets with the average packet size (bytes) that turns bps into pps.
const ATTACKS = [
  [{ misuse: ['UDP', 'DNS Amplification'], pkt: 1150 }, 20],
  [{ misuse: ['UDP', 'NTP Amplification'], pkt: 470 }, 12],
  [{ misuse: ['TCP SYN'], pkt: 60, pps: true }, 14],
  [{ misuse: ['UDP'], pkt: 900 }, 12],
  [{ misuse: ['ICMP'], pkt: 1000 }, 7],
  [{ misuse: ['UDP', 'IP Fragmentation', 'DNS Amplification'], pkt: 1300 }, 8],
  [{ misuse: ['UDP', 'SSDP Amplification'], pkt: 320 }, 5],
  [{ misuse: ['UDP', 'CLDAP Amplification'], pkt: 1400 }, 4],
  [{ misuse: ['TCP ACK'], pkt: 64, pps: true }, 5],
  [{ misuse: ['TCP RST'], pkt: 60, pps: true }, 2],
  [{ misuse: ['Total Traffic', 'UDP'], pkt: 800 }, 6],
  [{ misuse: ['UDP', 'Memcached Amplification'], pkt: 1400 }, 2],
];
const OUTGOING = [[{ misuse: ['TCP SYN'], pkt: 60, pps: true }, 3], [{ misuse: ['UDP'], pkt: 600 }, 2], [{ misuse: ['DNS'], pkt: 90, pps: true }, 1]];

const NOTES = [
  'Customer NOC informed by phone, they confirm the target is a game server.',
  'Traffic sourced mostly from AS64501 and AS64503. Watching.',
  'Diverted to TMS, clean traffic back to normal latency.',
  'Same target as yesterday evening. Asked the customer to review exposed services.',
  'Upstream notified (ticket opened with AS64497).',
  'Reflectors are open resolvers; sample list attached to the ticket.',
];

// ---------- Alerts ----------
// Every clock hour has its own seed, so an alert keeps its ID and contents while the window moves on.
// IDs grow with time: 50 slots per hour (at most 39 used).
const hourId = h => (h / HOUR - 480000) * 50;

function makeAlerts(now) {
  const alerts = [];
  const end = now - 3 * MIN;
  for (let h = Math.floor((end - 26 * HOUR) / HOUR) * HOUR; h < end; h += HOUR) {
    const r = rng(hash(`${SEED}:${h}`));
    const local = new Date(h + LOCAL_OFFSET).getUTCHours();
    const busy = 0.55 + 0.45 * Math.sin(((local - 14) / 24) * 2 * Math.PI); // most attacks in the evening
    const n = Math.round(9 + 22 * busy + r() * 8);
    const times = Array.from({ length: n }, () => h + r() * HOUR).sort((a, b) => a - b);
    times.forEach((t, i) => { const a = makeAlert(r, hourId(h) + i, t, now); if (t < end) alerts.push(a); });
  }
  // A few long attacks running right now, with the biggest one of the window among them.
  const live = [
    { ago: 47, target: TARGETS[0][0], attack: ATTACKS[0][0], imp: 'high', peak: 84e9 },
    { ago: 31, target: TARGETS[1][0], attack: ATTACKS[2][0], imp: 'high', peak: 21e9 },
    { ago: 18, target: TARGETS[4][0], attack: ATTACKS[1][0], imp: 'high', peak: 12.4e9 },
    { ago: 12, target: TARGETS[5][0], attack: ATTACKS[3][0], imp: 'medium', peak: 3.1e9 },
    { ago: 6, target: TARGETS[8][0], attack: ATTACKS[5][0], imp: 'medium', peak: 2.2e9 },
    { ago: 3, target: TARGETS[10][0], attack: ATTACKS[4][0], imp: 'low', peak: 640e6 },
  ];
  for (const [k, l] of live.entries()) {
    const t = now - l.ago * MIN;
    alerts.push(makeAlert(rng(SEED + 100 + k), hourId(Math.floor(t / HOUR) * HOUR) + 40 + k, t, now, { ...l, ongoing: true }));
  }
  return alerts.sort((a, b) => b._t - a._t);
}

function makeAlert(r, id, t, now, force = {}) {
  const outgoing = !force.target && r() < 0.08;
  const target = force.target || pickW(r, TARGETS);
  const attack = force.attack || pickW(r, outgoing ? OUTGOING : ATTACKS);
  const imp = force.imp || pickW(r, [['low', 57], ['medium', 31], ['high', 11]]);
  const kind = outgoing ? 'DoS Host Alert' : pickW(r, [['DoS Host Alert', 82], ['DoS Profiled Router Alert', 11], ['DoS Profiled Network Alert', 7]]);
  const mo = MOS.find(m => m.name === target.mo);
  const cidr = kind === 'DoS Profiled Network Alert' ? mo.prefix : `${target.ip}/32`;
  const peak = force.peak || round(imp === 'high' ? between(r, 6e9, 48e9) : imp === 'medium' ? between(r, 1.2e9, 7e9) : between(r, 150e6, 1.4e9), 1e6);
  const pps = Math.round(peak / (attack.pkt * 8));
  const sev = imp === 'high' ? between(r, 420, 980) : imp === 'medium' ? between(r, 210, 400) : between(r, 105, 195);
  const unit = attack.pps ? 'pps' : 'bps';
  const threshold = Math.round((unit === 'pps' ? pps : peak) / (sev / 100));
  const ongoing = Boolean(force.ongoing);
  // Finished alerts end before now (an alert that would still run is cut short instead of left open).
  const duration = ongoing ? Math.round((now - t) / 1000)
    : Math.max(60, Math.min(Math.round((imp === 'high' ? between(r, 12, 75) : between(r, 3, 28)) * 60), Math.round((now - t) / 1000) - 60));
  const router = pickW(r, EDGE);
  const fast = r() < 0.35;
  const npts = Math.max(8, Math.min(72, Math.round(duration / 60)));
  const shape = impactShape(r, npts, ongoing);
  const bps = shape.map(v => Math.round(v * peak));
  const annotations = [{
    added: ts(t + 40 * 1000), author: 'auto-annotation',
    content: `The "${attack.misuse[0]}" host alert signature severity rate being monitored is ${fmt(unit === 'pps' ? pps : peak, unit)}; detected by ${fast ? 'fast flood detection' : 'host detection'} at router "${router}"`,
  }];
  if (imp === 'high' && !outgoing) {
    annotations.unshift({ added: ts(t + 2 * MIN), author: 'auto-mitigation', content: `TMS mitigation "Auto-Mitigation ${id}" started for ${cidr}.` });
    if (r() < 0.45) annotations.unshift({ added: ts(t + between(r, 6, 14) * MIN), author: 'noc-oncall', content: pick(r, NOTES) });
  }
  return {
    _t: t,
    id: String(id),
    type: kind,
    classification: imp === 'high' && r() < 0.6 ? 'Verified Attack' : 'Possible Attack',
    importance: imp,
    ongoing,
    start: ts(t),
    duration: String(duration),
    direction: outgoing ? 'Outgoing' : 'Incoming',
    resource: { cidr, managedObjects: [{ name: mo.name, gid: String(1000 + MOS.indexOf(mo)) }] },
    misuseTypes: attack.misuse,
    max_impact_bps: String(peak),
    max_impact_pps: String(pps),
    max_impact_boundary: kind === 'DoS Profiled Network Alert' ? 'network' : router,
    severity_pct: String(Math.round(sev)),
    threshold: String(threshold),
    unit,
    is_fast_detected: fast,
    impact_bps_points: bps,
    impact_pps_points: bps.map(b => Math.round(b / (attack.pkt * 8))),
    annotations: annotations.filter(n => Date.parse(`${n.added}Z`) < now),
  };
}

// Ramp up, a noisy plateau (sometimes a second wave), then a ramp down unless the attack is still running.
function impactShape(r, n, ongoing) {
  const up = Math.max(1, Math.round(n * between(r, 0.08, 0.2)));
  const down = ongoing ? 0 : Math.max(1, Math.round(n * between(r, 0.1, 0.25)));
  const wave = r() < 0.4 ? Math.floor(between(r, up + 1, n - down - 1)) : -1;
  const v = [];
  for (let i = 0; i < n; i++) {
    let x = i < up ? (i + 1) / (up + 1) : i >= n - down ? (n - i) / (down + 1) : between(r, 0.62, 0.92);
    if (wave > 0 && Math.abs(i - wave) < 3) x = Math.max(x, 1 - Math.abs(i - wave) * 0.12);
    v.push(x);
  }
  const top = v.indexOf(Math.max(...v));
  v[top] = 1;
  return v;
}

function fmt(n, unit) {
  const k = ['', 'K', 'M', 'G', 'T'];
  let i = 0;
  while (n >= 1000 && i < k.length - 1) { n /= 1000; i++; }
  return `${n.toFixed(n < 10 && i ? 2 : 1)} ${k[i]}${unit}`;
}

// One long-running alert that started before the window: only Sightline's "ongoing" search returns it.
function oldOngoing(now) {
  const t = now - 31 * HOUR - 17 * MIN;
  const a = makeAlert(rng(SEED + 7), hourId(Math.floor(t / HOUR) * HOUR) + 46, t, now, { target: TARGETS[11][0], attack: ATTACKS[10][0], imp: 'medium', peak: 1.9e9, ongoing: true });
  return a;
}

// ---------- Mitigations ----------
function makeMitigations(alerts, now) {
  const r = rng(SEED + 1);
  const out = [];
  let id = 7310;
  for (const a of [...alerts].reverse()) {
    if (a.importance !== 'high' || a.direction !== 'Incoming') continue;
    const start = Math.min(a._t + between(r, 1, 3) * MIN, now - 20 * 1000);
    const ongoing = a.ongoing;
    const dur = ongoing ? (now - start) / 1000 : Math.max(0, Math.min(Number(a.duration) + between(r, 4, 15) * 60, (now - start) / 1000 - 10));
    out.push({
      id: String(id++), name: `Auto-Mitigation ${a.id}`, type: 'tms_mitigation', ongoing, is_automitigation: true,
      is_learning: false, learning_cancelled: false, alert_id: a.id, managed_object_name: a.resource.managedObjects[0].name, user: 'auto-mitigation',
      description: encodeURIComponent(`Auto-mitigation for alert ${a.id} (${a.misuseTypes.join(', ')})`),
      start: ts(start), stop: ongoing ? '' : ts(start + dur * 1000), duration: String(Math.round(dur)),
    });
    if (r() < 0.22 && /Amplification/.test(a.misuseTypes.join())) {
      const port = /NTP/.test(a.misuseTypes.join()) ? 123 : /SSDP/.test(a.misuseTypes.join()) ? 1900 : /CLDAP/.test(a.misuseTypes.join()) ? 389 : 53;
      const fs = Math.min(start + between(r, 4, 9) * MIN, now - 20 * 1000);
      const fdur = ongoing ? (now - fs) / 1000 : Math.max(0, Math.min(Number(a.duration) * 0.7, (now - fs) / 1000 - 10));
      out.push({
        id: String(id++), name: `Flowspec ${a.resource.cidr} UDP src ${port}`, type: 'flowspec', ongoing, is_automitigation: false,
        alert_id: a.id, managed_object_name: a.resource.managedObjects[0].name, user: 'netops',
        description: encodeURIComponent(`Rate-limit UDP source port ${port} toward ${a.resource.cidr} at the edge`),
        start: ts(fs), stop: ongoing ? '' : ts(fs + fdur * 1000), duration: String(Math.round(fdur)),
      });
    }
  }
  // Older history (before the alert window), as Sightline keeps it.
  for (let i = 0; i < 26; i++) {
    const start = now - 27 * HOUR - between(r, 0, 6 * DAY);
    const t = pickW(r, TARGETS), tms = r() < 0.75, d = between(r, 10, 140) * 60, aid = String(hourId(Math.floor(start / HOUR) * HOUR) + (i % 30));
    out.push({
      id: String(5900 + i), name: tms ? `Auto-Mitigation ${aid}` : `Flowspec ${t.ip}/32 drop UDP frag`, type: tms ? 'tms_mitigation' : 'flowspec',
      ongoing: false, is_automitigation: tms, is_learning: false, alert_id: tms ? aid : '', managed_object_name: t.mo,
      user: tms ? 'auto-mitigation' : 'netops', description: encodeURIComponent(tms ? 'Auto-mitigation' : `Drop fragmented UDP toward ${t.ip}`),
      start: ts(start), stop: ts(start + d * 1000), duration: String(Math.round(d)),
    });
  }
  // A learning-mode countermeasure set kept running on the DNS resolvers.
  out.push({ id: String(id++), name: 'DNS-Resolvers baseline', type: 'tms_mitigation', ongoing: true, is_automitigation: false, is_learning: true, learning_cancelled: false,
    managed_object_name: 'DNS-Resolvers', user: 'netops', description: encodeURIComponent('Learning baseline for DNS authentication countermeasure'),
    start: ts(now - 3 * DAY - 2 * HOUR), stop: '', duration: String(Math.round((3 * DAY + 2 * HOUR) / 1000)) });
  return out.sort((a, b) => b.start.localeCompare(a.start));
}

// ---------- Traffic (Peakflow XML query reply) ----------
const PERIOD = { '1 hour ago': [60, 60], '6 hours ago': [72, 300], '24 hours ago': [288, 300], '7 days ago': [168, 3600], '30 days ago': [180, 4 * 3600] };
const IFACES = [
  ['Bundle-Ether10', 'edge-r1.example.net', 'Transit: AS64497, 4x100G', 400e9, 0.17], ['Bundle-Ether20', 'edge-r2.example.net', 'Transit: AS64499, 2x100G', 200e9, 0.15],
  ['HundredGigE0/0/0/1', 'peer-r1.example.net', 'IX fabric, route servers AS64505', 100e9, 0.12], ['HundredGigE0/0/0/2', 'edge-r1.example.net', 'Transit: AS64498', 100e9, 0.1],
  ['HundredGigE0/1/0/0', 'peer-r1.example.net', 'PNI: AS64502 (content)', 100e9, 0.09], ['Bundle-Ether30', 'border-r1.example.net', 'Hosting DC-A uplink', 200e9, 0.08],
  ['Bundle-Ether31', 'border-r2.example.net', 'Hosting DC-B uplink', 200e9, 0.06], ['TenGigE0/0/0/4', 'peer-r1.example.net', 'PNI: AS64504 (CDN)', 10e9, 0.045],
  ['HundredGigE0/0/0/5', 'edge-r2.example.net', 'Transit: AS64500 (backup)', 100e9, 0.03], ['TenGigE0/1/0/7', 'core-r1.example.net', 'Mail and DNS cluster', 10e9, 0.012],
];
const SPLIT = {
  router: ROUTERS.map(x => [x.name, x.share, { description: x.desc }]),
  interface: IFACES.map(([name, router, description, speed, share]) => [name, share, { router, description, speed }]),
  application: [['HTTPS', 0.46], ['QUIC', 0.21], ['HTTP', 0.08], ['Video streaming', 0.07], ['DNS', 0.012], ['SSH', 0.004], ['NTP', 0.002], ['SMTP', 0.002], ['IMAPS', 0.001], ['Other', 0.12]],
  protocol: [['TCP', 0.68], ['UDP', 0.3], ['ICMP', 0.004], ['GRE', 0.006], ['ESP', 0.008], ['IPv6-ICMP', 0.002]],
  country: [['United States', 0.31], ['Singapore', 0.16], ['Japan', 0.11], ['Germany', 0.08], ['Netherlands', 0.07], ['Australia', 0.05], ['United Kingdom', 0.04], ['France', 0.03], ['Brazil', 0.02], ['Canada', 0.02]],
  customer: MOS.map((m, i) => [m.name, [0.22, 0.14, 0.12, 0.13, 0.1, 0.08, 0.06, 0.03, 0.07, 0.02, 0.01][i]]),
  aspath: [['64497 64510', 0.18], ['64502', 0.15], ['64499 64511', 0.12], ['64504', 0.1], ['64505 64506', 0.07], ['64498 64507', 0.06], ['64503', 0.05], ['64497 64508 64509', 0.04], ['64501', 0.03], ['64500', 0.02]],
  tos: [['0x00 (best effort)', 0.81], ['0x20 (CS1)', 0.07], ['0x28 (AF11)', 0.05], ['0xb8 (EF)', 0.04], ['0x48 (AF21)', 0.02], ['0xc0 (CS6)', 0.01]],
  nexthop: [['203.0.113.254', 0.24], ['198.51.100.254', 0.2], ['192.0.2.254', 0.15], ['203.0.113.253', 0.12], ['198.51.100.253', 0.1], ['192.0.2.253', 0.07], ['192.0.2.33', 0.04], ['198.51.100.9', 0.03]],
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function trafficXml(query, now, alerts) {
  const period = (/start_ascii="([^"]+)"/.exec(query) || [])[1] || '24 hours ago';
  const pps = /<unit type="pps"/.test(query);
  const by = (/<filter type="(\w+)"/.exec(query) || [])[1] || '';
  const limit = Number((/<search limit="(\d+)"/.exec(query) || [])[1]) || 10;
  const [n, step] = PERIOD[period] || PERIOD['24 hours ago'];
  const last = Math.floor(now / 1000 / step) * step - step;
  const first = last - (n - 1) * step;
  const toUnit = v => (pps ? v / 7200 : v);
  const total = { in: [], out: [] };
  for (let i = 0; i < n; i++) {
    const t = (first + i * step) * 1000;
    const local = ((t + LOCAL_OFFSET) % DAY) / HOUR;
    const day = 0.62 + 0.38 * Math.cos(((local - 21) / 24) * 2 * Math.PI); // peak around 21:00, quiet before dawn
    const week = 1 + 0.04 * Math.sin((t / (7 * DAY)) * 2 * Math.PI);
    let inb = 182e9 * day * week * (0.97 + 0.06 * noise('in', t));
    for (const a of alerts) if (a.importance === 'high' && a.direction === 'Incoming' && a._t <= t + step * 1000 && a._t + Number(a.duration) * 1000 >= t) inb += Number(a.max_impact_bps) * (Number(a.max_impact_bps) > 40e9 ? 0.6 : 0.12); // mostly cleaned upstream or by TMS
    total.in.push(inb);
    total.out.push(64e9 * day * week * (0.96 + 0.08 * noise('out', t)));
  }
  const series = (vals) => {
    const v = vals.map(x => Math.round(toUnit(x)));
    const sorted = [...v].sort((a, b) => a - b);
    return { current: v.at(-1), avg: Math.round(v.reduce((s, x) => s + x, 0) / v.length), max: sorted.at(-1), pct95: sorted[Math.floor(sorted.length * 0.95)], samples: v };
  };
  const items = !by ? [{ id: '0', name: 'Network', in: series(total.in), out: series(total.out) }]
    : (SPLIT[by] || []).slice(0, limit).map(([name, share, extra = {}], idx) => {
      const jitter = (dir, i) => 0.85 + 0.3 * noise(by, name, dir, first + i * step);
      return {
        id: String(idx + 1), name, ...extra,
        in: series(total.in.map((x, i) => x * share * jitter('in', i))),
        out: series(total.out.map((x, i) => x * share * (by === 'customer' ? 1.4 : 1) * jitter('out', i))),
      };
    });
  const cls = (type, s) => `<class type="${type}"><current value="${s.current}"/><avg value="${s.avg}"/><max value="${s.max}"/><pct95 value="${s.pct95}"/><sample value="${s.samples.join('|')}"/></class>`;
  return '<?xml version="1.0" encoding="utf-8"?><peakflow version="2.0"><query-reply>'
    + `<sample_info duration="${step}" earliest_bin="${first}" latest_bin="${last}"/>`
    + items.map(it => `<item id="${it.id}" name="${esc(it.name)}"><key id="${it.id}" name="${esc(it.name)}"${it.router ? ` router="${esc(it.router)}"` : ''}`
      + `${it.description ? ` description="${esc(it.description)}"` : ''}${it.speed ? ` snmp_speed="${it.speed}"` : ''}/>${cls('in', it.in)}${cls('out', it.out)}</item>`).join('')
    + '</query-reply></peakflow>';
}

// ---------- Inventory (admin list functions) ----------
function inventory(kind) {
  if (kind === 'routers') {
    return ROUTERS.map((x, i) => ({
      gid: String(10 + i), name: x.name, description: x.desc, tags: x.name.startsWith('core') ? 'core' : x.name.startsWith('peer') ? 'peering, edge' : 'edge',
      snmp_ip: x.ip, snmp_version: '2', bgp_ip: x.ip, bgp_as: '64496', local_as: '64496', flow_export_ip: `192.0.2.${17 + i}`,
      flow_sample_rate: x.name.startsWith('core') ? '4000' : '1000', flow_ignored: 'false', collector: i < 3 ? 'cp-1.example.net' : 'cp-2.example.net',
      capability_flowspec: x.name.startsWith('core') ? 'false' : 'true', capability_blackhole: 'true', capability_v6: 'true',
      mitigation_default_flowspec: 'false', mitigation_default_blackhole: 'false',
      snmp_community: 'not-sent-to-the-browser', bgp_md5: 'not-sent-to-the-browser', // dropped by the field allowlist
    }));
  }
  if (kind === 'tms') {
    const ports = [];
    for (const [d, dev] of ['tms-1.example.net', 'tms-2.example.net'].entries()) {
      for (let p = 0; p < 4; p++) {
        const out = p % 2 === 1;
        ports.push({
          gid: String(200 + d * 10 + p), name: `${dev.split('.')[0]}/port${p + 1}`, device: dev, type: p < 2 ? 'physical' : 'gre',
          description: `${out ? 'Clean traffic return' : 'Diversion in'} via ${ROUTERS[d * 3 + (p >> 1)].name}`,
          address: `203.0.113.${242 + d * 6 + p}/31`, nexthop: `203.0.113.${243 + d * 6 + p}`, vlan: String(3100 + d * 10 + p),
          physical_ports: p < 2 ? `TenGigE0/0/0/${p}, TenGigE0/0/0/${p + 2}` : '', action_mitigate: out ? 'false' : 'true', parent: '',
        });
      }
    }
    return ports;
  }
  const parents = [...new Set(Object.values(PARENT))].map((name, i) => ({
    gid: String(900 + i), name, description: `${name} customers (parent)`, tags: name.toLowerCase(), family: 'customer', match_type: 'cidr_blocks',
    match: MOS.filter(m => PARENT[m.name] === name).map(m => m.prefix).join(' '), parent_name: '',
    'num-children': String(Object.values(PARENT).filter(p => p === name).length), autodetected: 'false', business_type: name,
  }));
  return [...parents, ...MOS.map((m, i) => ({
    gid: String(1000 + i), name: m.name, description: `${m.type}, ${m.prefix}`, tags: m.tags, family: m.family, match_type: 'cidr_blocks', match: m.prefix,
    parent_name: PARENT[m.name] || '', 'num-children': '0', autodetected: 'false', business_type: m.type,
  })), { gid: '1100', name: 'Acme-Backbone', description: 'Infrastructure addresses (loopbacks, links)', tags: 'infra', family: 'profile', match_type: 'cidr_blocks',
    match: '192.0.2.0/27 203.0.113.240/28', parent_name: '', 'num-children': '0', autodetected: 'false', business_type: 'Infrastructure' }];
}

// ---------- Reports ----------
const REPORTS = [
  ['Daily DDoS summary', 'DoS Alert Summary', 'Every day 07:00', 'All alerts of the previous day by importance and managed object'],
  ['Weekly customer attacks', 'DoS Alert Summary', 'Every Monday 08:00', 'Attacks per customer managed object, last 7 days'],
  ['Hosting DC traffic', 'Traffic: Managed Object', 'Every day 06:00', 'Hosting-DC-A and Hosting-DC-B in / out'],
  ['Transit utilisation', 'Traffic: Interface', 'Every day 06:30', 'Transit and peering interfaces, 95th percentile'],
  ['Top attacked targets', 'DoS Alert Summary', 'Every Monday 08:15', 'Top 20 target hosts by alert count'],
  ['Mitigation activity', 'Mitigation Summary', '', 'TMS and Flowspec mitigations, run on request'],
];
function reports(kind, now) {
  if (kind === 'configured') return REPORTS.map(([name, type, schedule, description], i) => ({ id: String(30 + i), name, type, description, schedule, recipient: 'noc@example.net', last_changed_by: 'netops' }));
  const out = [];
  const day = Math.floor((now + LOCAL_OFFSET) / DAY) * DAY - LOCAL_OFFSET; // midnight, UTC+7
  for (let d = 0; d < 7; d++) {
    out.push([REPORTS[0], day - d * DAY + 7 * HOUR + 2 * MIN], [REPORTS[2], day - d * DAY + 6 * HOUR + 1 * MIN], [REPORTS[3], day - d * DAY + 6.5 * HOUR + 3 * MIN]);
  }
  out.push([REPORTS[1], day - ((new Date(day + LOCAL_OFFSET).getUTCDay() + 6) % 7) * DAY + 8 * HOUR + 4 * MIN], [REPORTS[5], now - 2 * DAY - 5 * HOUR]);
  return out.filter(([, t]) => t < now).sort((a, b) => b[1] - a[1]).map(([[name, type, schedule, description], t], i) => ({
    id: String(500 + i), name, type, description, request_time: String(Math.floor(t / 1000)), request_time_iso: ts(t), requested_by: schedule ? 'scheduler' : 'netops',
    query_type: [type.startsWith('Traffic') ? 'traffic' : type.startsWith('Mitigation') ? 'mitigation' : 'dos_alerts'],
  }));
}

// A small but valid one-page PDF, so "download" works end to end.
function pdf(lines) {
  const text = lines.map((l, i) => `BT /F1 ${i ? 10 : 15} Tf 56 ${780 - i * 18} Td (${l.replace(/[\\()]/g, '\\$&')}) Tj ET`).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let body = '%PDF-1.4\n';
  const offs = objs.map((o, i) => { const at = Buffer.byteLength(body); body += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = Buffer.byteLength(body);
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function download(q, now, alerts) {
  const name = q.get('name');
  if (!REPORTS.some(r => r[0] === name)) return { type: 'application/json', body: Buffer.from(JSON.stringify({ errors: [`Unknown report "${name}"`] })) };
  const rows = alerts.slice(0, 40);
  const format = q.get('format');
  if (format === 'CSV') {
    const csv = ['alert_id,importance,target,managed_object,misuse_types,max_bps,start_utc',
      ...rows.map(a => [a.id, a.importance, a.resource.cidr, a.resource.managedObjects[0].name, `"${a.misuseTypes.join(', ')}"`, a.max_impact_bps, a.start].join(','))].join('\n');
    return { type: 'text/csv', body: Buffer.from(csv + '\n') };
  }
  if (format === 'XML') {
    const xml = `<?xml version="1.0" encoding="utf-8"?>\n<report name="${esc(name)}" generated="${ts(now)}">\n`
      + rows.map(a => `  <alert id="${a.id}" importance="${a.importance}" target="${a.resource.cidr}" max_bps="${a.max_impact_bps}" start="${a.start}"/>`).join('\n') + '\n</report>\n';
    return { type: 'application/xml', body: Buffer.from(xml) };
  }
  return { type: 'application/pdf', body: pdf([`${name} (demo data)`, 'Acme Networks, fictional example network', '',
    ...rows.slice(0, 30).map(a => `#${a.id}  ${a.importance.padEnd(6)}  ${a.resource.cidr.padEnd(18)}  ${a.misuseTypes.join(', ')}  ${fmt(Number(a.max_impact_bps), 'bps')}`)]) };
}

// ---------- Entry point: one GET of the Web Services API ----------
// The data is rebuilt at most once a minute (sightline.js caches the parsed results for that long too).
let state = null;
function data() {
  const now = Math.floor(Date.now() / MIN) * MIN;
  if (!state || state.now !== now) {
    const alerts = makeAlerts(now);
    const ongoing = [...alerts.filter(a => a.ongoing), oldOngoing(now)];
    state = { now, alerts, ongoing, mitigations: makeMitigations(alerts, now) };
  }
  return state;
}
const strip = a => { const { _t, ...rest } = a; return rest; };

function respond(p, raw = false) {
  const u = new URL(p, 'https://demo.invalid');
  const q = u.searchParams;
  const d = data();
  const limit = Number(q.get('limit')) || 10;
  switch (u.pathname) {
    case '/alerts': return (q.get('filter') === 'ongoing' ? d.ongoing : d.alerts).slice(0, limit).map(strip);
    case '/mitigations/status': return d.mitigations.slice(0, limit);
    case '/traffic': return trafficXml(q.get('query') || '', d.now, d.alerts);
    case '/admin/routers': return Number(q.get('page')) > 1 ? [] : inventory('routers');
    case '/admin/tms_ports': return Number(q.get('page')) > 1 ? [] : inventory('tms');
    case '/admin/managed_object': return Number(q.get('page')) > 1 ? [] : inventory('mo');
    case '/reports/configured': return reports('configured', d.now);
    case '/reports/results': return reports('results', d.now);
    case '/reports/download': return raw ? download(q, d.now, d.alerts) : null;
    default: throw Object.assign(new Error(`Demo has no data for ${u.pathname}`), { status: 404 });
  }
}

module.exports = { respond, LEADER: 'https://sightline.example.net' };
