-- Shipsite site analytics: page views and key events recorded by
-- POST /api/_site/events (docs/owner-accounts.md, section "Events").

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_events_name_idx ON shipsite_events(name, occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred_idx ON shipsite_events(occurred_at);
