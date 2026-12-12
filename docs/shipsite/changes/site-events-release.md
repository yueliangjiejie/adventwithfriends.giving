# site_events 发布记录

Change: 统计装到正式站：site_events. Pinned base `f35801e2b77af9bd21f44d19bdc529fd225f9462`.

## What ships

- `functions/api/_site/events.js` — the site measurement intake. POST records one row
  into the `shipsite_events` D1 table (bound as `DB`): `id` is `evt_` + 16 lowercase
  hex characters, `name` matches `^[a-z][a-z0-9_]{1,39}$`, `path` is the page,
  `props` a small JSON object, `occurred_at` the Worker's ISO time. It rate-limits
  per visitor (honouring the `x-shipsite-qa-visit` header), prunes rows older than
  90 days, refuses the four payment-written names (`purchase`, `refund`,
  `checkout_started`, `checkout_completed`) with a 400 and stores nothing for them.
- `functions/api/_site/[[path]].js` — every other `/api/_site/*` path lands on the
  same handler, so the intake can never silently fall through to a 404: a valid
  POST records, a refused body answers 400, another method answers 405.
- `migrations/0006_site_events.sql` — creates `shipsite_events` and the
  `occurred_at` index with `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT
  EXISTS`, so the apply is idempotent on both preview and production.

## Migration (production D1)

Per `DEPLOYMENT.md`, before deploying:

```bash
npm run db:remote    # wrangler d1 migrations apply DB --remote
```

This applies migration `0006_site_events.sql` to the production database
`holiday-friends-advent` (`9b86df2d-740c-420b-9403-11540606b7d2`, binding `DB`,
`migrations_dir = migrations` in `wrangler.toml`). After it, production D1 owns the
`shipsite_events` table. Preview databases receive the same migration through the
same migrations directory on their own apply pass.

## Release

Per `DEPLOYMENT.md` and `scripts/check-deploy.mjs` (the guard runs automatically
first inside `npm run deploy`):

```bash
node scripts/check-deploy.mjs                                        # deploy guard
git push origin main                                                 # source of truth
npx wrangler pages deploy public --project-name holiday-friends-advent --branch main --commit-dirty=true
```

## Live verification — the route must never answer 404

A body the intake refuses proves the route exists without writing a row:

```bash
curl -s -o /dev/null -w '%{http_code}' -X POST \
  https://adventwithfriends.giving/api/_site/events \
  -H 'content-type: application/json' -d '{}'
# expected: 400 (refused body, nothing stored) — never 404
```

If a stored row is required as evidence, the check event must be marked so
Shipsite never counts it (`props.probe: 1`):

```bash
curl -s -X POST https://adventwithfriends.giving/api/_site/events \
  -H 'content-type: application/json' \
  -d '{"name":"page_view","path":"/","props":{"probe":1}}'
# expected: 2xx {"recorded":true,...}
```

No unmarked test events are posted to production's record.

## Acceptance mapping

1. **Production D1 contains `shipsite_events`** — migration `0006` applied with
   `npm run db:remote` (idempotent) before the deploy step.
2. **Live `POST /api/_site/events` answers 2xx, not 404** — the refused-body check
   above (400) or the probe-marked check (2xx) against the released domain.
3. **Evidence recorded here** — this file, under `docs/shipsite/changes/`.

## Handover checks

The repository CI / release pipeline runs the deterministic checks (never
self-reported): the route answers on the released deployment and the site's code
reads `analyticsTags` (run_qa_checks data lines), and the released home page loads
site_events, which Shipsite re-reads after the release.
