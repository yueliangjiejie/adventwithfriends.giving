# Third-screen benefits and trust section

Reference reviewed: https://adventwithfriends.com/ . The reference uses a six-card value section after its four-step guide. This project follows that information order with original copy, its own visual styling, and only capabilities that exist in this app.

## The six reasons

| Card | Existing capability | Working entry |
| --- | --- | --- |
| Free little gifts | Browser-based free creation and notes, no account signup | Focus the real create form |
| Shared link | One public calendar URL, empty-gift choice, three notes per browser identity | Existing example invitation and return to real creation |
| Waiting for a surprise | Date-gated private notes/promises; author rereads | Accurate role explanation and privacy/help page |
| Daily ritual | Gift unwrapping, stored wishes, village lights/tree progress | Existing clearly marked example-gift preview |
| Shared promise | Independent maker/author confirmations, stamps, once-per-calendar gold crafting | Explanation of the actual three-stage loop |
| Keepsake | December 25 maker review and local PNG export without private content | Actual exported example poster |

No reminder notifications, calendar-code entry, automatic reciprocal calendar creation, testimonials, user counts, revenue, or conversion metrics are claimed. The optional boutique remains a separately marked preview.

## Poster provenance

The keepsake example at public/guide/keepsake.webp was exported through the actual app from a temporary local calendar named Avery. A previous-year fixture allows showing the post-December-24 feature during the current season. The original PNG is docs/previews/benefit-keepsake.png. The script scripts/capture-benefit-poster.cjs removes the calendar after export. The displayed picture includes no private note content.

## Visuals and interactions

Desktop uses three columns by two rows; mobile uses a readable single column, with 44px action targets. Gold-edged warm cards continue the site palette, and matching MIT Tabler v3.31.0 symbols provide consistent interface icons. The original license and expanded file list are retained in public/THIRD_PARTY_NOTICES.md; hashes are in docs/vendor-checksums.json.

The section is available at /#why-play. It follows the screenshot guide, preserves first-screen priorities, and finishes with a direct creation action and a short browser/recovery note.

## Checks

- test:benefits checks six cards, correct icon loading, three-column desktop layout, every action, privacy and promise wording, actual poster decoding, creation focus, zero preview API writes, and 390px/320px layouts.
- test:guide and test:layout check earlier sections still work.
- npm run build compiles the release.

These are local checks, not production or conversion evidence. UI screenshots: docs/previews/why-play-desktop.png and why-play-mobile.png.
