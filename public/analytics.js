// Advent Friends — site measurement loader.
//
// Vendor configuration lives in lib/site-config.json under the key "analyticsTags".
// The build copies that object verbatim into public/analytics-config.js, which
// exposes it as window.ANALYTICS_CONFIG. This file only reads the config at
// runtime, so an id change needs no code change and nothing is read from the
// build environment.
//
// Everything below runs on the production origin only. Preview deployments,
// local development and any other host get none of it: no vendor tag loads
// and no event is reported there.
(function () {
  "use strict";

  if (location.hostname !== "adventwithfriends.giving") return;

  const analyticsTags = window.ANALYTICS_CONFIG || {};

  function loadScript(src, attributes) {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    for (const name of Object.keys(attributes || {})) script.setAttribute(name, attributes[name]);
    document.head.append(script);
  }

  // Google Analytics 4
  if (analyticsTags.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", analyticsTags.ga4);
    loadScript("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(analyticsTags.ga4));
  }

  // Microsoft Clarity
  if (analyticsTags.clarity) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    loadScript("https://www.clarity.ms/tag/" + encodeURIComponent(analyticsTags.clarity));
  }

  // Google Tag Manager
  if (analyticsTags.gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    loadScript("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(analyticsTags.gtm));
  }

  // Cloudflare Web Analytics
  if (analyticsTags.cloudflare) {
    loadScript("https://static.cloudflareinsights.com/beacon.min.js", {
      "data-cf-beacon": JSON.stringify({ token: analyticsTags.cloudflare }),
    });
  }

  // Plausible — its script address and its domain both come from the config.
  if (analyticsTags.plausible && analyticsTags.plausible.src) {
    loadScript(analyticsTags.plausible.src, { "data-domain": analyticsTags.plausible.domain });
  }

  // Site event record (shipsite_events). One helper reports every event at the
  // moment it happens: page_view when a page is actually viewed (including SPA
  // route changes), and the plan's key actions from their call sites through
  // window.siteEvent?.(name, props) — never batched on page load.
  function siteEvent(name, props) {
    if (!name) return;
    try {
      fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, path: location.pathname, props: props || {} }),
        keepalive: true,
      }).catch(() => {});
    } catch { /* Reporting must never break the page. */ }
  }

  window.siteEvent = siteEvent;

  let lastPath = null;
  function reportPageView() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    siteEvent("page_view");
  }

  reportPageView();
  window.addEventListener("popstate", reportPageView);
  const nativePushState = history.pushState.bind(history);
  history.pushState = function () {
    const result = nativePushState.apply(this, arguments);
    reportPageView();
    return result;
  };
})();
