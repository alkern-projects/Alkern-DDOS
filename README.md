# Alkern DDOS

Read-only DDoS ops page on top of **NetScout Sightline** (Peakflow SP 9.10), via the Web Services API (`/arborws`). Port **3300**.

![Dashboard: ongoing alerts, alerts per hour by importance, top misuse types and targets](docs/screenshots/dashboard.png)

| Alert detail | Alerts | Traffic |
|---|---|---|
| [![Alert drawer with impact chart, threshold and annotations](docs/screenshots/alert-drawer.png)](docs/screenshots/alert-drawer.png) | [![Ongoing alerts with importance, target, misuse types and impact](docs/screenshots/alerts.png)](docs/screenshots/alerts.png) | [![Network traffic over 24 hours with a per-router breakdown](docs/screenshots/traffic.png)](docs/screenshots/traffic.png) |

<sub>Screenshots use the built-in demo data (a fictional ISP with documentation IP ranges); see [Try it without a leader](#try-it-without-a-leader).</sub>

- **Dashboard**: KPIs (ongoing alerts, alerts in the window, targets, peak impact, mitigations), alerts per hour (WIB,
  stacked by importance), top misuse types, targets, routers and managed objects, ongoing high alerts.
- **Alerts**: ongoing / all, importance (and up), direction, free-text search (ID, target, managed object, misuse,
  router), CSV export of every match. A row opens the **detail drawer**: impact chart with threshold, details,
  annotations, link to Sightline.
- **Mitigations**: TMS and Flowspec mitigations Sightline lists (`/mitigations/status`, newest 1000).
- **Traffic**: network total in / out (bps or pps, last hour to 30 days) and a top-N breakdown by router, interface
  (with % of link speed), application, protocol, country, customer, AS path, ToS or next hop (`/traffic`, Peakflow XML
  query).
- **Inventory**: routers, TMS ports and managed objects (`/admin/routers`, `/admin/tms_ports`, `/admin/managed_object`,
  list only), search and CSV. Only whitelisted fields leave the server: SNMP communities, BGP MD5 secrets, keys and
  passwords never reach the browser.
- **Reports**: configured reports and results, PDF / CSV / XML download of wizard reports (`/reports/download`).
  Classic reports cannot be downloaded through this API.
- **Auto-refresh** every minute (paused while a drawer is open). Sightline is read at most once a minute.

Not available with this key: router / TMS **health** (`/admin/devices` and `/admin/tms` return 500; the routers
list is configuration only). Ongoing alerts come from Sightline's own `filter=ongoing`, so long-running ones are
never missed.

The reference is the Arbor SDK (Sightline UI: Administration > Download Arbor API SDK), *ArborSDK.pdf*, section 4
"Using the Web Services API".

## Window

`/arborws/alerts` has no time filter, so Alkern DDOS reads the newest `SL_ALERT_LIMIT` alerts (default 5000, about one
day on a busy leader) and builds everything from that. The dashboard shows the window it covers.

## Try it without a leader

```sh
DEMO=1 npm start
```

On Windows: `set DEMO=1` then `npm start` in cmd, or `$env:DEMO=1; npm start` in PowerShell. Then open http://localhost:3300.

Demo mode needs no `.env` and no API key, and it makes no outbound connections. `demo.js` answers the same
Web Services API calls a leader would (JSON for alerts, mitigations, inventory and reports, Peakflow XML for traffic),
so every page runs through the normal parsing code. The data describes "Acme Networks", a fictional ISP: about a day
of alerts with a few still ongoing, TMS and Flowspec mitigations, a daily traffic curve, routers, TMS ports, managed
objects and downloadable reports. It is seeded, so it looks the same on every run, and the times follow the clock.
Addresses come from the documentation ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24), AS numbers from
64496-64511 and host names from example.net. The top bar shows a **Demo data** badge while it is on.

## Run

1. Copy `.env.example` to `.env` and fill in `SL_URL` and `SL_API_TOKEN` (Web Services API key, account group `custom_system_user1`).
2. Self-signed leader: `node tools/pin-cert.js`, compare the fingerprint, then `node tools/pin-cert.js --save`.
3. Run `npm start` (or double-click `start.bat` on Windows) and open http://localhost:3300. The top line says **Key OK** or why it failed.

## Front end

React 19 + TypeScript + Tailwind v3 in `web/` (colors only from the `:root` tokens, checked by
`test/style.test.js`). Built with esbuild-wasm into `public/next/`, which is
committed, so `start.bat` needs no build. After a change in `web/src`: `cd web`, `npm run typecheck`, `npm run build`,
then commit with `git add -A public/next`. Install only with `npm install --ignore-scripts` inside `web/` (no native
binaries: no Vite, esbuild.exe or Tailwind v4).

## Read-only

`sightline.js` only sends GETs, and only to an allowlist: `/alerts`, `/mitigations/status`, `/traffic`,
`/reports/configured|results|download`, `/admin/routers|tms_ports` with `action=list`, and `/admin/managed_object`.
The admin functions also accept `action=update` (changes router / TMS / device config) and `/reports/queue` runs a
report: both are refused. The key stays on the server. `npm test` runs the tests (no network).

## License

MIT, see `LICENSE`. Not affiliated with NetScout; Sightline, Peakflow and Arbor are their trademarks.

## Support
This tool is free and open source. If it saves you some time, you can support the work here:

[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20Alkern-F2A33A?logo=ko-fi&logoColor=white)](https://ko-fi.com/alkern)

Contact: [LinkedIn](https://www.linkedin.com/in/kevinalkern) · [Ko-fi](https://ko-fi.com/alkern)
