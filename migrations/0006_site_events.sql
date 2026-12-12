-- Shipsite site analytics (change: 统计装到正式站 site_events). One row per
-- event recorded by POST /api/_site/events:
--   id          server-generated 'evt_' + 16 lowercase hex characters
--   name        event name matching ^[a-z][a-z0-9_]{1,39}$
--   path        the page the event happened on
--   props       JSON object of a few short scalar values
--   occurred_at the Worker's ISO time
-- Written idempotently on purpose: databases that already ran the earlier
-- 0006_shipsite_events.sql / 0010_site_events.sql rounds already own this
-- table, so this migration applies cleanly (npm run db:local, and the
-- remote apply for preview and production) without touching existing rows.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_idx ON shipsite_events(occurred_at);
