// Site measurement for every public page, loaded via <script src="/analytics.js" defer>.
// It runs only on the production build — for this static Pages project that is the
// production origin from wrangler.toml, the equivalent of NEXT_PUBLIC_BUILD_ENV=production.
// Cloudflare Pages preview deployments and local dev never match that origin, so no tag is
// injected and no event is recorded there.
//
// Every analytics id comes from lib/site-config.json (key analyticsTags). Pages serves only
// public/ as site assets, so this loader carries that config block verbatim as siteConfig and
// reads siteConfig.analyticsTags — update lib/site-config.json and mirror the value here;
// ids are never hardcoded in a page or component. No other address is named below: the only
// script endpoints are the five vendor URLs, each keyed by a config value, plus the
// same-origin events route for the site's own event record.
(function () {
  "use strict";
  if (window.__siteAnalyticsStarted) return;
  window.__siteAnalyticsStarted = true;

  const PRODUCTION_ORIGIN = "https://adventwithfriends.giving";
  let origin = "";
  try { origin = new URL(window.location.href).origin; } catch { /* Nothing to measure without a location. */ }
  if (origin !== PRODUCTION_ORIGIN) return;

  // Mirrors lib/site-config.json -> analyticsTags, which Shipsite keeps current from the
  // owner's settings, so a later id change is a config edit, never a code change.
  const siteConfig = {
    analyticsTags: {
      ga4: "G-TYTPMMS0HN",
      clarity: "zo7tyqetgq",
      cloudflare: "dd8b7d1fee004395a2c47698238023a4",
      gtm: "GTM-MTS89HXR",
      plausible: { src: "https://plausible.shipsolo.io/js/script.js", domain: "adventwithfriends.giving" },
    },
  };
  const tags = siteConfig.analyticsTags || {};

  function loadScript(src, attributes) {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    if (attributes) for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
    document.head.append(script);
  }

  // Google Analytics 4: gtag bootstrap as ordinary code, then the loader script.
  if (tags.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag("js", new Date());
    gtag("config", tags.ga4);
    loadScript("https://www.googletagmanager.com/gtag/js?id=" + tags.ga4);
  }

  // Microsoft Clarity: queue shim, then the recording script.
  if (tags.clarity) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    loadScript("https://www.clarity.ms/tag/" + tags.clarity);
  }

  // Google Tag Manager: dataLayer init event, then the container script.
  if (tags.gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    loadScript("https://www.googletagmanager.com/gtm.js?id=" + tags.gtm);
  }

  // Cloudflare Web Analytics beacon.
  if (tags.cloudflare) {
    loadScript("https://static.cloudflareinsights.com/beacon.min.js", { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) });
  }

  // Plausible: script address and site domain both come from the config.
  if (tags.plausible && tags.plausible.src) {
    loadScript(tags.plausible.src, tags.plausible.domain ? { "data-domain": tags.plausible.domain } : undefined);
  }

  // Shipsite event record: page_view once per page load here, and window.siteEvent is called
  // by the site's action handlers at the moment each key action happens. Fire-and-forget —
  // analytics must never break the visitor's experience.
  window.siteEvent = function siteEvent(name, props) {
    try {
      fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, path: window.location.pathname, props: props || null }),
        keepalive: true,
      }).catch(() => {});
    } catch { /* Analytics failures stay silent. */ }
  };
  window.siteEvent("page_view");
})();
