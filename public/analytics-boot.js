// Analytics bootstrap for the production tags injected by functions/_middleware.js.
//
// The production CSP (public/_headers) sets script-src without 'unsafe-inline', so the
// GA4/GTM/Clarity bootstrap cannot run as an inline <script>: the browser would block it
// and measurement would never initialize. This file is served same-origin, which
// script-src 'self' already allows, and the middleware passes the measurement ids from
// lib/site-config.json as data attributes on the <script> tag — no id is written here,
// so a later id change still needs only a config update. Preview deployments inject no
// analytics tag at all, so this file is never loaded there.
(function () {
  var boot = document.currentScript || document.querySelector('script[src="/analytics-boot.js"]');
  if (!boot) return;
  var ids = boot.dataset || {};
  // Shared dataLayer (GA4 and GTM use the same queue, as the previous inline
  // snippets did), created before either async loader is parsed.
  window.dataLayer = window.dataLayer || [];
  if (ids.ga4) {
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ids.ga4);
  }
  if (ids.clarity) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  }
  if (ids.gtm) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  }
})();
