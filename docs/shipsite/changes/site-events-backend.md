# site_events — measurement backend

Change 「统计装到正式站：site_events」 (task `task_5f0e6643d2e4483b807b`). The live
site's event intake answered 404, so no visit or key action reached the record. This
change adds the pieces the acceptance names — the dedicated route family, the required
migration, the one shared client helper and this record — and touches nothing else
(the existing catch-all `functions/api/[[path]].js` is untouched).

## Route — POST /api/_site/events

- `functions/api/_site/events.js` owns the exact match and the intake: it validates
  `{ name, path, props }`, refuses the four payment names with a 400 (a browser can
  never report a payment), rate-limits per visitor (60/minute; the
  `x-shipsite-qa-visit` header identifies a QA probe's visit), inserts the row and
  prunes history older than 90 days.
- `functions/api/_site/[[path]].js` is the dedicated catch-all onto the same handler,
  so no path under `/api/_site/` falls through to the generic API and answers 404:
  a valid POST records the event (2xx), a refused body answers 400, another method
  answers 405.
- Recorded rows get a server-generated id of `evt_` + 16 lowercase hex characters.

## Table — shipsite_events (D1, binding `DB`)

`migrations/0006_site_events.sql`, applied with `npm run db:local` locally and
`npx wrangler d1 migrations apply DB --remote` for preview and production:

| Column | Meaning |
|---|---|
| `id TEXT PRIMARY KEY` | server-generated `evt_` + 16 hex characters |
| `name TEXT NOT NULL` | event name, `^[a-z][a-z0-9_]{1,39}$` |
| `path TEXT` | the page the event happened on |
| `props TEXT` | JSON object of a few short scalar values — never what the visitor typed or uploaded |
| `occurred_at TEXT NOT NULL` | the Worker's ISO time (indexed) |

The migration is written idempotently (`IF NOT EXISTS`) because the earlier
`0006_shipsite_events.sql` / `0010_site_events.sql` rounds already create this table;
it therefore applies cleanly on fresh and already-migrated databases alike.

## Shared client helper — public/site-events.js

The site's only shared reporter: `siteEvents.track(name, props)`, a plain deferred
script. Each call reports three ways at the moment the event happens (never on page
load): push `{ name, path, at }` onto `window.__shipsiteEvents`; mirror to the
third-party platforms; and POST `{ name, path, props, sid }` to `/api/_site/events`
(sendBeacon with a JSON Blob, or fetch + keepalive with the response body cancelled).

The helper reads the site's `analyticsTags` (lib/site-config.json) back from the data
attributes the Worker injects into `<head>` (`data-ga4`, `data-clarity`, `data-gtm`,
the Cloudflare beacon token, Plausible's `data-domain`). Where no tags are injected
(previews, local dev) no third-party call is made; the Worker POST still happens, as
the plan requires on preview and production.

Measurement mode is "aggregate" (the default): events are anonymous counts, no sid is
sent and nothing is kept in the browser to measure. A consent control that later turns
the "session" mode on sets the `shipsite-measurement-session` flag; only then does the
16-hex visit id exist (sessionStorage, 30-minute idle expiry, never a cookie or
localStorage).

Pages load it with one tag — `<script src="/site-events.js?v=site-events-1" defer></script>` —
and report through `window.siteEvents.track(name, props)`; the home page's HTML sits
outside this change's approved paths, so that one-line tag lands wherever the HTML is
edited next.

## Key event names (owner-accounts.md, section "Events")

The plan document was readable, so its names are authoritative and the documented
fallback (page_view plus calendar create/share/door-open) was not needed. The site's
moments map onto the plan's names as follows:

| Event | Moment on this site | Written by |
|---|---|---|
| `page_view` | every page view; `{entrance: true}` when it opens a visit | the page, via `siteEvents.track` |
| `task_start` (alias `tool_start`) | the visitor starts the core action: begins making a calendar or filling a door | the page |
| `task_complete` (alias `result`) | the core action finished: the calendar or note is really there | the page |
| `task_error` | the core action failed; props `{ reason: <short code> }` such as `too_large`, `unsupported_format`, `timeout`, `provider_error` | the page |
| `export` | the visitor downloads or exports the result (keepsake poster) | the page |
| `tool_job` | once per tool job; short scalar props only (`outcome`, `reason`, `ms`, `lane`, `dur_s`, `fmt`, `kbps`) | the page |
| `paywall_shown` | a paywall or upgrade prompt takes the requested place; props `{ moment, offer_id, variant, ref }` from the `data-shipsite` marks; moment is one of `wait`, `limit`, `result`, `export`, `return`, `page` | the page |
| `cta_click` | a paid CTA is pressed (`upgrade_clicked` still counts as `cta_click`) | the page |
| `first_paid_use` | the first use of a buyer's paid plan; props `{ plan_id }` | the page |
| `checkout_started` | once the provider's checkout exists; props `{ plan_id, offer_id, variant, moment, ref }`, plus `probe: 1` on `x-shipsite-probe` checks | the Worker's checkout route only |
| `checkout_completed` | the provider reports the checkout paid, after signature verification, once per checkout; props `{ plan, amount_usd }` | the payment webhook only |
| `purchase` | when the paid plan is granted; props `{ plan, amount_usd, offer? }` | the payment webhook only |
| `refund` | when the provider reports a refund; props `{ plan, amount_usd }` | the payment webhook only |

- The four payment names are Worker-only rows (`evs_` + 16 hex ids). The intake
  refuses them with a 400 and stores nothing — run_qa_checks posts
  `checkout_completed` and expects that 400.
- Wiring the Worker checkout route and the Waffo webhook to write their own rows is
  follow-up work outside this change's paths; this change adds the intake, the table
  and the shared helper they will use.
- Every event fires at the moment it happens, once per occurrence, never on page load.
