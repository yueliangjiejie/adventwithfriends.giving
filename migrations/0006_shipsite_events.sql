-- Shipsite site analytics (change: 统计装到正式站 site_events): one row per
-- event recorded by POST /api/_site/events (docs/owner-accounts.md,
-- section "Events").
--   id          server-generated 'evt_' + 16 lowercase hex characters
--   name        event name matching ^[a-z][a-z0-9_]{1,39}$
--   path        the page the event happened on
--   props       JSON object of a few short scalar values
--   occurred_at the Worker's ISO time
--   sid         the consented visit id ("session" mode only, else empty)
-- Written idempotently on purpose: other rounds (0006_site_events.sql,
-- 0010_site_events.sql) create the same table, so this file applies cleanly
-- to local, preview and production D1 in any order (npm run db:local, and
-- the remote apply for preview and production before release). Databases
-- that already applied an earlier revision of this same file own the table
-- without sid; the intake keeps recording without the column there, and the
-- plan's remedy for those databases is:
--   ALTER TABLE shipsite_events ADD COLUMN sid TEXT;

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_idx ON shipsite_events(occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_name_idx ON shipsite_events(name, occurred_at);
