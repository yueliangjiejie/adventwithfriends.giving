// Shared reporter for the site's own measurement (Shipsite). This file is the only
// shared client helper: pages call siteEvents.track(name, props) at the moment an
// event actually happens — never on page load — and each call POSTs one event to
// /api/_site/events, which the server stores in the shipsite_events D1 table.
// Measurement must never break the calendar, so every failure resolves quietly.
(function () {
  'use strict';

  const ENDPOINT = '/api/_site/events';
  const EVENT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

  // Pages declare measurement tags on window.analyticsTags (an array, or a single
  // string). Tags ride along in every event's props so reports can be sliced per
  // surface without any identifier or cookie.
  function analyticsTags() {
    const configured = window.analyticsTags;
    if (Array.isArray(configured)) {
      return configured.filter((tag) => typeof tag === 'string' && tag && tag.length <= 64).slice(0, 16);
    }
    if (typeof configured === 'string' && configured && configured.length <= 64) return [configured];
    return [];
  }

  function track(name, props) {
    if (typeof name !== 'string' || !EVENT_NAME.test(name)) return Promise.resolve(false);
    const extra = props && typeof props === 'object' && !Array.isArray(props) ? props : {};
    const payload = {
      name,
      path: location.pathname.slice(0, 512),
      props: Object.assign({ tags: analyticsTags() }, extra),
    };
    try {
      return fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        credentials: 'omit',
      })
        .then((response) => Boolean(response && response.ok))
        .catch(() => false);
    } catch (error) {
      return Promise.resolve(false);
    }
  }

  // Documented fallback names — owner-accounts.md ('Events') was not readable in this
  // run; see docs/shipsite/changes/site-events-backend.md for the recorded difference.
  const EVENTS = {
    PAGE_VIEW: 'page_view',
    CALENDAR_CREATE: 'calendar_create',
    CALENDAR_SHARE: 'calendar_share',
    DOOR_OPEN: 'door_open',
  };

  window.siteEvents = { track, EVENTS };
})();
