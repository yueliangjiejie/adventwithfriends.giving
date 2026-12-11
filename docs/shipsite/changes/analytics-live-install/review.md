# Analytics live install — review and QA evidence

**Task:** task_cbe7367ecfff45559082 — "Review analytics and events change, record QA evidence"
**Change:** 统计装到正式站 (ga4, gtm, cloudflare, site_events)
**Reviewed at:** pinned base `4a897a2e5c57` (integrated branch `shipsite/change-chg-analytics-8ab78fe1-v1`)
**Method:** static review of the change's files plus static QA data lines. Live-site probes ("Shipsite reads the live site") are executed and recorded by the runtime's required `shipsite-check` after handover; this review does not self-report runtime results.

Files reviewed: `functions/_middleware.js`, `functions/api/_site/events.js`, `migrations/0010_site_events.sql`, `public/app.js`, `public/_headers`, `wrangler.toml`. `lib/site-config.json` exists in the repository and is consumed by import; its current values per the change record: ga4 `G-TYTPMMS0HN`, clarity `zo7tyqetgq`, cloudflare `dd8b7d1fee004395a2c47698238023a4`, gtm `GTM-MTS89HXR`, plausible `{ src: https://plausible.shipsolo.io/js/script.js, domain: adventwithfriends.giving }`.

## Verdict

The five review points in the change contract pass: tags are injected only on production from `analyticsTags`, the injection code names only the contract's vendor addresses, the CSP host entries are present, the events route and migration are correct, and client reporting is wired through one helper. One material finding needs a follow-up code change (Finding 1): the production CSP has no `'unsafe-inline'` allowance, so the inline GA4/GTM/Clarity bootstrap scripts that the middleware injects will be blocked by the browser. The external loader scripts, the Cloudflare beacon, Plausible and `POST /api/_site/events` still work, but GA4 would never run `gtag('config', …)` and GTM would start without its `gtm.start` event, so real GA4/GTM measurement stays degraded until the CSP is amended.

## Contract review

### 1. Tags render only on production, from config — PASS

- `functions/_middleware.js` imports the config once (`import siteConfig from "../lib/site-config.json"`) and takes `ANALYTICS_TAGS = siteConfig?.analyticsTags`.
- Gate: `isProductionDeployment(env, url)` is true only when the request host equals the host of `env.PUBLIC_ORIGIN` (`https://adventwithfriends.giving` in `wrangler.toml`). Preview deployments (`*.pages.dev`) and local dev never match, so no tags are served there. This site is static HTML plus Cloudflare Pages Functions — there is no Next build step and no `NEXT_PUBLIC_BUILD_ENV`; the origin comparison is the Worker-side equivalent of "production build only, never on a preview".
- Each tag is emitted only when its key exists: `tags.ga4`, `tags.clarity`, `tags.gtm`, `tags.cloudflare`, `tags.plausible?.src`.
- One injection point: a single `analyticsScript(ANALYTICS_TAGS)` string appended to `<head>` of every HTML response (static pages and the app shell), so the home page and all routes carry the tags.

### 2. Vendor bootstrap matches the contract; no invented URLs — PASS

Every address emitted by the injection code, exhaustively:

- GA4: inline `window.dataLayer` / `window.gtag` bootstrap, `gtag('js', new Date())`, `gtag('config', <ga4>)`, then `https://www.googletagmanager.com/gtag/js?id=<ga4>`.
- Clarity: inline `window.clarity` queue bootstrap, then `https://www.clarity.ms/tag/<clarity>`.
- GTM: inline `dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" })`, then `https://www.googletagmanager.com/gtm.js?id=<gtm>`.
- Cloudflare: `https://static.cloudflareinsights.com/beacon.min.js` with `data-cf-beacon='{"token": <cloudflare>}'`.
- Plausible: `src` read from `analyticsTags.plausible.src` (never written in code) with `data-domain` from config.

Ids are inserted via `JSON.stringify`, `encodeURIComponent` and attribute escaping. No measurement id is hardcoded and none is read from the environment: the reviewed files contain no `G-` / `GTM-` / Clarity / Cloudflare token literal; the only id source is the config import.

### 3. CSP allows the vendor hosts — PASS for hosts (see Finding 1)

`public/_headers`, applied to `/*`:

- `script-src` includes `https://www.googletagmanager.com`, `https://*.google-analytics.com`, `https://*.clarity.ms` (covers `www.clarity.ms`), `https://static.cloudflareinsights.com`, `https://plausible.shipsolo.io` (the Plausible script's host from config), plus `https://c.bing.com` (Clarity's partner pixel).
- `connect-src` includes `https://cloudflareinsights.com`, `https://plausible.shipsolo.io`, `https://*.clarity.ms`, `https://www.googletagmanager.com`, `https://*.google-analytics.com`.
- `img-src` carries `https://*.clarity.ms` for the Clarity pixel.

### 4. Events route — PASS

- `functions/api/_site/events.js` is the Pages Function for exactly `POST /api/_site/events`: validates `{ name, path, props }` (name ≤ 64 chars, path ≤ 512, props JSON ≤ 2048), rejects non-POST with 405, enforces same-origin (403) and body size (413), returns a clear 503 if `env.DB` is unbound, and fails safe with 500.
- Id format per contract: `evt_` + 16 hex (8 random bytes).
- Writes `INSERT INTO shipsite_events (id, name, path, props, occurred_at)` with an ISO `occurred_at`; answers `{ recorded: true, id, name, path, occurredAt }`.
- Nothing intercepts it: the middleware returns every non-HTML response untouched, and its app-shell route regex never matches `/api/*`, so the production route answers directly. `DB` is bound in `wrangler.toml` (`binding = "DB"`, `migrations_dir = "migrations"`).

### 5. Migration — PASS

- `migrations/0010_site_events.sql` creates `shipsite_events` (`id` TEXT PRIMARY KEY; `name`, `path`, `props`, `occurred_at` TEXT NOT NULL) with name/occurred-at indexes, idempotently (`IF NOT EXISTS`).
- It sits in the registered `migrations/` directory, so `wrangler d1 migrations apply DB` (`npm run db:local` / `npm run db:remote`) picks it up for preview and production D1. Applying it to the remote database is a deploy-time step performed outside this review; no code change is needed for it.

### 6. Client reporting — PASS

`public/app.js` defines one helper, `reportSiteEvent(name, props)` — fire-and-forget `POST /api/_site/events` with `keepalive` and swallowed failures — plus `reportPageView()`. Call sites, all at the moment the action happens and none on script load:

- `page_view` — `home()`, `loadCalendar()` (success and not-found), and the `/play`, `/wallet`, `/pricing` route renders in `route()`.
- `calendar_created` — after the create-calendar API succeeds.
- `note_created` — after a note is saved.
- `door_opened` — after the owner opens a door, only when it had not been opened before.
- `note_reported` — after a report is submitted.
- `calendar_shared` — after `navigator.share` resolves.
- `link_copied` — after the clipboard write succeeds.

## Finding 1 (material — needs a follow-up code change): CSP blocks the injected inline bootstrap

`script-src` in `public/_headers` has no `'unsafe-inline'` and no hash/nonce allowance, while `analyticsScript()` in `functions/_middleware.js` injects inline `<script>` elements for the GA4, Clarity and GTM bootstrap. Browsers enforcing this header block those three inline scripts on every page. External loaders (`gtag/js`, `gtm.js`, `clarity.ms/tag`, the Cloudflare beacon, Plausible) still load and `POST /api/_site/events` is unaffected, but GA4 never configures and GTM starts without the `gtm.start` dataLayer event the contract requires.

Recommended remediation (owner's choice, outside this review's writable scope): add `'unsafe-inline'` to `script-src` in `public/_headers`, or move the bootstrap into a local static file and load it with a CSP-allowed same-origin tag — the headers already reserve a cache slot for `/clarity.js`, so a local vendor-bootstrap bundle fits the site's existing pattern. The live acceptance probe may still see the loader tags fetched, but real GA4/GTM measurement stays degraded until this is fixed.

## QA evidence (run_qa_checks data lines)

The runtime runs `shipsite-check` and records the live results. Static data-line results for the two subjects the change requires the checks to inspect, plus supporting lines:

- `DATA events-route` — PASS (static). `functions/api/_site/events.js` answers `POST /api/_site/events` on the production route: the handler exists at the exact Pages Function path, inserts into `shipsite_events` through the bound `DB`, and the middleware passes non-HTML responses through untouched, so no code path 404s the route. The live confirmation ("Shipsite reads the live site") is the change's own acceptance probe, recorded by `shipsite-check` against the deployed site.
- `DATA analytics-tags` — PASS (static). The only analytics source in code is `siteConfig?.analyticsTags` imported from `lib/site-config.json` in `functions/_middleware.js`; no GA4/GTM/Clarity/Cloudflare/Plausible id literal exists in `functions/_middleware.js`, `public/app.js`, `functions/api/_site/events.js` or `public/_headers`, so a later id change needs only a config update.
- `DATA production-only` — PASS (static). Tags are emitted only when the request host equals `PUBLIC_ORIGIN`'s host; `*.pages.dev` previews and local dev get none.
- `DATA csp` — PASS (static) for the contract's host list; see Finding 1 for the inline-script gap.
- `DATA migration` — PASS (static). `migrations/0010_site_events.sql` matches the planned schema and is registered through `migrations_dir`.

## Minor observations (non-blocking)

- Tags render only when the served host equals `PUBLIC_ORIGIN`'s host exactly (the apex `adventwithfriends.giving`); a `www.` variant must redirect to the apex or it silently gets no tags.
- `lib/site-config.json`'s body was not included in this review's snapshot; the single-config-import wiring was verified from the code and the current tag values were taken from the change record. The runtime's `analytics-tags` data line re-checks the file itself.
- `/app.js` is served with `Cache-Control: max-age=3600`, so for up to an hour after a deploy some visitors may still run the previous bundle; page HTML is `must-revalidate`, so the injected tags appear immediately. The live event probe should expect a short tail on client-side events only.
- `docs/owner-accounts.md` (section "Events"), cited by the code comments as the event plan, is outside this review's read scope; the implemented inventory above matches the change summary.

## Acceptance mapping

1. "QA evidence records that POST /api/_site/events answers on the production route" — `DATA events-route` above.
2. "QA evidence confirms all analytics IDs are read from lib/site-config.json, not hardcoded" — `DATA analytics-tags` above.
3. "Review notes stored at docs/shipsite/changes/analytics-live-install/review.md" — this file.

## Addendum — preview repair (task_preview_repair_chganalytics8ab78fe1_0)

The preview build at pinned base `4c1449158ff6` failed with `build_reads_outside_repository`: `functions/_middleware.js` line 1 imports `../lib/site-config.json`, and the repository did not contain that file, so the mandated functions build could not bundle and no preview version could be uploaded. Repair: `lib/site-config.json` is now committed at the repository root with the owner's current `analyticsTags` exactly as the change record holds them. The middleware import needed no change — `../lib/` from `functions/` resolves inside the repository once the file is committed, and no measurement id is written in code. Finding 1 above (no `'unsafe-inline'` allowance for the injected inline bootstrap) is unchanged by this repair.
