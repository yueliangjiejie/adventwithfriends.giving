# Verification — strat-2026-12-09-70e5b83c «advent with friends» guide

Change: new SEO guide page `public/advent-with-friends.html` serving the long-tail keyword "advent with friends", with hub/related internal links and a sitemap entry. This quality review verifies the new page renders, its links resolve, the sitemap stays valid, `lastModified` is accurate, and the three other touched files (`public/index.html`, `public/how-it-works.html`, `public/sitemap.xml`) do not regress.

## Source-level review (integrated branch, pinned base 6b8a74940353)

- `public/advent-with-friends.html` — title, H1 and lead all target "advent with friends"; `meta[name="last-modified"]` = `2026-12-09`; canonical `https://adventwithfriends.giving/advent-with-friends.html`; `WebPage` JSON-LD present.
- Conversion path: the guide's `.seo-related` block links the create-a-calendar hub (`/#make-calendar`); the "What does it cost?" section surfaces the planned paid decorations (gold-foil wrapping) and routes readers to `/pricing` for the right-moment upgrade reveal.
- Internal links: guide → home hub, `/how-it-works/`, `/faq/`, `/pricing` plus the shared footer; backlinks exist from home (`.seo-fallback-links`) and how-it-works (`.seo-related`) to `/advent-with-friends.html`.
- `public/sitemap.xml` — well-formed XML, lists the guide at priority `0.7` with `lastmod` `2026-12-09`; no other entry's date was touched (`2026-12-04`/`2026-12-05` remain), so only this change moved a date.
- `public/index.html` / `public/how-it-works.html` — additive guide links only; structure, copy and interactions unchanged.

## Runtime checks

Executed and recorded by the runtime/CI (not self-reported here). The new smoke check follows the `tests/how-it-works.cjs` pattern: Playwright chromium against `http://localhost:8788` (start the dev server with `npm run dev`), Google Fonts aborted, pageerror and non-GET `/api/` requests captured; it exits non-zero on any failure.

| Command | Covers | Expected output |
| --- | --- | --- |
| `node tests/advent-friends-guide.cjs` | Guide render, keyword targeting, internal-link reachability (HTTP 200), sitemap validity + lastmod match, home/how-it-works backlinks, paid-decoration pricing path, no JS errors or API writes | `PASS: advent-with-friends guide renders for its keyword, … no JS errors or API writes.` |
| `npm run test:layout` | `index.html` calendar-first layout regression | existing PASS line unchanged |
| `npm run test:guide` | `how-it-works.html` guide interactions regression | existing PASS line unchanged |

Note: `package.json` is outside this task's writable scope, so no npm alias was added — run the smoke check directly with `node tests/advent-friends-guide.cjs` while the dev server is up (same Playwright prerequisite as `test:guide` / `test:browser`).

## lastModified accuracy

- The guide's `meta[name="last-modified"]` and its sitemap `lastmod` are both `2026-12-09`, matching this change date; the smoke check asserts their equality.
- No other sitemap entry was bumped, so older pages keep truthful dates.
