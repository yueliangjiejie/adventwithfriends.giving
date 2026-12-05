# QA evidence — site measurement / GTM (analytics-gtm)

Change: 统计装到正式站：gtm — install the owner's measurement stack on the live site.
Task: task_58ed3ef36e7c46569f82 — "Deploy change branch to production and verify GTM on live home page".

## What is under test

- `public/analytics.js` is the single loader wired into every `public/*.html`
  page via `<script src="/analytics.js" defer></script>`. It is production-gated
  (`window.location.hostname === PRODUCTION_HOSTNAME`, matching the site
  canonical origin `adventwithfriends.giving`), so preview deployments and
  localhost never load measurement.
- Tag ids come from `analyticsTags` (the inline snapshot mirrors the owner's
  `lib/site-config.json`; Shipsite keeps that config current, so an id swap
  needs no code change). GA4, Clarity, GTM, Cloudflare Web Analytics and
  Plausible load only when their key exists. Vendor bootstrap code is ordinary
  JavaScript (dataLayer/gtag, clarity queue, `gtm.start` pushed before the
  `gtm.js` script), never script-text strings.
- `public/_headers` allows the vendor hosts in the Content-Security-Policy:
  `https://www.googletagmanager.com`, `https://*.google-analytics.com`,
  `https://*.clarity.ms`, `https://static.cloudflareinsights.com`,
  `https://cloudflareinsights.com`, `https://plausible.shipsolo.io`.

## Required-check commands

| Command | Script | Required check |
| --- | --- | --- |
| `npm run test:analytics` | `node tests/analytics.cjs` | `test:analytics` |
| `npm run test:release` | `node tests/release-guard.mjs` | `test:release` |

`tests/release-guard.mjs` runs `scripts/check-deploy.mjs` against a temp
fixture: a clean `wrangler.toml` passes; a `public/_seed.html` owner-bootstrap
file and the all-zero placeholder D1 database id are both refused with exit
code 1. On this snapshot `wrangler.toml` carries the real D1 id
`9b86df2d-740c-420b-9403-11540606b7d2`, so the placeholder refusal does not
apply; the seed check re-runs at deploy time via `npm run deploy`.

## Assertion inventory (tests/analytics.cjs)

1. Route: every `public/*.html` page references `/analytics.js`
   (`data: check=route pagesChecked=… loaderWired=… result=pass`).
2. analyticsTags: the loader references `analyticsTags` and reads all five
   keys (`analyticsTags.ga4`, `.clarity`, `.gtm`, `.cloudflare`,
   `.plausible`); tag ids never come from `process.env`, `import.meta.env` or
   `NEXT_PUBLIC_*` (`data: check=analyticsTags keysRead=… result=pass`).
3. No hardcoded ids: every vendor script URL is interpolated from
   `analyticsTags` — `…/gtag/js?id=${analyticsTags.ga4}`,
   `…/tag/${analyticsTags.clarity}`, `…/gtm.js?id=${analyticsTags.gtm}`,
   `JSON.stringify({ token: analyticsTags.cloudflare })`, and
   `analyticsTags.plausible.src` with `data-domain` — and no id-like literal
   (`G-…`, `GTM-…`, 32-hex token) appears outside the single inline
   `FALLBACK_ANALYTICS_TAGS` snapshot, which is compared key-by-key with
   `lib/site-config.json` whenever that file is present.
4. Vendor allowlist: the only URLs in the loader are the five vendor endpoints
   (gtag.js, clarity.ms/tag, gtm.js, static beacon.min.js and the Plausible
   src read from config); GTM's `gtm.start` dataLayer event precedes the
   `gtm.js` script (`data: vendorUrls … result=pass`).
5. CSP: `public/_headers` declares a Content-Security-Policy containing all
   six required analytics hosts (`data: csp requiredHosts=6/6 result=pass`).
6. Production gate: `PRODUCTION_HOSTNAME` matches the canonical origin and
   tag loading is invoked only inside the hostname gate
   (`data: productionGate … result=pass`).

## Release path (this task)

The site ships as static assets on Cloudflare Pages; the production gate is
the loader's hostname check (the static equivalent of a
`NEXT_PUBLIC_BUILD_ENV=production` guard — previews never match the
production hostname, so they render and load no analytics), and the change
branch is integrated to `main` through the repository's release path:

1. Integrate `shipsite/change-chg-analytics-*` into `main` on GitHub
   (private repo, `main` is the source of truth per DEPLOYMENT.md).
2. `npm run test:release` and `npm run test:analytics` must be green before
   the deploy (these are the change's required checks).
3. `npm run deploy` — this runs `scripts/check-deploy.mjs` first (refuses
   `public/_seed.html` and a placeholder D1 id), then
   `wrangler pages deploy public --project-name holiday-friends-advent
   --branch main --commit-dirty=true`, which is the production deployment;
   preview branches are deployed separately and stay analytics-free by the
   hostname gate.

## Live verification (change acceptance)

"The live home page loads gtm (Shipsite reads it after the release)": after
the production release, Shipsite's read of `https://adventwithfriends.giving/`
must show the page wiring `/analytics.js` and the GTM request
`https://www.googletagmanager.com/gtm.js?id=GTM-MTS89HXR` (the loader pushes
`{ 'gtm.start': Date.now(), event: 'gtm.js' }` onto `window.dataLayer` and
then appends that script from `analyticsTags.gtm`). The runtime performs the
deployment and the post-release read; its record is authoritative.

## Execution record

The generating agent has no execution tooling and does not self-report check,
build or deploy results; the two commands above run as the change's required
checks and the runtime/CI record is authoritative.

- `test:analytics` — status: pending runtime record. On success every
  `ok - …` assertion passes, the six `data: …` lines end with `result=pass`,
  and the tail line is `analytics qa: pass`.
- `test:release` — status: pending runtime record. On success the tail line
  is `PASS: clean release accepted; owner bootstrap and placeholder D1 blocked.`
- Production deploy of the change branch via `npm run deploy` — status:
  pending runtime record.
- Live home-page GTM read on `https://adventwithfriends.giving/` — status:
  pending the runtime's post-release read; on success it must find
  `https://www.googletagmanager.com/gtm.js?id=GTM-MTS89HXR`.
- Preview deployments load no analytics — guaranteed by the loader's
  production-hostname gate, asserted by `tests/analytics.cjs` check 6.
