// Site measurement loader for GA4, Microsoft Clarity, Google Tag Manager,
// Cloudflare Web Analytics and Plausible. It runs only on the production
// origin, so preview deployments and localhost never load analytics.
// Tag values mirror analyticsTags in lib/site-config.json; Shipsite keeps
// that file current from the owner's settings, so refreshing the snapshot
// below is the only code change an id swap needs. Vendor bootstrap code is
// written as ordinary JavaScript here, never as script-text strings, and
// every URL in this file is one of the five vendor endpoints checked by
// tests/analytics.cjs.
'use strict';

const PRODUCTION_HOSTNAME = 'adventwithfriends.giving';

// Inline snapshot of lib/site-config.json -> analyticsTags. Keep it identical
// to the owner's current settings; tests/analytics.cjs verifies the mirror.
const FALLBACK_ANALYTICS_TAGS = {
  ga4: 'G-TYTPMMS0HN',
  clarity: 'zo7tyqetgq',
  gtm: 'GTM-MTS89HXR',
  cloudflare: 'dd8b7d1fee004395a2c47698238023a4',
  plausible: { src: 'https://plausible.shipsolo.io/js/script.js', domain: 'adventwithfriends.giving' }
};

// The published site is static, so the browser reads the mirrored snapshot;
// resolving asynchronously keeps this load path ready for a published config
// endpoint later without changing the wiring below.
const resolveAnalyticsTags = async () => FALLBACK_ANALYTICS_TAGS;

const appendVendorScript = (src, attributes) => {
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  if (attributes) {
    for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  }
  document.head.appendChild(script);
  return script;
};

const loadVendorTags = analyticsTags => {
  if (analyticsTags.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', analyticsTags.ga4);
    appendVendorScript(`https://www.googletagmanager.com/gtag/js?id=${analyticsTags.ga4}`);
  }
  if (analyticsTags.clarity) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    appendVendorScript(`https://www.clarity.ms/tag/${analyticsTags.clarity}`);
  }
  if (analyticsTags.gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    appendVendorScript(`https://www.googletagmanager.com/gtm.js?id=${analyticsTags.gtm}`);
  }
  if (analyticsTags.cloudflare) {
    appendVendorScript('https://static.cloudflareinsights.com/beacon.min.js', {
      'data-cf-beacon': JSON.stringify({ token: analyticsTags.cloudflare })
    });
  }
  if (analyticsTags.plausible && analyticsTags.plausible.src) {
    appendVendorScript(analyticsTags.plausible.src, { 'data-domain': analyticsTags.plausible.domain });
  }
};

// Production gate: only the live origin loads the owner's analytics tags.
if (window.location.hostname === PRODUCTION_HOSTNAME) {
  resolveAnalyticsTags().then(loadVendorTags);
}
