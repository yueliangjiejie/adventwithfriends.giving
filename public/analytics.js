// Production-only analytics loader.
//
// Loads the site's measurement tags — GA4, Microsoft Clarity, Google Tag
// Manager, Cloudflare Web Analytics and Plausible — from the analyticsTags
// block configured in lib/site-config.json, on the production origin only.
// Preview deployments (*.pages.dev) and localhost never load analytics.
//
// Tag IDs always come from the config: the loader first tries the served copy
// of lib/site-config.json and otherwise uses the inline snapshot of the same
// analyticsTags object below. IDs are never read from environment variables
// and never written into the vendor bootstrap code.
(function () {
  // Production origin from wrangler.toml [vars] PUBLIC_ORIGIN.
  const PRODUCTION_HOSTNAME = 'adventwithfriends.giving';

  // Served copy of lib/site-config.json, when one is published.
  const SERVED_CONFIG_PATH = '/lib/site-config.json';

  // Inline fallback: snapshot of analyticsTags from lib/site-config.json.
  // Used only when the served copy cannot be fetched.
  const FALLBACK_ANALYTICS_TAGS = {
    ga4: 'G-TYTPMMS0HN',
    clarity: 'zo7tyqetgq',
    cloudflare: 'dd8b7d1fee004395a2c47698238023a4',
    gtm: 'GTM-MTS89HXR',
    plausible: {
      src: 'https://plausible.shipsolo.io/js/script.js',
      domain: 'adventwithfriends.giving'
    }
  };

  const appendScript = (src, attributes) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    if (attributes) {
      for (const [name, value] of Object.entries(attributes)) {
        script.setAttribute(name, value);
      }
    }
    document.head.appendChild(script);
  };

  const loadVendorTags = analyticsTags => {
    if (!analyticsTags) return;

    // Google Analytics 4 (gtag.js)
    if (analyticsTags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', analyticsTags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsTags.ga4)}`);
    }

    // Microsoft Clarity
    if (analyticsTags.clarity) {
      window.clarity = window.clarity || function () {
        (window.clarity.q = window.clarity.q || []).push(arguments);
      };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(analyticsTags.clarity)}`);
    }

    // Google Tag Manager
    if (analyticsTags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(analyticsTags.gtm)}`);
    }

    // Cloudflare Web Analytics
    if (analyticsTags.cloudflare) {
      appendScript('https://static.cloudflareinsights.com/beacon.min.js', {
        'data-cf-beacon': JSON.stringify({ token: analyticsTags.cloudflare })
      });
    }

    // Plausible — script host and domain come from the config, never written here.
    if (analyticsTags.plausible && analyticsTags.plausible.src) {
      appendScript(analyticsTags.plausible.src, {
        'data-domain': analyticsTags.plausible.domain
      });
    }
  };

  const resolveAnalyticsTags = () =>
    fetch(SERVED_CONFIG_PATH, { cache: 'no-store' })
      .then(response => (response.ok ? response.json() : null))
      .then(config => (config && config.analyticsTags ? config.analyticsTags : FALLBACK_ANALYTICS_TAGS))
      .catch(() => FALLBACK_ANALYTICS_TAGS);

  if (window.location && window.location.hostname === PRODUCTION_HOSTNAME) {
    resolveAnalyticsTags().then(loadVendorTags);
  }
})();
