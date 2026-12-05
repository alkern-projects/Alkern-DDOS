# Contributing to Alkern-DDOS

Issues and pull requests are welcome. Please keep to these ground rules:

Read-only DDoS ops page on the NetScout Sightline (Peakflow SP 9.x) Web Services API, port 3300. Full map: **`README.md`**.

## Rules
1. **Read-only toward Sightline.** `sightline.js` sends GETs to an allowlist only. Never add `action=update`, `/reports/queue`, mitigation start/stop or any other change; never widen the allowlist to a write path.
2. **Secrets never reach the browser:** only whitelisted inventory fields leave the server (no SNMP communities, BGP MD5 secrets, keys, passwords).
3. **TLS:** never switch certificate checks off; pin with `node tools/pin-cert.js` (compare the fingerprint, then `--save`).
4. **Never commit `.env`** (API key). `.env`, `certs/`, `cache/` stay out of git; no customer, router or IP data in committed files.
5. Respect the rate: Sightline is read at most once a minute.
6. **UI:** React in `web/` (see README › Front end), colors only from the `:root` tokens in `web/src/index.css` (test/style.test.js); English UI text. Build with `npm run build` in `web/` (esbuild-wasm, Tailwind v3 JS CLI; no Vite, esbuild.exe or Tailwind v4), install only with `npm install --ignore-scripts`, commit `public/next/`.
7. `npm test` must pass before a commit; update `README.md` when adding a feature, endpoint or setting.
8. Priorities: Critical / High / Medium / Low.
