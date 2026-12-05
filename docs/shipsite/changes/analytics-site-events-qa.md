# QA review — analytics tags and site events wiring

Change: 统计装到正式站：ga4、site_events（change-chg-analytics-a6bc758e-v1）
Task: task_85d87dcbb5654a67b2e7 — review analytics and events wiring, run QA checks
Reviewed at pinned base commit: c6a677f10cf54383d43d460b03147d2d77c1203f

## Scope reviewed

The three integrated task diffs were reviewed together:

- events-backend — `functions/api/_site/events.js` (new POST route) and `migrations/0006_shipsite_events.sql` (new table).
- analytics-frontend — `public/analytics.js` (measurement loader + event reporter), `public/analytics-config.js` (generated verbatim copy of `lib/site-config.json` → `analyticsTags`), `public/index.html` (loader script tags in `<head>`).
- csp-and-migration-platform — `public/_headers` (production CSP) and `wrangler.toml` (D1 binding `DB`, `migrations_dir = "migrations"`).

## Findings

### 1. `POST /api/_site/events` exists and responds — confirmed

- `functions/api/_site/events.js` exports `onRequestPost`. As an explicit file route it takes precedence over the `/api` catch-all, so the endpoint answers instead of the previous 404.
- Handling: 403 on a cross-origin `Origin`, 413 above 2048 bytes, 400 on invalid JSON / name (1–64 chars) / path (1–500 chars) / non-object props, 503 when the `DB` binding is absent; success inserts one row and returns `200 {"ok":true}`.
- Row shape matches the plan's "Events" record as quoted in the change: `id` = `"evt_"` + 16 hex characters (8 random bytes hex-encoded), `name`, `path`, `props` (JSON string or NULL), `occurred_at` (ISO timestamp).

### 2. `shipsite_events` schema present and wired for preview and production — confirmed

`migrations/0006_shipsite_events.sql`:

```sql
CREATE TABLE shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT,
  occurred_at TEXT NOT NULL
);
```

`wrangler.toml` binds the database as `DB` with `migrations_dir = "migrations"`, so the same migration applies to local/preview (`npm run db:local`, `wrangler d1 migrations apply DB --local`) and production (`npm run db:remote`, `--remote`). The apply runs themselves are executed by the release pipeline and recorded by the runtime; this document records the schema and its wiring.

### 3. Analytics ids read from `analyticsTags` — confirmed

- `public/analytics-config.js` is generated from `lib/site-config.json`, key `analyticsTags`, copied verbatim. It is the only place ids appear, and Shipsite regenerates it when the owner's settings change, so an id change needs no code change.
- `public/analytics.js` reads `window.ANALYTICS_CONFIG` at runtime only — no id is written into code and nothing is read from the build environment (no `process.env`, no build-time substitution).
- Each tag loads only when its key exists: `ga4`, `clarity`, `gtm`, `cloudflare`, and `plausible` (`plausible.src` and `plausible.domain` both come from the config).
- `public/index.html` loads only `/analytics-config.js` and `/analytics.js` with `defer`; it writes no id.
- Config values at review time: ga4 `G-TYTPMMS0HN`, cloudflare `dd8b7d1fee004395a2c47698238023a4`, plausible src `https://plausible.shipsolo.io/js/script.js`, domain `adventwithfriends.giving`.

### 4. Loader contains only whitelisted vendor URLs — confirmed

Every address in `public/analytics.js`:

- `https://www.googletagmanager.com/gtag/js?id=<ga4>` (GA4)
- `https://www.clarity.ms/tag/<clarity>` (Clarity)
- `https://www.googletagmanager.com/gtm.js?id=<gtm>` (Google Tag Manager)
- `https://static.cloudflareinsights.com/beacon.min.js` with `data-cf-beacon` JSON token (Cloudflare Web Analytics)
- Plausible script address read from the config (`https://plausible.shipsolo.io/js/script.js` today) with `data-domain` from the config
- same-origin `/api/_site/events` — the site event record endpoint, not a vendor

No other URL appears in the file. Vendor bootstrap (dataLayer/gtag, the Clarity queue, the `gtm.start` push) is ordinary code inside the loader, never `script` text.

### 5. Production-only gating — confirmed

- The loader's first statement is `if (location.hostname !== "adventwithfriends.giving") return;` — preview deployments, localhost and any other host load no vendor tag and record no event.
- This is a static Cloudflare Pages site without a Next build, so the hostname gate is the implemented equivalent of the production-build gate: production origin only, never preview.

### 6. CSP covers every measurement host — confirmed

`public/_headers`, `/*` → `Content-Security-Policy`:

- `script-src` includes `https://static.cloudflareinsights.com`, `https://plausible.shipsolo.io`, `https://www.googletagmanager.com`, `https://*.clarity.ms`, `https://*.google-analytics.com`
- `img-src` includes `https://*.google-analytics.com`, `https://*.clarity.ms`, `https://www.googletagmanager.com`, `https://static.cloudflareinsights.com`
- `connect-src` includes `https://cloudflareinsights.com`, `https://plausible.shipsolo.io`, `https://www.googletagmanager.com`, `https://*.google-analytics.com`, `https://*.clarity.ms`, plus `'self'`, which also covers the `/api/_site/events` fetch

Required host list: `www.googletagmanager.com` ✓ · `*.google-analytics.com` ✓ · `*.clarity.ms` ✓ · `static.cloudflareinsights.com` ✓ · `cloudflareinsights.com` ✓ · Plausible script host (`plausible.shipsolo.io`) ✓.

### 7. Events reported at the moment each happens — confirmed

- One helper, `siteEvent(name, props)`, POSTs a single record to `/api/_site/events` with `keepalive: true`; reporting failures are swallowed so measurement never breaks the page.
- `page_view` fires when a page is actually viewed and again on SPA route changes (a `pushState` wrapper plus `popstate`), deduplicated per path — never batched on page load.
- `window.siteEvent` is exposed so the plan's key actions each report from their call site through this same helper.

## run_qa_checks data lines

The runtime executes `run_qa_checks` after handover and records the actual results. The two data lines it checks and their expected outcomes:

- `events_route` — POST `/api/_site/events` responds and `shipsite_events` exists. Expected: not a 404 route miss; `200 {"ok":true}` for a valid event, with 400/403/413/503 validation statuses otherwise; the insert lands in `shipsite_events` through the `DB` binding, whose table is defined by migration 0006.
- `analytics_tags_source` — the analytics code reads `analyticsTags` from `lib/site-config.json`. Expected: ids consumed at runtime via `window.ANALYTICS_CONFIG` (generated verbatim into `public/analytics-config.js`); no hardcoded ids and no environment reads.

Static review already confirms both subjects exist exactly as described (route file present and wired; ids present only in the generated config copy consumed at runtime).

## Required checks

Executed by repository CI / the Shipsite runtime after handover; results recorded there, not self-reported here:

- `npm run test:api` — API integration suite (covers the `/api` function routes, including the events endpoint).
- `npm run test:release` — release guard (release wiring, headers/assets checks).

## Verdict

- No hardcoded vendor ids: ids live only in the generated `analyticsTags` copy and are read at runtime.
- No non-whitelisted URLs in `public/analytics.js`.
- No tag loading on preview or any non-production host.
- Route, table schema, production gating and CSP coverage verified as documented above.

Evidence recorded in this file for task_85d87dcbb5654a67b2e7.
