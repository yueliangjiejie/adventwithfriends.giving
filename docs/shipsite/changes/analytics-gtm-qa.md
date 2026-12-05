# QA evidence — site measurement / GTM (analytics-gtm)

Change: 统计装到正式站：gtm — install the owner's measurement stack on the live site.
Task: task_e8cd6df4fffa4c508c2d — "Extend analytics test and run QA checks".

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
code 1.

## Assertion inventory (tests/analytics.cjs)

1. Route: every `public/*.html` page references `/analytics.js`
   (`data: check=route pagesChecked=… loaderWired=… result=pass`).
2. analyticsTags: the loader references `analyticsTags` and reads all five
   keys (`analyticsTags.ga4`, `.clarity`, `.gtm`, `.cloudflare`,
   `.plausible`); tag ids never come from `process.env`, `import.meta.env` or
   `NEXT_PUBLIC_*` (`data: check=analyticsTags keysRead=… result=pass`).
3. No hardcoded ids (extended in this task): every vendor script URL is
   interpolated from `analyticsTags` — `…/gtag/js?id=${analyticsTags.ga4}`,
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

## Execution record

The generating agent has no execution tooling and does not self-report check
results; the two commands above run as the change's required checks and the
runtime/CI record is authoritative.

- `test:analytics` — status: pending runtime record. On success every
  `ok - …` assertion passes, the five `data: …` lines end with `result=pass`,
  and the tail line is `analytics qa: pass`.
- `test:release` — status: pending runtime record. On success the tail line
  is `PASS: clean release accepted; owner bootstrap and placeholder D1 blocked.`

## Change acceptance link

"The live home page loads gtm (Shipsite reads it after the release)": on the
production origin the loader pushes `{ 'gtm.start': Date.now(), event:
'gtm.js' }` onto `window.dataLayer` and appends
`https://www.googletagmanager.com/gtm.js?id=` + `analyticsTags.gtm`, so the
production HTML only needs `<script src="/analytics.js" defer></script>` in
the head — asserted for every page by check 1. Shipsite's post-release read
of the production page provides the final confirmation.
