// Shared production analytics loader for every served page.
// Tag values mirror lib/site-config.json (key analyticsTags) so the owner's ids stay in
// one place: update the config first, then this mirror. No id is read from environment
// variables and none is invented outside the config's values.
// The loader runs only on the production origin (never on previews or localhost) and
// injects each vendor only when its analyticsTags key exists.
(function () {
  var PRODUCTION_HOSTNAME = 'adventwithfriends.giving';

  // Mirrors lib/site-config.json -> analyticsTags.
  var analyticsTags = {
    ga4: 'G-TYTPMMS0HN',
    clarity: 'zo7tyqetgq',
    cloudflare: 'dd8b7d1fee004395a2c47698238023a4',
    gtm: 'GTM-MTS89HXR',
    plausible: {
      src: 'https://plausible.shipsolo.io/js/script.js',
      domain: 'adventwithfriends.giving'
    }
  };

  if (location.hostname !== PRODUCTION_HOSTNAME) return;

  function loadScript(src, attributes) {
    var script = document.createElement('script');
    script.src = src;
    script.async = true;
    if (attributes) {
      Object.keys(attributes).forEach(function (name) {
        script.setAttribute(name, attributes[name]);
      });
    }
    document.head.appendChild(script);
  }

  // GA4 (gtag.js): ordinary-code bootstrap first, then the gtag.js script.
  if (analyticsTags.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', analyticsTags.ga4);
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(analyticsTags.ga4));
  }

  // Microsoft Clarity: queue function first, then the Clarity tag script.
  if (analyticsTags.clarity) {
    window.clarity =
      window.clarity ||
      function () {
        (window.clarity.q = window.clarity.q || []).push(arguments);
      };
    loadScript('https://www.clarity.ms/tag/' + encodeURIComponent(analyticsTags.clarity));
  }

  // Google Tag Manager: gtm.start event first, then the loader script.
  if (analyticsTags.gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    loadScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(analyticsTags.gtm));
  }

  // Cloudflare Web Analytics: beacon script carrying its token attribute.
  if (analyticsTags.cloudflare) {
    loadScript('https://static.cloudflareinsights.com/beacon.min.js', {
      'data-cf-beacon': JSON.stringify({ token: analyticsTags.cloudflare })
    });
  }

  // Plausible: script URL and data-domain both come from the config.
  if (analyticsTags.plausible && analyticsTags.plausible.src) {
    var plausibleScript = document.createElement('script');
    plausibleScript.src = analyticsTags.plausible.src;
    plausibleScript.defer = true;
    if (analyticsTags.plausible.domain) {
      plausibleScript.setAttribute('data-domain', analyticsTags.plausible.domain);
    }
    document.head.appendChild(plausibleScript);
  }
})();
