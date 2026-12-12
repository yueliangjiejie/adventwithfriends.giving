# Analytics and site events — review and QA evidence

- Change: 统计装到正式站：ga4、site_events
- Task: task_85d87dcbb5654a67b2e7 — Review analytics and events wiring, run QA checks
- Reviewed source: pinned base commit `cb1d8cac59b9` (repository snapshot)
- Required checks: `test:api`, `test:release` — executed by the runtime/repository CI after hand-over; this file records the review's code-level evidence and does not self-report their results.

## Verdict

审查结论：无需改代码。The measurement wiring this change asks for is already complete in the source: the event route, the `shipsite_events` migration, the config-driven analytics loader with its production-only gate, and the CSP that allows the vendor hosts. The only file this task writes is this evidence record; no code changed. (This static Cloudflare Pages site has no Next.js build-env flag — the loader's production-hostname gate is the equivalent of the `NEXT_PUBLIC_BUILD_ENV=production` requirement, and preview origins load nothing.)

## Data lines

The data lines this review derives from the source; run_qa_checks reads the same code to produce its own:

- `data route=POST /api/_site/events` — served by `functions/api/_site/events.js`. A valid POST returns 200 `{recorded: true, …}`; a refused body returns 400 (bad name grammar, or one of the four payment names), 403 (cross-origin), 405 (not POST) or 413 (too large); an unconfigured database returns 503. The route never answers 404. `test:api` also posts `checkout_completed` and expects the 400.
- `data table=shipsite_events` — created by `migrations/0006_shipsite_events.sql` (idempotent `CREATE TABLE IF NOT EXISTS`), registered in `wrangler.toml` (D1 binding `DB`, `migrations_dir` pointing at `migrations/`). One D1 database serves preview and production (no separate preview binding is configured), so one apply brings the table to both.
- `data analytics-tags=reads analyticsTags from lib/site-config.json` — `public/analytics.js` reads `window.analyticsTags`, provided by `public/analytics-config.js`, which is generated from `lib/site-config.json` (key `analyticsTags`). No vendor id is written in the loader and nothing is read from the environment.
- `data vendor-urls=whitelisted only` — the script elements analytics.js can create are `https://www.googletagmanager.com/gtag/js`, `https://www.clarity.ms/tag/…`, `https://www.googletagmanager.com/gtm.js`, `https://static.cloudflareinsights.com/beacon.min.js`, and the Plausible src taken from the config. No other address appears in the file.
- `data production-gate=adventwithfriends.giving only` — the loader returns before any vendor tag unless `location.hostname === 'adventwithfriends.giving'`, so previews and localhost stay silent.
- `data csp=vendor hosts allowed` — `public/_headers` script-src includes `www.googletagmanager.com`, `*.google-analytics.com`, `*.clarity.ms`, `static.cloudflareinsights.com`, `plausible.shipsolo.io`; connect-src includes `cloudflareinsights.com`, `plausible.shipsolo.io`, `*.clarity.ms`, `www.googletagmanager.com`, `*.google-analytics.com`; `'self'` carries the `POST /api/_site/events` connection.

## Findings

1. **Event route** — POST-only intake. It validates `name` against `^[a-z][a-z0-9_]{1,39}$`, keeps `path` within 512 characters and `props` JSON within 2048, mints ids as `evt_` plus 16 lowercase hex, stamps `occurred_at` with the Worker's ISO time, refuses `purchase` / `refund` / `checkout_started` / `checkout_completed` with 400 without storing, rate-limits per visitor (the `x-shipsite-qa-visit` header when present, otherwise the connection address), prunes rows older than 90 days, and sends no `sid` — correct for the default aggregate measurement mode (the plan adds the `sid` column via ALTER TABLE only when a site measures by session).
2. **Table** — see the `table` data line. The apply commands exist in the repository (`npm run db:local`, `npm run db:remote`); whether the live database already holds the table cannot be read from source, and the release step applies the registered migration.
3. **analyticsTags** — ids live only in `lib/site-config.json` and its generated copy `public/analytics-config.js` (header: generated from `lib/site-config.json`, do not edit this copy by hand). An id change needs only a `lib/site-config.json` edit. `public/index.html` loads `/analytics-config.js` and `/analytics.js` (both `defer`) in the head, so the live home page loads GA4.
4. **Vendor bootstraps** — GA4 (dataLayer/gtag bootstrap, then `gtag/js?id=…`), Clarity (queue function, then `clarity.ms/tag/…`), GTM (`gtm.start` push, then `gtm.js?id=…`), Cloudflare (`beacon.min.js` with `data-cf-beacon` carrying the JSON token), Plausible (`src` and `data-domain` both from the config) — each loaded only when its key exists, written as ordinary code, never as script text.
5. **Reporting path** — `window.shipsiteTrack` pushes `{name, path, at}` to `window.__shipsiteEvents`, mirrors into gtag / plausible / clarity when loaded, then POSTs `{name, path, props}` to `/api/_site/events` via `navigator.sendBeacon` with a JSON Blob (the keepalive-fetch fallback cancels the response body). It fires `page_view` on every page (with `entrance`, `referrer`, `utm_source`) and `export` at the press of `a[download]` / `[data-shipsite-export]` — at the moment each happens, never on page load, and never from automated browsers (`navigator.webdriver`).

## Acceptance mapping

| Acceptance | Evidence |
| --- | --- |
| QA data lines confirm POST /api/_site/events responds and shipsite_events exists | the `route` and `table` data lines; `test:api` executes the live POST check |
| QA data lines confirm the analytics code reads analyticsTags from lib/site-config.json | the `analytics-tags` data line; run_qa_checks reads the loader source |
| No hardcoded vendor IDs, non-whitelisted URLs, or preview tag loading | findings 3–5; the `vendor-urls` and `production-gate` data lines |
| Evidence recorded under docs/shipsite/changes/ | this file |

## For the release

No code change is needed. Deploy as usual and apply the registered migration to D1 (`npm run db:remote`); Shipsite then reads GA4 and `site_events` from the live home page.
