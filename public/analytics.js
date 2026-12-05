// Production-only analytics loader, included from the head of every page.
//
// The tags below are the current snapshot of lib/site-config.json (key analyticsTags);
// Shipsite keeps that file current from the owner's settings, so refresh both together
// when a measurement id changes. The loader runs only on the production hostname -
// never on preview deployments or localhost - and injects a vendor only when its tag
// key exists. Every URL in this file is one of the vendor endpoints from the change
// contract or is read from analyticsTags (Plausible's src).
(() => {
  const analyticsTags = {
    ga4: 'G-TYTPMMS0HN',
    clarity: 'zo7tyqetgq',
    cloudflare: 'dd8b7d1fee004395a2c47698238023a4',
    plausible: {
      src: 'https://plausible.shipsolo.io/js/script.js',
      domain: 'adventwithfriends.giving'
    }
  };

  const PRODUCTION_HOSTNAME = 'adventwithfriends.giving';

  const appendScript = (src, attributes) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    (attributes || []).forEach(([name, value]) => script.setAttribute(name, value));
    document.head.append(script);
    return script;
  };

  if (location.hostname !== PRODUCTION_HOSTNAME) return;

  // GA4: dataLayer and gtag bootstrap in ordinary code, then gtag.js.
  if (analyticsTags.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', analyticsTags.ga4);
    appendScript(`https://www.googletagmanager.com/gtag/js?id=${analyticsTags.ga4}`);
  }

  // Microsoft Clarity: queue function first, then its tag.
  if (analyticsTags.clarity) {
    window.clarity = window.clarity || function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    appendScript(`https://www.clarity.ms/tag/${analyticsTags.clarity}`);
  }

  // Google Tag Manager: dataLayer gtm.start event, then gtm.js.
  if (analyticsTags.gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    appendScript(`https://www.googletagmanager.com/gtm.js?id=${analyticsTags.gtm}`);
  }

  // Cloudflare Web Analytics: beacon with the token from the config.
  if (analyticsTags.cloudflare) {
    appendScript('https://static.cloudflareinsights.com/beacon.min.js', [
      ['data-cf-beacon', JSON.stringify({ token: analyticsTags.cloudflare })]
    ]);
  }

  // Plausible: src and domain both come from the config.
  if (analyticsTags.plausible && analyticsTags.plausible.src) {
    const plausible = document.createElement('script');
    plausible.src = analyticsTags.plausible.src;
    plausible.defer = true;
    plausible.async = false;
    plausible.setAttribute('data-domain', analyticsTags.plausible.domain);
    document.head.append(plausible);
  }
})();
