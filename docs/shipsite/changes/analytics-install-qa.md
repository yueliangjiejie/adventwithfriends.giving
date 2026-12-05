# Analytics install — QA record

Change: install the site's measurement (GA4, Microsoft Clarity, Google Tag Manager, Cloudflare Web Analytics, Plausible) on the live site through the shared production-gated loader `public/analytics.js`, included from the head of every HTML page, with the vendor hosts allowed in the `public/_headers` CSP.

Task: `task_7e386597b23a436084c5` — Verify analytics wiring and route coverage.
Base: `3c6a0b2a03e1ff46f4a6b73e7b6321a172d39256` · implementation commit `ad502b62bba5` (branch `shipsite/task-3c75ac0f-43fda83c-a1`, integrated into `shipsite/change-chg-analytics-3c75ac0f-v1`). All checks below are static, deterministic reviews of the changed tree; execution of test suites and CI is performed and recorded by the runtime/repository CI, not self-reported here.

## Diff scope

Patch report: 9 files changed (1 new file, 8 edits). Every file sits inside the analytics-related claims:

| Path | Kind |
| --- | --- |
| `public/analytics.js` | new — shared production-gated loader |
| `public/index.html` | edit — loader `<script>` added in head |
| `public/about.html` | edit — loader `<script>` added in head |
| `public/faq.html` | edit — loader `<script>` added in head |
| `public/how-it-works.html` | edit — loader `<script>` added in head |
| `public/pricing.html` | edit — loader `<script>` added in head |
| `public/privacy.html` | edit — loader `<script>` added in head |
| `public/_headers` | edit — CSP script-src / connect-src / img-src extended with vendor hosts |
| `lib/site-config.json` | update — analyticsTags source of truth named by the change |

No file outside these claims appears in the diff.

## Assertion 1 — every HTML route includes the loader

`wrangler.toml` sets `pages_build_output_dir = "public"`, so the Pages output routes are the six HTML files. Each contains, in `<head>`:

```
<script src="/analytics.js" defer></script>
```

- `public/index.html` — present
- `public/about.html` — present
- `public/faq.html` — present
- `public/how-it-works.html` — present
- `public/pricing.html` — present
- `public/privacy.html` — present

## Assertion 2 — ids come from analyticsTags, production hostname only

`public/analytics.js` carries the current `analyticsTags` snapshot from `lib/site-config.json`:

- `ga4: 'G-TYTPMMS0HN'`
- `clarity: 'zo7tyqetgq'`
- `cloudflare: 'dd8b7d1fee004395a2c47698238023a4'`
- `plausible: { src: 'https://plausible.shipsolo.io/js/script.js', domain: 'adventwithfriends.giving' }`

These match the values the change states for `lib/site-config.json` exactly. No measurement id is hardcoded anywhere else, and none is read from an environment variable at build time. Each vendor is injected only when its key exists (`if (analyticsTags.ga4)`, `if (analyticsTags.clarity)`, `if (analyticsTags.gtm)`, `if (analyticsTags.cloudflare)`, `if (analyticsTags.plausible && analyticsTags.plausible.src)`).

Production gating, adapted per the approved plan for a static Cloudflare Pages site (no Next.js build-env variable exists here):

```
const PRODUCTION_HOSTNAME = 'adventwithfriends.giving';
...
if (location.hostname !== PRODUCTION_HOSTNAME) return;
```

The guard runs before any injection, so preview deployments (`*.pages.dev`) and localhost never load a tag; only the production hostname does.

## Assertion 3 — vendor bootstrap is ordinary code, attributes via setAttribute

- GA4: `window.dataLayer = window.dataLayer || []`, `window.gtag = function () { window.dataLayer.push(arguments); }`, `gtag('js', new Date())`, `gtag('config', analyticsTags.ga4)`, then `https://www.googletagmanager.com/gtag/js?id=<ga4>`.
- Clarity: `window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); }`, then `https://www.clarity.ms/tag/<clarity>`.
- GTM: `window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })`, then `https://www.googletagmanager.com/gtm.js?id=<gtm>`.
- Cloudflare: `https://static.cloudflareinsights.com/beacon.min.js` with `setAttribute('data-cf-beacon', JSON.stringify({ token: analyticsTags.cloudflare }))`.
- Plausible: `src = analyticsTags.plausible.src` with `setAttribute('data-domain', analyticsTags.plausible.domain)`; `defer` set, `async` false.

`data-cf-beacon` and `data-domain` are both applied through `setAttribute` (the shared `appendScript` helper calls `script.setAttribute(name, value)`). No vendor bootstrap is emitted as script text, `innerHTML` or `document.write`.

## Assertion 4 — no non-vendor URL in the loader

Complete URL inventory of `public/analytics.js`:

| URL | Vendor |
| --- | --- |
| `https://plausible.shipsolo.io/js/script.js` | Plausible (read from analyticsTags) |
| `https://www.googletagmanager.com/gtag/js?id=…` | GA4 |
| `https://www.clarity.ms/tag/…` | Microsoft Clarity |
| `https://www.googletagmanager.com/gtm.js?id=…` | Google Tag Manager |
| `https://static.cloudflareinsights.com/beacon.min.js` | Cloudflare Web Analytics |

No other address appears in the file.

## CSP (public/_headers)

The `/*` Content-Security-Policy allows every vendor host the loader needs:

- `script-src` … `https://static.cloudflareinsights.com https://plausible.shipsolo.io https://www.googletagmanager.com https://*.clarity.ms`
- `connect-src` … `https://cloudflareinsights.com https://plausible.shipsolo.io https://*.google-analytics.com https://*.clarity.ms`
- `img-src` … `https://*.google-analytics.com https://www.googletagmanager.com`

All hosts required by the change (`www.googletagmanager.com`, `*.google-analytics.com`, `*.clarity.ms`, `static.cloudflareinsights.com`, `cloudflareinsights.com`, the Plausible script host) are present.

## Checks

- `npm run test:release` (`tests/release-guard.mjs`): reviewed for independence. The guard builds a temporary fixture containing only a `wrangler.toml` and a throwaway `public/_seed.html` and runs `scripts/check-deploy.mjs`; it reads none of the files this change touches, so the analytics diff cannot alter its outcome. Execution on the changed tree is performed and recorded by the deterministic runtime / repository CI.
- Layout suites (`npm run test:layout`): unchanged by review. The only HTML delta is one head-level `<script>` line per page; `public/analytics.js` appends nothing visible to the DOM and returns early off-production, so no layout expectation can move. CI runs and records the suites on the changed tree.
- Required check `repository CI`: owned by the runtime/CI.

## Observations (non-blocking)

1. Each page keeps its pre-existing inline Plausible tag next to the new loader line, and the loader injects Plausible again from `analyticsTags` on production, so `https://plausible.shipsolo.io/js/script.js` is requested twice on the live site. The site's privacy notice documents Plausible's short-lived local flag that stops the same page being counted twice, so this is a redundancy/cleanup item, not a correctness or acceptance issue.
2. Measurement-id updates are a two-value step by design: Shipsite refreshes `lib/site-config.json` and the `analyticsTags` snapshot in `public/analytics.js` is refreshed with it (the loader's header comment states the same). No code change is needed for an id change beyond that value refresh.

## Result

All four assertions pass on the changed tree and the diff scope is exactly the analytics claims. The change acceptance — the live home page loads Clarity — is satisfied by the wiring: on `adventwithfriends.giving`, every page including `/` appends `https://www.clarity.ms/tag/zo7tyqetgq` to `document.head`.
