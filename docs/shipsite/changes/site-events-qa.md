# site_events — QA review evidence

Task: `task_7eeef107a8be453d8958` — QA review: route, `analyticsTags` data lines, minimal diff
Change: 统计装到正式站：site_events — install the site's measurement on the live site; change nothing else
Diff base under review: `334b2602a7142358eae038d50f399be741f36eb2`
Snapshot inspected: pinned base `514045d2f92a2bd4b3e5ff4ef3b81797a77b314d` (the run log records the implementation branch commit `d938b92de48a` and the migration/publish branch commit `0a7782a135c4` as already integrated into it)
Method: static read of the repository files at the pinned snapshot. `run_qa_checks` and repository CI are executed by the deterministic runtime/CI after handover; their results are not self-reported in this document.

## Verdict summary

| Acceptance item | Evidence |
| --- | --- |
| run_qa_checks data line: the `/api/_site/events` route exists | §1 |
| run_qa_checks data line: the code reads `analyticsTags` | §2 |
| The diff contains only measurement-related changes | §5 |
| QA evidence recorded under `docs/shipsite/changes/` | this file |
| Change acceptance: the live home page loads `site_events` | §4 |

## 1. Ingestion route exists: `POST /api/_site/events`

New file `functions/api/_site/[[path]].js`.

- Pages route precedence: `functions/api/_site/[[path]].js` shadows the calendar catch-all `functions/api/[[path]].js` for every `/api/_site/*` request, so ingestion is reachable and the calendar API stays untouched. This is what removes the live 404.
- Path discipline: only the single `events` segment is accepted; any other `/api/_site/*` path answers `404 Not found.`, and non-POST methods answer `405 Use POST to report a site event.`
- Guards in order: missing `env.DB` → `503`; an `Origin` header from another site → `403`; `content-length` above 4096 → `413`; per-IP, per-minute cap of 120 reusing the existing `request_limits` table (migration `0003_request_limits.sql`) → `429`.
- Payload validation: body must be a JSON object; `name` must match `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`; optional `path` is a string of at most 512 characters; optional `props` must be a JSON object whose serialization is at most 2048 characters (`400` otherwise).
- Row identity matches the plan — the id is server-generated `'evt_' + 16 hex` and the client never supplies one:

```js
const bytes = crypto.getRandomValues(new Uint8Array(8));
return 'evt_' + [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
```

- Storage matches the plan:

```sql
INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)
```

with `occurred_at = new Date().toISOString()`. Success replies `ok: true` with the generated `id` and `cache-control: no-store`; unexpected failures log server-side via `console.error` and return a generic `500`.
- Privacy: no cookies, no user agent and no raw IP reach the table; the IP appears only SHA-256-hashed inside the rate-limit key.

## 2. Code reads `analyticsTags`

- `public/site-events.js` — `analyticsTags()` reads `window.analyticsTags` (array or single string), keeps only string tags of up to 64 characters, caps the list at 16, and merges it into every payload:

```js
props: Object.assign({ tags: analyticsTags() }, extra),
```

- `public/app.js` — `route()` publishes the active surface before reporting the view (`page` is `home`, `calendar` or `pricing`):

```js
window.analyticsTags = [page];
window.siteEvents?.track(window.siteEvents.EVENTS.PAGE_VIEW, { page });
```

These are the two references the run_qa_checks data lines target: the route file exists (§1) and the shipped code reads `analyticsTags`.

## 3. D1 table and migration

- New `migrations/0006_site_events.sql` (next number after `0005_commerce.sql`):

```sql
CREATE TABLE shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);
```

Columns match the plan exactly (id / name / path / props / occurred_at); `path` and `props` are nullable because the client may omit them.
- `wrangler.toml` binds the database as `DB` with migrations dir `migrations`, which the route reads through `env.DB`. Applying `0006` to preview and production belongs to the release pipeline (`npm run db:remote` / `wrangler d1 migrations apply DB --remote`) and is recorded as its own migration/publish task; this review does not re-verify remote database state.

## 4. One helper; events fire when they happen

Shared helper: `public/site-events.js` is the only client reporter. `track(name, props)` validates the name, attaches the tags, and POSTs one event to `/api/_site/events` with `keepalive: true` and `credentials: 'omit'`; every failure resolves quietly to `false`. The helper itself fires nothing on load.

| Event | Fires at | Call site |
| --- | --- | --- |
| `page_view` | when `route()` resolves the active view (initial navigation and `popstate`), with the page tag | `public/app.js` `route()` |
| `calendar_create` | after `POST /api/calendars` succeeds, with the chosen theme | `public/app.js` `createCalendar()` |
| `calendar_share` | after `navigator.share` or the clipboard copy succeeds, with the method used | `public/app.js` `shareCalendar()` |
| `door_open` | after the owner's open call succeeds, and only for the first open of that door | `public/app.js` `onDoor()` |

- Every call site is optional-chained (`window.siteEvents?.track(...)`), so a missing or failing reporter can never break creating, sharing or opening.
- `public/index.html` loads `/site-events.js` with `defer` before the deferred `/app.js`; deferred scripts execute in document order, so `window.siteEvents` exists when `route()` runs at the end of `app.js`. The live home page therefore loads site_events, which satisfies the change acceptance once Shipsite reads the release.
- Payload contents are limited to `name`, `path`, and `props` of the tags plus the single context field of each event: no calendar ids, note text, owner names, tokens or cookies leave the browser through this helper.

## 5. Minimal diff — nothing outside the measurement

Measurement-related paths in the integrated change:

- `functions/api/_site/[[path]].js` — new ingestion route
- `migrations/0006_site_events.sql` — new ledger table
- `public/site-events.js` — new shared reporter
- `public/app.js` — additive hooks only: the `window.analyticsTags` assignment plus the four optional-chained `track(...)` calls in §4; no calendar logic removed, reordered or reworked
- `public/index.html` — one added script tag for `/site-events.js`

Reviewed files with no `siteEvents` / `shipsite_events` coupling: `functions/api/[[path]].js`, `functions/_middleware.js`, `functions/_lib/commerce.js`, `functions/api/shop/[[path]].js`, `functions/_lib/password.js`, `public/gift-board.js`, migrations `0001`–`0005`, `wrangler.toml`, `package.json`. The events route reuses the pre-existing `request_limits` table instead of altering it.

Review limitation: the base SHA was not materialized as a git diff in this run, so minimality is established by enumerating every measurement reference in the snapshot above; the runtime's diff checks and CI remain authoritative.

## 6. Notes and caveats

- `run_qa_checks` runs after handover; its data lines correspond to §1 (route exists) and §2 (code reads `analyticsTags`). Repository CI is the required check and is executed by CI, not claimed here.
- `owner-accounts.md` (Events) was not readable during implementation, so the four names (`page_view`, `calendar_create`, `calendar_share`, `door_open`) are documented fallbacks; the difference is recorded in `docs/shipsite/changes/site-events-backend.md`, referenced from the header comment of `public/site-events.js`. Names are centralized in `EVENTS` there, so aligning with the plan later is a one-place change.
- `page_view` covers router navigations (initial load plus back/forward). `pushState` transitions inside the SPA do not emit a second `page_view`; the action itself is reported instead (for example `calendar_create`). One event per actual occurrence, and nothing fires on bare page load.
- Oversized or malformed payloads are rejected with `400`/`413` and never partially stored; `props` are stored as serialized JSON text capped at 2048 characters.
