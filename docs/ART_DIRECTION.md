# Christmas Treasury art and shared-play upgrade

## Artwork delivery

Generated with the built-in imagegen tool, then copied into this workspace. WebP delivery files were converted with cwebp; original PNGs are preserved in `docs/art-originals/`. No image-generation API credentials were needed. This artwork is generated for this project, not sourced from the previously researched open-source packs.

| Asset | Delivered path | Use |
| --- | --- | --- |
| Emerald Christmas backdrop | public/art/emerald-christmas-background.webp | Website and locally exported keepsake poster |
| Transparent gilded frame | public/art/gilded-frame.webp | Homepage calendar showcase |
| Embossed gift paper | public/art/foil-wrapping.webp | Calendar gifts, preview gifts, unwrapping panels and Christmas-wish card |
| Lumi the snowman | public/art/snowman-guide.svg | Project-authored vector guide in the village |

The three WebP files total approximately 716 KiB. The transparent frame retains alpha. Background, frame and wrapping are embedded using local paths, with no third-party image CDN needed at runtime. Tabler and canvas-confetti retain their existing third-party notices.

## Exact generation prompts

### Background

Use case: stylized-concept. Production website background artwork, portrait 1024x1536. Opulent American Christmas, deep emerald velvet and dark green evergreen branches, softly glowing warm gold bokeh, gilded carved baroque details at edges, gingerbread people ornaments and red-white candy canes tucked into pine garlands at the top and corners, tiny gold stars, rich tactile materials, magical warm light, meticulously painted premium storybook realism. Keep the central 65 percent very dark calm emerald with subtle texture for readable website content. No text, no letters, no UI, no watermark. Full bleed artwork.

### Frame

Use case: stylized-concept. Single premium ornate Christmas rectangular gold frame for a website card, portrait proportion 2:3. Embossed antique gold foil rococo scrollwork, pine needles and small red jewel accents at four corners, delicate inner gold rule, beautifully carved metallic highlights. Border takes only outer 10 percent; huge empty genuinely transparent central opening, transparent outside too, no background or paper. Flat straight-on, symmetric, no shadow beyond outer edge. No text, no UI, no watermark. Real gold texture, elegant craftsmanship.

Transparent background was explicitly enabled in the tool request.

### Wrapping

Use case: stylized-concept. Flat straight-on Christmas gift wrapping paper texture, square. Deep emerald green paper, small richly embossed gold foil repeating motifs: stars, gingerbread people, candy canes, fir sprigs and filigree scrolls. Fine tactile paper grain, opulent but tasteful and delicate, warm metallic highlights, evenly lit. Cover full canvas edge to edge; NO gift box, NO ribbon, NO text, NO typography, NO watermark. Ready to use as paper texture on a website gift box.

## Shared-play rules

- A promise remains secret with its note until the door date; the author may reread their own message as before.
- Once the maker has opened the unlocked door, each side may confirm that they have done the activity together. Each identity can confirm only its own role. The confirmation is a self-report, not evidence of a real-world activity or a guarantee that browser identities represent different people.
- Both confirmations produce one commemorative stamp for each participant. Duplicate requests cannot add stamps. Anonymous signatures stay anonymous throughout.
- Three completed shared promises on the calendar unlock the manual craft action for a Togetherness Gold Badge. Each maker/author identity may craft it only once per calendar. Stamps are retained as memories rather than spent.
- The starburst celebration respects reduced motion. The in-note refresh action lets one participant see a friend's confirmation without closing and reopening the note.
- Each opened door offers one stored Christmas wish. Repeat draws return the same wish. These are encouraging messages, not predictions or paid rewards.
- Lumi suggests the next readable note or explains the shared promise loop. The guide does not create notes or expose private content.

## Storage and interfaces

Migration `0004_shared_promises.sql` adds confirmation flags, a unique crafted-badge record, and per-door stored wishes. New calendar endpoints are `promise-confirm`, `craft-badge`, and `fortune`. Calendar reads expose private collection progress to the matching participant, and saved wishes only to the maker.

## Validation

The real local D1 tests cover role impersonation, outsider denial, future/unopened door restrictions, repeat confirmation and craft requests, anonymous privacy, and stable wishes. Independent-browser tests complete three promises, craft badges for both sides, refresh to confirm persistence, and inspect the snowman, wish, and mobile layout. Original API and browser acceptance suites also passed after the new gameplay and UI were added. Preview screenshots contain temporary local test data, including a previous-year fixture to exercise all doors.

Production remains subject to the separate D1 capacity blocker recorded in `DEPLOYMENT.md`; local verification is not evidence of a production deployment.

## Calendar-first colorful gift revision

The opening view now presents a six-column, four-row gift calendar and a focused right-hand action column. The mobile view shows all 24 gifts before the creation form; the 320px layout switches to four columns to preserve 44px tap targets. Village growth, wishes, shared promises and badges remain functional below the calendar.

Five additional transparent gift sprites were generated with built-in imagegen: red dots, blue snowflakes, green stripes, gold stars and purple stripes. Each has a sculpted satin bow. Original PNGs are in docs/art-originals/gifts; local 384px WebP delivery files are in public/art/gifts and total approximately 141 KiB. Exact prompts and delivered paths are in docs/gift-art-prompts.json.

The right column prioritizes creating a free calendar or sharing/filling an existing one. A distinct Gift Boutique card previews the Velvet & Gold wrapping collection. The preview is temporary, can be restored to classic colors, changes no saved calendar data, and explicitly says purchases are not open. No checkout or revenue claim is implied.

The layout test verifies all 24 gifts fit in the first viewport at 1366×768, 1280×800 and 1280×900, as well as 390px and 320px mobile widths; it also checks loaded art, touch targets, sidebar position, sample interaction, theme switching, style preview/restore, and real creation/guest submission entry. Original full-browser and shared-promise suites passed after the layout change.

## Refined village and Lumi replacement

The earlier flat village, geometric fir tree, and vector snowman have been removed from the live presentation. Built-in imagegen produced a detailed miniature snowy chalet village with an unadorned natural fir tree and a matching tactile snowman in velvet and knitwear. The delivery files are public/art/village-diorama.webp (about 254 KiB) and public/art/lumi-refined.webp (about 40 KiB); PNG sources are in docs/art-originals and exact prompts in docs/village-art-prompts.json.

Progress is layered over the artwork: 24 foreground string bulbs correspond to filled gift numbers, and 24 metallic tree ornaments correspond to opened door numbers. The label now says village lights, rather than claiming the baked-in building windows are interactive. Completion adds warm illumination, a tree-top star and snow. Poster export embeds the bitmap as a data URL inside the SVG so the detailed village appears in the saved PNG too. The retired snowman SVG is archived outside public/.
