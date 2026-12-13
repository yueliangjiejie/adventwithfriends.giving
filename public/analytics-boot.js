// Analytics bootstrap for the production measurement tags.
//
// The production CSP (public/_headers) sets script-src without 'unsafe-inline', so the
// GA4/GTM/Clarity bootstrap cannot run as an inline <script>: the browser would block it
// and measurement would never initialize. This file is served same-origin, which
// script-src 'self' already allows.
//
// The ids come from the site's own settings: window.analyticsTags, written by
// public/analytics-config.js from lib/site-config.json (key analyticsTags) — the one
// place the ids live. Pages still served the older middleware-injected boot tag keep
// working: its data attributes are read only when window.analyticsTags carries no ids.
// No id is written here, so a later id change needs only a lib/site-config.json update
// mirrored into public/analytics-config.js. The vendor scripts themselves are loaded by
// public/analytics.js; this file only initializes their queues. Preview deployments
// inject no analytics tag at all, so this file is never loaded there.
(function () {
  var boot = document.currentScript || document.querySelector('script[src="/analytics-boot.js"]');
  if (!boot) return;
  if (location.hostname !== 'adventwithfriends.giving') return;
  // The site's own settings first (public/analytics-config.js, mirrored from
  // lib/site-config.json key analyticsTags); the injected data attributes
  // remain a fallback for pages still served the older boot tag.
  var tags = window.analyticsTags || {};
  var attrs = boot.dataset || {};
  var ga4 = tags.ga4 || attrs.ga4;
  var clarity = tags.clarity || attrs.clarity;
  var gtm = tags.gtm || attrs.gtm;
  // Shared dataLayer (GA4 and GTM use the same queue, as the previous inline
  // snippets did), created before either async loader is parsed.
  window.dataLayer = window.dataLayer || [];
  if (ga4) {
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ga4);
  }
  if (clarity) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  }
  if (gtm) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  }
})();
