# Analytics / GTM — QA evidence

Change: 统计装到正式站：gtm — install the site's measurement tags on the live site.
Task: task_e40b8e24941447e8a3b9 — Verify tag loading and run QA checks.

## What this document records

The deterministic QA check for the analytics change, its assertions, and the
structured `data:` lines it emits for QA tooling. This document does **not**
claim a live-page verification: confirming that the live home page loads `gtm`
is done by Shipsite reading the production page **after the release** (change
acceptance). Nothing in this task deploys, and nothing here observes
production.

## Deterministic check

- File: `tests/analytics.cjs`
- npm script: `test:analytics` — run with `npm run test:analytics`
- Inputs: repository text only (no network, no browser, no secrets).

### Assertions

1. `public/analytics.js` reads `analyticsTags` for all five keys (`ga4`,
   `clarity`, `gtm`, `cloudflare`, `plausible`) and contains no env or
   build-time id reads (`process.env`, `import.meta.env`, `NEXT_PUBLIC_*`).
2. `public/analytics.js` contains only the five allowed vendor URL patterns:
   GA4 `https://www.googletagmanager.com/gtag/js?id=`, Clarity
   `https://www.clarity.ms/tag/`, GTM
   `https://www.googletagmanager.com/gtm.js?id=`, Cloudflare
   `https://static.cloudflareinsights.com/beacon.min.js`, and Plausible
   `https://plausible.shipsolo.io/js/script.js`. The load path reads the
   Plausible address from `analyticsTags.plausible.src`; the literal only
   appears in the inline config snapshot. When `lib/site-config.json` exists,
   the inline snapshot must match its `analyticsTags` values.
3. Route wiring: every `public/*.html` page references the loader via
   `<script src="/analytics.js" defer></script>`.
4. `public/_headers` CSP includes the required hosts:
   `https://www.googletagmanager.com`, `https://*.google-analytics.com`,
   `https://*.clarity.ms`, `https://static.cloudflareinsights.com`,
   `https://cloudflareinsights.com`, `https://plausible.shipsolo.io` (matched
   as whole directive tokens).
5. Production gate: the loader defines `PRODUCTION_HOSTNAME`, gates on
   `window.location.hostname === PRODUCTION_HOSTNAME`, invokes
   `resolveAnalyticsTags().then(loadVendorTags)` only after the gate, and the
   gate origin matches the canonical origin on `public/index.html`.
6. GTM bootstrap: the loader pushes the `gtm.start` / `gtm.js` dataLayer event
   before appending the `https://www.googletagmanager.com/gtm.js?id=` script.

## Data lines emitted

QA tooling parses these lines. The first two are the acceptance-relevant ones:
they check the route wiring and that the code reads `analyticsTags`.

    data: check=route pagesChecked=<pages> loaderWired=<pages> result=pass
    data: check=analyticsTags keysRead=ga4,clarity,gtm,cloudflare,plausible result=pass
    data: vendorUrls found=<urls> unknown=0 result=pass
    data: csp requiredHosts=6/6 result=pass
    data: productionGate origin=adventwithfriends.giving result=pass

The final line is `analytics qa: pass` (exit 0) or `analytics qa: fail (...)`
(exit 1). The `result=pass` values above are what the assertions expect for
the current snapshot; the deterministic runtime records the actual run.

## Execution

`run_qa_checks` / repository CI executes `npm run test:analytics` as the
required deterministic check and records the result. No manual run is claimed
by this document.

## Repository state covered

- `public/analytics.js`: production-only loader. Tag ids come from the served
  `lib/site-config.json` copy with an inline fallback snapshot of the same
  `analyticsTags` object; each vendor tag (GA4 gtag.js, Clarity, GTM,
  Cloudflare Web Analytics, Plausible) loads only when its key is present.
- All seven `public/*.html` pages (index, pricing, privacy, faq, about,
  how-it-works, 404) reference `/analytics.js`.
- `public/_headers` CSP allows the vendor hosts across `img-src`,
  `script-src` and `connect-src`.

## Boundary

- No deployment is performed or claimed by this task.
- No live-page verification is claimed. Shipsite reads the production home
  page after the release to confirm `gtm` loads (change acceptance: 'The live
  home page loads gtm').
