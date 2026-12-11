-- Shipsite site analytics: page views and key events recorded by
-- POST /api/_site/events (docs/owner-accounts.md, section "Events").
-- 0010_site_events.sql creates the same table, so this migration is written
-- idempotently and applies cleanly to databases that already ran it.

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
