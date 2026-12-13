// The site's own analytics settings, mirrored from lib/site-config.json (key
// analyticsTags) — the one place the ids are written. This repository keeps
// the two in sync itself: when an id changes in lib/site-config.json, update
// this mirror to match and no other code change is needed. Nothing here waits
// on a platform-managed file.
// public/analytics.js and public/analytics-boot.js read window.analyticsTags
// from here, and public/site-events.js reads the same object for its
// mirroring, so which platforms see an event is decided by this config alone.
window.analyticsTags = {
  "ga4": "G-TYTPMMS0HN",
  "clarity": "zo7tyqetgq",
  "cloudflare": "dd8b7d1fee004395a2c47698238023a4",
  "gtm": "GTM-MTS89HXR",
  "plausible": {
    "src": "https://plausible.shipsolo.io/js/script.js",
    "domain": "adventwithfriends.giving"
  }
};
