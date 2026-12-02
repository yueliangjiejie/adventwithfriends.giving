# Launch record

## Target

- Cloudflare Pages project: `holiday-friends-advent`
- Intended public URL: https://holiday-friends-advent.pages.dev
- Production branch: `main`
- Intended isolated D1 database: `holiday-friends-advent` (East North America location hint)

The Pages project exists. No successful production deployment or database provisioning has been recorded yet. Cloudflare rejected creation of the isolated D1 database because this account is at its ten-database limit. The owner chose to free an unused database; no existing application database was modified or deleted by this task.

## Release procedure

1. Create the isolated database: `npx wrangler d1 create holiday-friends-advent --location enam`.
2. Replace the all-zero database ID in `wrangler.toml` with the returned ID. Keep the binding name `DB`.
3. Apply all migrations to this database with `npm run db:remote`.
4. Run `npm run build`, then `npm run deploy`. The deploy script refuses the placeholder database ID.
5. Run `TEST_URL=https://holiday-friends-advent.pages.dev npm run test:api` for a temporary, self-deleting production smoke calendar.
6. Open the returned Pages URL in two independent browsers and confirm sharing, note creation and owner access.

Purchased custom domain confirmed by the owner: adventwithfriends.giving. The owner is adding it to Cloudflare. DNS/Pages binding and HTTPS have not yet been verified. The Pages URL remains the fallback launch URL once the database is provisioned.

## Local verification

Wrangler 4.169.1 is installed in the project through npm ci. The lockfile pins dependencies; ws is overridden to patched 8.23.0. The install audit reports zero vulnerabilities. The release build and acceptance checks have run using this installed runtime.

- `npm run db:local`, then `npm run dev` starts the real D1-backed app.
- `npm run test:api` checks actual API permissions, anonymous messages, secrecy before unlocking, author rereads, collision handling, three-note limit, recovery, ornament idempotency, reactions, reporting, and deletion.
- Set `WRANGLER_BIN` to the installed `wrangler/bin/wrangler.js` when running the API or browser checks locally to include previous-year review fixtures. Those fixtures run only on localhost, and temporary calendars are deleted afterward.
- `npm run test:browser` requires Playwright available to Node; `PLAYWRIGHT_MODULE` can point at an existing installation. It checks two-browser owner/friend flows, escaping, recovery, private promises, reactions, responsive fit, review and PNG download.
- Browser acceptance screenshots and an exported PNG are under `docs/previews/`. They contain temporary local test data, including a previous-year fixture, not production user content.

## Reports and operations

Reports are stored in `reports` and do not automatically hide messages. Review them through D1 using a deliberate operator query; keep note bodies out of routine logs. Calendar owners can delete their entire calendar. This version has no separate moderation dashboard or notification system.

The database request limiter is an initial abuse-control layer. A browser identity enforces the three-note experience; clearing browser storage can create a new identity. Monitor real usage before increasing limits or expanding infrastructure.

Latest checks also cover animated gift cancellation (no delayed note overwrites a new dialog), skip, reduced motion, all 24 ornaments, golden scene, PNG export of the actual SVG village, clean-URL privacy routing, request throttling, and absolute PNG share metadata. All passed locally.

The current release also requires migration 0004_shared_promises.sql for shared promise confirmations, crafted gold badges and stored Christmas wishes. The generated local WebP artwork and its prompts are documented in docs/ART_DIRECTION.md.

The upgraded release compiled successfully; latest isolated D1 provisioning retry still returned the database quota error. No production deployment of the upgraded application has been recorded.
