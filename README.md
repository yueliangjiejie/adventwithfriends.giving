# Advent Friends — Friends Advent Calendar

A mobile-first Advent calendar built with static HTML/CSS/JavaScript and Cloudflare Pages Functions + D1.

## Try it with friends

Follow the [Advent With Friends walkthrough](https://adventwithfriends.giving/how-it-works) to start a free calendar without an account. For a 12-day countdown, invite four friends to write three notes each. Give each person a different set of dates between December 13 and 24. If you start late, choose a future date to keep a note a surprise. The calendar uses the maker's time zone.

For one recipient, [preview a Christmas gift](https://adventwithfriends.giving/gift) for free. Creating the link uses one paid wrap. Anyone with the link can open the gift immediately, so share it privately.

See [开发计划.md](./开发计划.md) for the current build status and the staged town, unwrapping, reactions, daily prompts, and keepsake poster roadmap.

## Local setup

1. Install Node.js 20+ and run `npm install`.
2. Create the local D1 database and apply the schema:

   ```sh
   npx wrangler d1 migrations apply DB --local
   ```

3. Start the Pages dev server with `npm run dev` and open the local URL Wrangler prints.

Open the homepage → Write for free to compose a tree letter, or `/play` → Christmas Wish Tree to play. The letter is encoded in the URL fragment. Anyone with the link can read it. No database record is created. The browser generates the animated GIF locally.

Gestures require localhost or HTTPS. After camera opt-in the page loads MediaPipe and the model from `public/vendor/mediapipe-0.10.14/`. Video processing runs in the browser. To restore the runtime, install `@mediapipe/tasks-vision@0.10.14` in a temporary directory and copy its `vision_bundle.mjs` and `wasm/` directory together. Model sources are listed in [third-party notices](public/THIRD_PARTY_NOTICES.md).

The first migration creates calendars, owner recovery sessions, private notes, and reports. Wrangler uses a local D1 database for development.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the current release state and verification commands.

## Cloudflare setup

1. Create a D1 database named `holiday-friends-advent` with `npx wrangler d1 create holiday-friends-advent`.
2. Copy its database ID into `wrangler.toml` in place of the all-zero placeholder.
3. Apply the migration to D1 with `npm run db:remote`.
4. Deploy the Pages output with `npm run deploy`, then attach the Pages project to the intended domain.

The app uses the same-origin `/api/*` Pages Function routes; no API key is shipped to browsers. A recovery password is optional. Without one, owner access stays on the browser that created the calendar.

## Sharing and privacy behavior

- A share URL identifies a calendar, not its owner.
- Notes and attached promises are returned only to the calendar owner after their door unlocks, or to the author browser that submitted that note.
- Public calendar reads expose door occupancy, sticker, and non-anonymous signature so friends can see which doors are filled.
- Browser identity provides the no-sign-up author experience; clearing browser storage creates a new author identity.
- Calendar dates unlock using the owner's saved IANA time zone. Past doors open immediately, and the calendar becomes read-only after December 24.

## Artwork and interaction sources

See [开源素材调研.md](./开源素材调研.md) and [third-party notices](./public/THIRD_PARTY_NOTICES.md). SVG and confetti assets are bundled locally with their original licenses.

The richer Christmas artwork and shared-promise/wish gameplay are documented in [ART_DIRECTION.md](./docs/ART_DIRECTION.md). Run `npm run test:magic` and `npm run test:magic:browser` using the same test environment setup above.

`npm run test:layout` verifies the calendar-first gift board and action sidebar (requires Playwright, configured like the browser suite). Colorful gift prompts and local asset paths are recorded in docs/gift-art-prompts.json. The boutique checkout is live through Waffo Pancake for the eight one-time products; the free calendar and free features stay unchanged.

See [CURRENT_VERIFICATION.md](./docs/CURRENT_VERIFICATION.md) for the latest actual runtime and test evidence, including the distinction between local D1 acceptance and production readiness.

The four-step screenshot guide is documented in [HOW_IT_WORKS.md](./docs/HOW_IT_WORKS.md). Use `npm run test:guide` to check it and `npm run capture:guide` to refresh local example screenshots.

The approved red-and-gold gift icon family, paths, generation and verification are documented in [BRAND_ICONS.md](./docs/BRAND_ICONS.md). Use `npm run test:icons` to verify its local delivery.

The six-card benefits section is documented in [WHY_PLAY.md](./docs/WHY_PLAY.md). Use `npm run test:benefits` to check its actions and responsive layout; `npm run capture:keepsake` regenerates its local exported poster example.

Contextual Help and the SVG icon refresh are documented in [HELP_AND_ICONS.md](./docs/HELP_AND_ICONS.md). Use `npm run test:help` to verify the modal, recovery handoff and home/owner/friend actions.

The dedicated `/pricing` page and honest free/preview availability are documented in [PRICING.md](./docs/PRICING.md). Use `npm run test:pricing` for direct access, mobile navigation, real style previews and maker-calendar return checks.

The live Waffo Pancake integration — production environment variables, callback wiring, refund behavior and the payment/refund round-trip runbook — is documented in [WAFFO_INTEGRATION.md](./docs/WAFFO_INTEGRATION.md). Product pricing and gameplay priorities are in [MONETIZATION_AND_GAMEPLAY.md](./docs/MONETIZATION_AND_GAMEPLAY.md). Sales are live: all eight one-time products can be purchased from the pricing page and calendar, refunds reverse the paid entitlements, and free features are unaffected.
