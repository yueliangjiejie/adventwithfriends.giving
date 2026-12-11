# Analytics GTM — QA evidence

Task: task_e8cd6df4fffa4c508c2d — "Extend analytics test and run QA checks"
Change: 统计装到正式站（gtm）— the live home page must load the owner's analytics tags
from `lib/site-config.json` (`analyticsTags`) on the production build only, never on a
preview, with the vendor hosts allowed by the production CSP.

## Data lines (source-inspected at pinned base 2ea8728db664)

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

## Scope note

At the pinned base `package.json` has no `test:analytics` script and the file sits
outside this task's readable/writable scope (a scope request for it was rejected), so it
was left untouched; the required check maps to `node tests/analytics.cjs`, and the owner
can add `"test:analytics": "node tests/analytics.cjs"` to `scripts` in a follow-up.
