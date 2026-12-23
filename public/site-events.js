// The site's one shared measurement helper. Every key event and page_view is
// reported through siteEvents.track(name, props) at the moment it happens,
// once per occurrence, never on page load, and never with anything the
// visitor typed or uploaded. Load it once as a plain deferred script; the
// site's own scripts report through window.siteEvents.track.
//
// Each call reports three ways, as the measurement contract requires:
//   1. push { name, path, at } onto window.__shipsiteEvents (always);
//   2. mirror to the analytics platforms the page loaded (production only);
//   3. POST { name, path, props, sid } to /api/_site/events, whose Worker
//      keeps the row in the shipsite_events D1 table (always).
(function () {
  "use strict";

  // The tags come from the site's own settings: window.analyticsTags, written
  // by public/analytics-config.js from lib/site-config.json (key
  // analyticsTags) — the one place the ids live. Only when that settings
  // mirror has not loaded, or carries no ids, does this helper fall back to
  // the data attributes the middleware-injected boot tag used, so which
  // platforms see an event stays decided by lib/site-config.json alone; with
  // no tags at all (previews, local dev) no third-party call is made.
  function readAnalyticsTags() {
    const configured = window.analyticsTags;
    if (configured && typeof configured === "object" && Object.keys(configured).length > 0) return configured;
    const tags = {};
    for (const el of Array.from(document.getElementsByTagName("script"))) {
      const ga4 = el.getAttribute("data-ga4");
      const clarity = el.getAttribute("data-clarity");
      const gtm = el.getAttribute("data-gtm");
      const domain = el.getAttribute("data-domain");
      if (ga4) tags.ga4 = ga4;
      if (clarity) tags.clarity = clarity;
      if (gtm) tags.gtm = gtm;
      if (domain) tags.plausible = { domain };
      if ((el.getAttribute("src") || "").startsWith("https://static.cloudflareinsights.com/beacon")) {
        try {
          const token = JSON.parse(el.getAttribute("data-cf-beacon") || "{}").token;
          if (token) tags.cloudflare = token;
        } catch { /* a malformed beacon tag must never break measurement */ }
      }
    }
    return tags;
  }

  const analyticsTags = readAnalyticsTags();

  const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
  // Payments are recorded only by the payment webhook itself (rows with
  // "evs_" ids); the intake refuses these four names with a 400, so the
  // page never sends them in the first place.
  const PAYMENT_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);

  // Measurement mode is "aggregate": every event is an anonymous count, no
  // sid is sent, and nothing is kept in the browser to measure — no cookie,
  // no sessionStorage, no localStorage. Only a consent control that turns
  // the "session" mode on (the flag below) makes the visit's id exist at
  // all: 16 lowercase hex characters kept in sessionStorage, renewed after
  // 30 idle minutes, never a cookie and never in localStorage.
  const SESSION_FLAG = "shipsite-measurement-session";

  function visitId() {
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG) !== "1") return "";
      const key = `${SESSION_FLAG}.sid`;
      const now = Date.now();
      const stored = JSON.parse(window.sessionStorage.getItem(key) || "null");
      const id = stored && /^[a-f0-9]{16}$/.test(stored.id || "") && now - Number(stored.at || 0) < 30 * 60 * 1000
        ? stored.id
        : [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      window.sessionStorage.setItem(key, JSON.stringify({ id, at: now }));
      return id;
    } catch {
      return "";
    }
  }

  // Keep only a few short scalar values: a format, a plan id, a duration.
  // Anything else — objects, arrays, longer strings that could carry what
  // the visitor typed — is dropped before anything leaves the page.
  function cleanProps(props) {
    const clean = {};
    if (!props || typeof props !== "object") return clean;
    for (const [key, value] of Object.entries(props)) {
      if (typeof value === "string" && value.length <= 64) clean[key] = value;
      else if (typeof value === "number" && Number.isFinite(value)) clean[key] = value;
      else if (typeof value === "boolean") clean[key] = value;
    }
    return clean;
  }

  function safe(run) {
    try { run(); } catch { /* measurement must never disturb the page */ }
  }

  function mirrorToPlatforms(name, props) {
    safe(() => { if (analyticsTags.ga4 && typeof window.gtag === "function") window.gtag("event", name, props); });
    safe(() => { if (analyticsTags.plausible && typeof window.plausible === "function") window.plausible(name, { props }); });
    safe(() => {
      if (analyticsTags.clarity && typeof window.clarity === "function") {
        window.clarity("event", name);
        window.clarity("set", "funnel_step", name);
      }
    });
    safe(() => { if (analyticsTags.gtm && Array.isArray(window.dataLayer)) window.dataLayer.push(Object.assign({ event: name }, props)); });
  }

  // sendBeacon with a JSON Blob survives the page going away; a fetch
  // fallback must cancel its response body, or the kept-alive request never
  // settles and the page never goes network-idle again.
  function send(event) {
    const url = "/api/_site/events";
    const body = JSON.stringify({ name: event.name, path: event.path, props: event.props, sid: visitId() });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: "application/json" }))) return;
      fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true })
        .then((response) => { if (response.body) response.body.cancel(); })
        .catch(() => {});
    } catch { /* measurement must never disturb the page */ }
  }

  // The one report function for the whole site.
  function track(name, props) {
    if (typeof name !== "string" || !EVENT_NAME.test(name) || PAYMENT_EVENT_NAMES.has(name)) return false;
    const pathname = (window.location && window.location.pathname) || "/";
    const path = /^\/(calendar|c)\//.test(pathname) ? '/calendar' : pathname;
    const clean = cleanProps(props);
    safe(() => {
      (window.__shipsiteEvents = window.__shipsiteEvents || []).push({ name, path, at: new Date().toISOString() });
    });
    const tagged = new URLSearchParams(location.search).get('shipsite_test') === '1';
    let testVisit = tagged || clean.environment === 'test';
    safe(() => {
      if (tagged) sessionStorage.setItem('shipsite-test-session', '1');
      if (sessionStorage.getItem('shipsite-test-session') === '1') testVisit = true;
    });
    if (testVisit) {
      clean.probe = 1;
      clean.test_mode = true;
    } else {
      mirrorToPlatforms(name, clean);
    }
    send({ name, path, props: clean });
    return true;
  }

  window.siteEvents = { track };
})();
