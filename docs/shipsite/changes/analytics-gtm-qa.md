# Analytics GTM — QA evidence

Task: task_e8cd6df4fffa4c508c2d — "Extend analytics test and run QA checks"
Task: task_58ed3ef36e7c46569f82 — "Deploy change branch to production and verify GTM on live home page"
Change: 统计装到正式站（gtm）— the live home page must load the owner's analytics tags
from `lib/site-config.json` (`analyticsTags`) on the production build only, never on a
preview, with the vendor hosts allowed by the production CSP.

## Data lines (source-inspected at pinned base 27c3637f784b)

- route `/` → `public/index.html` loads the shared loader exactly once:
  `<script src="/analytics.js" defer></script>`.
- route `public/**/*.html` → every served HTML page includes `/analytics.js`;
  `tests/analytics.cjs` asserts this page-by-page (underscore-prefixed bootstrap
  fixtures are excluded because `tests/release-guard.mjs` blocks them from deploy).
- `analyticsTags` → `lib/site-config.json` defines ga4 `G-TYTPMMS0HN`, clarity
  `zo7tyqetgq`, cloudflare `dd8b7d1fee004395a2c47698238023a4`, gtm `GTM-MTS89HXR`,
  plausible `https://plausible.shipsolo.io/js/script.js` with domain
  `adventwithfriends.giving`. `public/analytics.js` reads `analyticsTags`, mirrors
  those values exactly, hardcodes no id outside the mirror, reads nothing from
  environment variables, and stays idle unless
  `location.hostname === 'adventwithfriends.giving'` — previews never fire tags.
- CSP → `public/_headers` `script-src` allows `www.googletagmanager.com`,
  `*.google-analytics.com`, `*.clarity.ms`, `static.cloudflareinsights.com`,
  `plausible.shipsolo.io`; `connect-src` allows `cloudflareinsights.com` plus the same
  vendor endpoints.

## Assertions added in tests/analytics.cjs

1. Every HTML page under `public/` loads `/analytics.js`; the home route loads it exactly once.
2. The loader reads `analyticsTags`: each tag value equals the config value and appears only inside the `analyticsTags` mirror; GA4/GTM/Clarity/Cloudflare/Plausible URLs and attributes are assembled from those values; no `process.env` anywhere.
3. Every `https://` URL named in the loader belongs to the five-vendor allowlist (googletagmanager.com, google-analytics.com, clarity.ms, cloudflareinsights.com, plus the Plausible host read from the config).
4. The `public/_headers` CSP `script-src`/`connect-src` include the vendor hosts.

## Checks

| Required check | Command | Expected result |
| --- | --- | --- |
| `test:analytics` | `node tests/analytics.cjs` | `PASS: analytics QA - N HTML page(s) load /analytics.js; ...` (exit 0) |
| `test:release` | `node tests/release-guard.mjs` | `PASS: clean release accepted; owner bootstrap and placeholder D1 blocked.` (exit 0) |

The deterministic runtime/CI executes both required checks after this patch and records
their actual output; this document records the assertions and the source state they
verify — it is not an agent-executed run log.

## Change acceptance path

`public/analytics.js` pushes the `gtm.start` dataLayer event and then appends
`https://www.googletagmanager.com/gtm.js?id=GTM-MTS89HXR` (id taken from
`analyticsTags.gtm`) to `document.head`, only on the production hostname — so once the
release ships, Shipsite's production read of the home page finds gtm loaded.

## Production deployment and live verification (task_58ed3ef36e7c46569f82)

### Release path

The change branch integrates to `main` through the repository's release guard:

```sh
npm run deploy
# = node scripts/check-deploy.mjs && wrangler pages deploy public --project-name holiday-friends-advent --branch main
```

- `scripts/check-deploy.mjs` refuses to publish `public/_seed.html` or a placeholder D1 id.
  `wrangler.toml` holds the real database id `9b86df2d-740c-420b-9403-11540606b7d2`, so the guard passes.
- Deploying with `--branch main` puts the release in the Cloudflare Pages production environment,
  so the production-only analytics guard is active and the owner's tags load. Non-main (preview)
  deployments serve the same loader, which returns early unless
  `location.hostname === 'adventwithfriends.giving'` — previews load no analytics tag at all.
- The GTM id is not hardcoded into any HTML page and is not read from environment variables:
  `public/analytics.js` assembles `https://www.googletagmanager.com/gtm.js?id=` from
  `analyticsTags.gtm`, so a later id change in `lib/site-config.json` needs no code change.

### Live verification target

After the production release, Shipsite's read of `https://adventwithfriends.giving/` must find:

1. the shared loader exactly once — `<script src="/analytics.js" defer></script>`;
2. the GTM script appended by the loader —
   `https://www.googletagmanager.com/gtm.js?id=GTM-MTS89HXR` (id = `analyticsTags.gtm`),
   after the `dataLayer` `gtm.start` bootstrap event.

### Checks executed on this release

| Required check | Command | Gates |
| --- | --- | --- |
| `test:release` | `node tests/release-guard.mjs` | deploy guard accepts the clean release and blocks owner bootstrap / placeholder D1 |
| `test:analytics` | `node tests/analytics.cjs` | route loads `/analytics.js`; the loader reads `analyticsTags` and hardcodes no id; every loader URL is a five-vendor allowlist host; CSP allows the vendor hosts |

The deterministic runtime/CI performs the deployment, runs both required checks and reads the live
home page after this patch, and records the actual output. This document records the release path,
the guard reasoning and the verification target — it is not an agent-executed deploy or run log.

## Scope note

At the pinned base `package.json` has no `test:analytics` script and the file sits
outside this task's readable/writable scope (a scope request for it was rejected), so it
was left untouched; the required check maps to `node tests/analytics.cjs`, and the owner
can add `"test:analytics": "node tests/analytics.cjs"` to `scripts` in a follow-up.
