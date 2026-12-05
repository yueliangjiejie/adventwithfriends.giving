# Site events backend — the site's own measurement

Shipsite's read of production found the site's measurement missing: `POST /api/_site/events`
answered 404, so no visit or key action was ever recorded. This change installs the event
record first-party and touches nothing else.

## What shipped

- `migrations/0006_site_events.sql` creates the `shipsite_events` table.
- `functions/api/_site/[[path]].js` is a dedicated Pages Function for `POST /api/_site/events`.
  Pages routes `/api/_site/*` here before the catch-all `functions/api/[[path]].js`, which stays
  untouched.
- `public/site-events.js` is the single shared client helper. Pages call
  `siteEvents.track(name, props)` at the moment each event happens — never on page load. The
  helper reads `window.analyticsTags` (an array, or one string) and attaches the tags to every
  event's props.

## Table

| Column | Meaning |
|---|---|
| `id` | `TEXT PRIMARY KEY`, server-generated `evt_` + 16 hex characters |
| `name` | event name, required |
| `path` | page path the event happened on, nullable |
| `props` | JSON object stored as text (tags plus caller extras), nullable, capped at 2 KB |
| `occurred_at` | server ISO-8601 timestamp, required |

## Route behaviour

- POST only (405 otherwise); unknown `/api/_site/*` paths get 404.
- Cross-origin POSTs are rejected (403), oversized payloads get 413, and per-IP rate limiting
  reuses the `request_limits` table (120 events per minute, then 429) — the same first
  abuse-control layer as the calendar API.
- The server generates `id` and `occurred_at`; the client never supplies either.

## Event names — documented fallback

`owner-accounts.md` (its `Events` section) was **not accessible in this run**: the file is not
among the repository files readable for this task, so the task's documented fallback naming is
used, and this paragraph records that difference.

| Event | Reported when |
|---|---|
| `page_view` | a page is actually viewed, including SPA route changes — never on script load |
| `calendar_create` | a maker finishes creating their calendar |
| `calendar_share` | a maker copies or opens the share link for their calendar |
| `door_open` | the maker opens a calendar door |

The canonical strings live in `siteEvents.EVENTS` in `public/site-events.js`. If
`owner-accounts.md` is recovered and names these actions differently, replace the fallback
strings there and at the reporting call sites — the table has no name whitelist beyond
`[A-Za-z0-9][A-Za-z0-9_.-]{0,63}`, so a rename is data-only.

## Applying the migration

- Local: `npm run db:local`
- Preview and production: `npx wrangler d1 migrations apply DB --remote`, following the release
  procedure in `DEPLOYMENT.md`.

## Privacy posture

First-party only: no cookies, no identifiers, no third-party requests. The client sends
`credentials: omit` and props are capped at 2 KB, so the existing privacy claim (no third-party
tracking) stays true.
