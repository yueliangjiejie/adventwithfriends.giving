# Home first screen: direct create entry + paid value point

Task: task_acbace4e5b4f40699847. Writable scope used: public/index.html, public/styles.css.

## What changed

- index.html hero (`.seo-fallback`, the server-rendered first paint): added a primary
  `Create my free calendar` button linking to `/#make-calendar`, a short trust line
  ("Free · No app · No sign-up", the same claims as the create form reassurance row),
  and a Velvet & Gold paid note directly under the entry so both sit above the fold.
- styles.css, one scoped block:
  - `.seo-fallback .hero-cta-row / .hero-cta / .hero-trust-line / .hero-paid-note`
    styles for the new hero markup, reusing the existing forest/gold palette.
  - `.home-page .board-foot::after` renders the same paid value line under the preview
    board on the JS-rendered home, keeping the paid point near the fold after app.js
    paints (desktop) and within the first screen on mobile (the board already fits the
    first viewport per tests/calendar-first.cjs). Scoped to `.home-page`, so calendar
    and pricing views are untouched.
  - Under 760px, `.home-page .mobile-create-link` becomes a sticky-bottom pill so the
    create entry stays reachable without scrolling. Sticky stays in flow: once the
    create form is scrolled to, it settles above the sidebar and cannot intercept
    `.create-cta` taps (tests/preview-create.cjs clicks `.create-cta` at 390x844).

## Copy provenance (matches public/pricing.html / public/pricing.js)

- "Velvet & Gold", "$7.99", "one-time", "one calendar", "all 24 gifts",
  "checkout is not open yet", and "notes, themes and shared play stay free" mirror the
  boutique plan card and its disclosure. No sales-open claim is made; sales stay closed.

## Not changed

- app.js, gift-board.js and calendar interactions untouched; no persistent markup was
  added outside `#app`, so desktop board-fit assertions (1366x768 / 1280x800 / 1280x900)
  and the `.create-cta` above-fold assertion are layout-neutral.
