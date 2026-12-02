# Four-step action guide

Reference reviewed: https://adventwithfriends.com/ . Its explanation uses real mobile screens for making a calendar, sharing, writing a note, and opening a door. This project uses that capability-level structure with its own design, screenshots, copy and interactions; no competitor screenshots or artwork were imported.

## Delivered section

The former short text strip is replaced by a warm parchment second section at `/#how-it-works`:

1. Create your calendar — focus the real name field and begin creating.
2. Share your link — show an example invitation, explain the actual invite/copy actions, then return to creation to get a real link.
3. Friends leave notes — try a local practice form with sticker selection, non-empty/200-character checks, and a safe escaped read preview.
4. Open one gift a day — preview a readable gift and explain December 1–24, past-day access and future-day secrecy.

All four actual screenshots can be enlarged. The final invitation returns to the actual create form without clearing an already-entered name. Desktop uses four columns; mobile uses a readable two-by-two layout. Hash entry is handled after dynamic home rendering.

## Screenshot provenance

`public/guide/create.webp`, `share.webp`, `write.webp`, and `open.webp` were captured from the actual local Pages/D1 app using independent maker/friend browser contexts. Names Avery and Sam and their note are example data. The capture script creates a temporary local calendar, fills a real note, opens it as the maker, and deletes that calendar afterwards.

- Capture source: scripts/capture-guide.cjs
- Uncompressed captures: docs/previews/guide-*.png
- Delivery format: 390×780 WebP, roughly 159 KiB total for four pictures
- Website screenshots: docs/previews/how-it-works-desktop.png and how-it-works-mobile.png

Practice interactions are explicitly labelled. They do not send a message, create a calendar, post a note, or write to the API. Only the user's submission through the actual create form creates real data.

## Verification

`npm run test:guide` verifies image loading, four steps, hash entry, enlargement, invitation/creation focus, practice length validation and HTML escaping, no API writes during practice, and overflow at 390px/320px. `npm run test:layout` verifies the calendar and side actions still fit in the first screen. The release build also passes.

Set PLAYWRIGHT_MODULE to an available Playwright installation when the package is not available to Node directly. `npm run capture:guide` is intentionally restricted to localhost/127.0.0.1.

## Functional heading hierarchy

The primary heading now says “Four simple steps to your Christmas calendar.” The former “A name. A link. 24 little reasons to smile.” is a small supporting line. Step titles name the concrete actions: Create, Share, Friends leave notes, Open one gift a day. Heading hierarchy and overflow are checked at 1280/813/390/320px, including the user’s 813px review size.

Theme choices use newly generated tangible gingerbread, snow-globe and candy-cane illustrations rather than outline symbols. Sources, final prompts and asset paths: docs/theme-art-prompts.json. Each delivery asset is a transparent 156×156 WebP displayed at 52×52.
