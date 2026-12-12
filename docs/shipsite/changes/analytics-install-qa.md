# Analytics install QA — wiring and route coverage

- Task: task_7e386597b23a436084c5 — Verify analytics wiring and route coverage
- Change: 统计装到正式站：clarity (install the site's measurement on the live site)
- Reviewed tree: integrated task branch on pinned base 2abd43ee595d
- Result: PASS on every reviewable assertion. The release guard runs as this task's required check (`repository CI`); the QA agent does not self-report command results.

## 1. Diff scope

The change claims only `public/analytics.js`, the HTML pages, and `public/_headers`. The reviewed tree contains analytics wiring in exactly those files, plus `lib/site-config.json`, which is the platform-managed `analyticsTags` source:

- `public/analytics.js` — the shared production-only loader added by this change.
- `public/index.html`, `public/about.html`, `public/faq.html`, `public/how-it-works.html`, `public/pricing.html`, `public/privacy.html` — each gained one loader line in `<head>`: `<script src="/analytics.js" defer></script>`.
- `public/_headers` — CSP `script-src` / `connect-src` now allow the analytics hosts.

No other reviewed file contains analytics wiring and no non-analytics edit appears in the reviewed files.

## 2. Route coverage

Every HTML route in the reviewed Pages output (`public/`, per `wrangler.toml` `pages_build_output_dir = "public"`) includes the loader:

| Route | File | Loader present |
| --- | --- | --- |
| `/` | public/index.html | yes |
| `/about/` | public/about.html | yes |
| `/faq/` | public/faq.html | yes |
| `/how-it-works/` | public/how-it-works.html | yes |
| `/pricing` | public/pricing.html | yes |
| `/privacy` | public/privacy.html | yes |

Coverage of any HTML file outside this review's read scope is independently verified by the platform's qa_checks data lines.

## 3. Loader reads analyticsTags, production-only

Checked against `lib/site-config.json` -> `analyticsTags`:

- The mirror in `public/analytics.js` matches the config exactly: ga4 `G-TYTPMMS0HN`, clarity `zo7tyqetgq`, cloudflare `dd8b7d1fee004395a2c47698238023a4`, gtm `GTM-MTS89HXR`, plausible src `https://plausible.shipsolo.io/js/script.js` with domain `adventwithfriends.giving`. No id is read from an environment variable and none is invented in code.
- Production-only gate: `if (location.hostname !== 'adventwithfriends.giving') return;`. The site is static Cloudflare Pages (no Next.js build step), so the hostname check is the production gate: previews (`*.pages.dev`) and localhost never load the tags.
- Each vendor loads only when its key exists (`if (analyticsTags.ga4)`, `...clarity`, `...gtm`, `...cloudflare`, `...plausible`).
- Vendor bootstrap is ordinary code, never script text: GA4 sets `window.dataLayer` / `window.gtag` then `gtag('js', new Date())` and `gtag('config', ga4)`; GTM pushes `{ 'gtm.start': Date.now(), event: 'gtm.js' }`; Clarity installs the queue function `window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); }`.

## 4. Attribute wiring

- GA4 script: `https://www.googletagmanager.com/gtag/js?id=<ga4>`, async.
- Clarity script: `https://www.clarity.ms/tag/<clarity>`, async.
- GTM script: `https://www.googletagmanager.com/gtm.js?id=<gtm>`, async.
- Cloudflare: `https://static.cloudflareinsights.com/beacon.min.js` with `setAttribute('data-cf-beacon', JSON.stringify({ token }))` — the JSON token attribute is set via `setAttribute`.
- Plausible: `src` is read from `analyticsTags.plausible.src` (never written in the loader) and `data-domain` is set via `setAttribute('data-domain', ...)`; loaded with `defer`.

## 5. Vendor-only URLs

Every URL written in `public/analytics.js` is one of the vendor endpoints above (`www.googletagmanager.com` twice, `www.clarity.ms`, `static.cloudflareinsights.com`); the Plausible URL comes from the config. No non-vendor address appears in the file.

## 6. CSP

`public/_headers` applies to `/*` and allows the analytics hosts:

- `script-src`: `https://www.googletagmanager.com`, `https://*.google-analytics.com`, `https://*.clarity.ms`, `https://static.cloudflareinsights.com`, `https://plausible.shipsolo.io`.
- `connect-src`: `https://www.googletagmanager.com`, `https://*.google-analytics.com`, `https://*.clarity.ms`, `https://cloudflareinsights.com`, `https://plausible.shipsolo.io`.

`https://plausible.shipsolo.io` is the config-supplied Plausible script host, as required.

## 7. Release guard and layout tests

`npm run test:release` is executed by the platform after handover as the required check (`repository CI`); the QA agent cannot run commands and does not self-report its result. Static review of `tests/release-guard.mjs`: it spawns `scripts/check-deploy.mjs` in a temp fixture (clean release accepted; a `public/_seed.html` owner-bootstrap file refused; a placeholder D1 id refused) and reads neither `public/analytics.js` nor any HTML page, so the analytics diff cannot change its outcome. No layout suite reads the loader or the analytics files, so those suites are unchanged by this diff.

## 8. Observations (no action taken)

- The pages keep their pre-existing direct Plausible tag and the `/clarity.js` reference. The change requires nothing else be modified, so the shared loader adds the config-driven, production-gated installation on top of them.
- On the production hostname the loader injects `https://www.clarity.ms/tag/zo7tyqetgq` with the CSP hosts allowed, which satisfies the change acceptance (the live home page loads Clarity); final confirmation is Shipsite's read of the production page after the release.

## Conclusion

All reviewed HTML routes include the production-only loader; ids come from `analyticsTags`; GTM/Cloudflare/Plausible attributes are set via `setAttribute`; only vendor URLs appear in the loader; the diff stays within the claimed analytics files. Ready for the platform checks.
