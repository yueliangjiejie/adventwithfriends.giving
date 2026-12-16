# Paid digital content — 2026-12-06

## 2026-12-16 release

Apply migrations 0018 through 0021 before publishing. They add voluntary return gifts, reply read state, upgrades on sealed notes, earned snowflakes and a unique order per calendar book. Keep production on the existing DB and VOICE bindings. Preview stays disconnected.

Song creation opens [VoiceToSong Music Gift](https://voicetosong.org/music-gift/) without query parameters or referrer. The writer can copy their own words and attach a finished recipient link. VoiceToSong handles its own prices and delivery. Never configure a singing service or song SKU here.

The eight existing products stay available. The $4.99 calendar book is preview-only from December 25 in the calendar's time zone for owners of friends calendars with notes. Leave production BOOK_DELIVERY_VERIFIED unset until a verified Waffo test checkout, signed callback, owner-only print, order recovery and refund have passed. The local paid fixture does not exercise Waffo. A matching product ID is also required before sales can open.

## Implemented scope

| SKU | One-time USD | Delivery |
| --- | --- | --- |
| snowflakes_20 / 45 / 100 | 4.99 / 9.99 / 19.99 | 20 / 45 / 100 wallet snowflakes |
| wrap_gold | 2.99 or 5 snowflakes | One gold-foil wrapped note with ribbon/sparkle reveal |
| wrap_frosted | 4.99 or 8 snowflakes | One frosted wrapped note with a snow reveal |
| wrap_aurora | 9.99 or 12 snowflakes | One iridescent wrapped note with moving aurora |
| wrap_deluxe | 19.99 | One chosen scene for one note: snow globe, gingerbread house, royal gift, flying reindeer, hot cocoa or candle wreath |
| calendar_gold | 7.99 | Emerald-and-gold wrapping on one friends calendar’s 24 gifts; individual premium notes keep their chosen wrapping |

Direct note-style purchases deliver one unused wrap credit to a wallet. It is used only when the writer successfully submits a note. The private text draft stays on the device across checkout. If the selected door fills while away, the same credit can be used for another empty door. A recording must be added after checkout; it is not saved in local storage. The maker cannot buy a whole-calendar skin for story mode.

## Suspense and saved progress

The public pricing page shows product names, scope and exact prices without outcome images or animation previews. A Deluxe door uses a sealed parcel on the calendar, not the final scene. Visitors do not receive the selected Deluxe scene ID before permission/date checks. Full reveals appear only in the note reading flow; a reader can replay an already opened reveal. The author can reread their own gift.

Text drafts save automatically on the current device, can be explicitly cleared and are discarded when reopened after 24 hours. Wallet recovery preserves an existing writing identity. These are truthful ways to keep invested effort; there is no fabricated countdown, paid streak rescue, threatened deletion or claim that payment protects free messages. Original village lights, ornaments and shared-memory progress remain free.

## Transaction and recovery rules

- Signed callbacks validate store, environment, USD amount, provider order and SKU/calendar metadata. Orders grant once even on concurrent/replayed callbacks. Client prices are ignored.
- Payment validation uses `chargedAmount` and `listPrice.total`; refunds use `refundedAmount` and `originalPayment.total`, checking `originalChargedAmount` when present. Deprecated root amount/tax fields never authorize delivery. Missing or mismatched required amounts return 409 without recording the event or changing entitlements, so the delivery can be retried after investigation. Subscription events are ignored because all products are one-time purchases.
- Snowflakes and wrap credits are tied to a hash of the browser’s writer token, separated by payment environment. Saving/restoring the private wallet key restores the same writing identity. Anyone with this key can spend that wallet and reread its author notes.
- Snowflake allocations use oldest available funding grants first. A database trigger checks remaining units again inside the note insert transaction. Insufficient/concurrent spending rolls the note and allocations back together.
- Deleting notes/calendars never restores consumed units. Refunds deactivate the relevant funding grant and decorations funded by it. Free text, voice, promises, playlists and replies remain. Partial refunds hold the affected extras for review.
- Wallet credits are not cash, cannot be cashed out or transferred, and have no expiry. There is no subscription or automatic top-up.

## Waffo environment finding — not a successful sandbox payment

Eight one-time products were created during this task. The initial assumption that `new WaffoPancake({environment:'test'})` selects API-key mode was incorrect. The pinned SDK’s API-key requests derive their mode from the actual credential; its `environment` option applies to customer sessions. The subsequent product read returned `hasProdVersion:true` for all eight, so the confirmed production-version IDs are recorded under `prod` in `config/waffo-products.json`; `test` is empty.

One unpaid $4.99 checkout page was inspected. Its name and amount matched, but it had no test marker; session expiration returned `SESSION_NOT_FOUND`. No card details or payment were submitted. This is not accepted as test-mode payment or webhook verification. Merchant metadata lists both test and production keys; the selected private key cannot be uniquely matched through the metadata currently exposed. The operator must confirm the configured key’s environment.

`shopReady` now requires `WAFFO_CREDENTIAL_ENVIRONMENT === WAFFO_ENVIRONMENT`, matching product IDs, required credentials, public origin and sales enabled. `WAFFO_SALES_ENABLED=false` remains. No production collection was enabled. The obsolete single-product fallback was removed to avoid routing a production ID into a test checkout.

Before actual collection: confirm the key environment, configure isolated test credentials and IDs for a genuine test payment/webhook run, then configure production credentials and webhook delivery. Product creation, local fixtures and a checkout page alone do not establish real collection or settlement.

## 2026-12-09 live status

Read-only Waffo checks now return `prodEnabled: true`, the correct support email and website, and eight active products with production versions. The locally configured private key matched exactly one Waffo API key, whose environment is `prod`. A production Raw HTTP webhook was added and read back with URL `https://adventwithfriends.giving/api/shop/webhook`, subscribed to `order.completed` and `refund.succeeded`. The published endpoint rejects a forged notification with HTTP 401.

The live `/api/shop/status` still returns `salesOpen: false`, `environment: test` and no available SKUs. Cloudflare Pages lists `WAFFO_MERCHANT_ID` and `WAFFO_PRIVATE_KEY` as encrypted production secrets, but their values cannot be verified through that listing. Real checkout, signed Waffo delivery, refund delivery and settlement remain unverified; do not describe them as complete.

## Verification

- Manual acceptance: run `npm run qa:paid`, then open `http://localhost:8791/paid-test.html`. This creates a fresh temporary copy of the app with isolated local D1/R2, six role-based test entries, 165 fixture snowflakes, wrapping credits, nine revealed sample styles and a whole-calendar skin. It includes no Waffo credential or enabled checkout. Identity bootstrap files exist only in the temporary copy, never in `public/` or a production deploy. Ctrl+C stops the local server; rerunning creates fresh data. These are delivery/effect fixtures, not successful payments or real refunds.
- `test:entry-signature`: the playground entry and gift board remain in the first viewport at the tested 320–1440px widths; anonymous signatures stay editable, restore from drafts and are omitted from the send payload. Signed notes retain their names. The 2026-12-06 UI update was also copied into the running local acceptance instance without resetting its calendars, messages or balances.
- `test:paid`: all eight prices/SKUs, actual local D1 transactions, locally signed webhook fixtures, wallet privacy, cash credits, FIFO spending, overspend concurrency, rejection rollback, refunds and non-restoration after deletion. Provider checkout responses are simulated.
- `test:paid:browser`: no product images in pricing, 320/390/697px, actual note submission and deductions from local funding fixtures, hidden future doors, all six Deluxe reveals/replay, wallet recovery in another browser and revocation preserving notes. Local clock transitions apply only to temporary test calendars.
- Existing API, browser, share, pricing and calendar appearance tests continue to run. Build and release guard cover packaging and accidental owner bootstrap pages.
- The `/wallet` route is private/noindex. No public seed page or payment simulation endpoint is deployed. Screenshots and checkout probes are under ignored `test-results/`.

## References

- [Reference pricing](https://adventwithfriends.com/pricing): inspected 2026-12-06; no product images in its main content. This observation is not evidence of conversion performance or a measured psychological explanation.
- [Waffo test mode](https://docs.waffo.ai/features/test-mode), [SDK guide](https://docs.waffo.ai/zh/integrate/skill), [credit billing terms template](https://docs.waffo.ai/mor/account-reviews/tos). The installed SDK types and implementation determine the current integration contract.
- New artwork sources and prompts: `docs/PAID-ART.md`.
