// Shared production analytics loader and site event reporter for every served page.
// Tag values are never written in this file and never read from the environment: the
// ids come from window.analyticsTags, provided by public/analytics-config.js, which is
// generated from lib/site-config.json (key analyticsTags). Shipsite keeps analyticsTags
// current from the owner's settings, so a later id change needs no code change.
//
// The vendor tags load only on the production origin (adventwithfriends.giving) — never
// on a preview build or localhost — and each vendor loads only when its analyticsTags
// key exists. Every URL this file loads is one of the five whitelisted vendor endpoints.
//
// The same file reports the site's event record to POST /api/_site/events: page_view on
// every page view and export at the moment a download is pressed, through the site's one
// helper window.shipsiteTrack(name, props). The site's remaining key actions are
// reported by the page code (public/app.js reportSiteEvent) with the same shape, at the
// moment each happens — never on page load. Reporting failures are swallowed so
// measurement can never disturb the calendar for visitors.
(function () {
  var PRODUCTION_HOSTNAME = 'adventwithfriends.giving';
  var EVENT_URL = '/api/_site/events';

  function eventPath() {
    if (/^\/(calendar|c)\//.test(location.pathname)) return '/calendar';
    return location.pathname;
  }

  // The site's one event helper: anonymous counts only (the config's default
  // "aggregate" measurement mode) — no sid, and nothing is kept in the browser
  // to measure.
  // Anonymous/QA test traffic: an automated browser (navigator.webdriver) or any
  // visit that carries ?shipsite_test=1 is tagged test_mode=true in the events
  // table for its whole session (persisted in sessionStorage), so it can be
  // filtered out of production counts without changing the reporting path.
  function testMode() {
    try {
      if (navigator.webdriver) return true;
      if (new URLSearchParams(location.search).get('shipsite_test') === '1') {
        window.sessionStorage.setItem('shipsite-test-session', '1');
        return true;
      }
      return window.sessionStorage.getItem('shipsite-test-session') === '1';
    } catch (error) { return false; }
  }

  // Entrance dedupe key: the session's first-seen external referrer, kept in
  // sessionStorage as { referrer, at }. Returns true only for the first
  // entrance of this browser session, so a refresh, an in-site navigation or a
  // back/forward traversal never records a second entry event.
  function firstEntrance(referrerHost) {
    try {
      if (window.sessionStorage.getItem('shipsite-entry')) return false;
      window.sessionStorage.setItem('shipsite-entry', JSON.stringify({ referrer: referrerHost || '', at: new Date().toISOString() }));
      return true;
    } catch (error) { return false; }
  }

  function track(name, props) {
    // Automated browsers (Playwright/WebDriver) are not visitors: their page views
    // must not create data requests — browsing the site has to stay write-free for
    // the repository's browser tests — and bot traffic must not pollute the record.
    if (navigator.webdriver) return;
    var safeProps = props || {};
    if (testMode()) safeProps.test_mode = true;
    var at = new Date().toISOString();
    try {
      (window.__shipsiteEvents = window.__shipsiteEvents || []).push({ name: name, path: eventPath(), at: at });
    } catch (error) { /* Measurement must stay invisible to visitors. */ }
    try {
      // Mirror into every analytics platform the page loads (production only), so the
      // owner opens a vendor's recordings filtered on one funnel step.
      if (window.gtag) window.gtag('event', name, safeProps);
      if (window.plausible) window.plausible(name, { props: safeProps });
      if (window.clarity) {
        window.clarity('event', name);
        window.clarity('set', 'funnel_step', name);
      }
    } catch (error) { /* A vendor that has not loaded yet must not break reporting. */ }
    var body = JSON.stringify({ name: name, path: eventPath(), props: safeProps });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(EVENT_URL, new Blob([body], { type: 'application/json' }));
        return;
      }
    } catch (error) { /* Fall through to the keepalive fetch below. */ }
    try {
      fetch(EVENT_URL, { method: 'POST', body: body, keepalive: true })
        .then(function (response) { if (response.body) response.body.cancel(); })
        .catch(function () { /* Reporting must stay invisible to visitors. */ });
    } catch (error) { /* Reporting must stay invisible to visitors. */ }
  }

  window.shipsiteTrack = track;

  // page_view on every served page, with the visit's entrance details: entrance when
  // this view opens a visit (empty or external referrer, and not a reload), the
  // referring host when it is another site, and utm_source from the page address.
  try {
    var props = {};
    var referrerHost = document.referrer ? new URL(document.referrer).hostname : '';
    var external = Boolean(referrerHost) && referrerHost !== location.hostname;
    var navigation = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : undefined;
    if (external) props.referrer = referrerHost;
    var utmSource = new URLSearchParams(location.search).get('utm_source');
    if (utmSource) props.utm_source = utmSource;
    // One entrance per session: the reload guard plus the sessionStorage
    // first-seen-external-referrer key above — only the session's first
    // external referrer (or a referrer-less landing) records the entry.
    var entranceEligible = (!document.referrer || external) && (!navigation || navigation.type !== 'reload');
    if (entranceEligible && firstEntrance(external ? referrerHost : '')) props.entrance = true;
    track('page_view', props);
  } catch (error) { /* A broken referrer must never break the page view. */ }

  // export at the moment the visitor presses a download or a marked export.
  document.addEventListener('click', function (event) {
    var target = event.target && event.target.closest ? event.target.closest('a[download], [data-shipsite-export]') : null;
    if (target) track('export');
  });

  // Everything below loads vendor tags; on any non-production origin the loader stays
  // completely silent.
  if (location.hostname !== PRODUCTION_HOSTNAME) return;

  var analyticsTags = window.analyticsTags || {};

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

  // Google Tag Manager: the dataLayer gtm.start event first, then the loader script.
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

  // Plausible: script URL and data-domain both come from the config (never written here).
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
