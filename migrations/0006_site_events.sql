-- Shipsite site-event ledger: one row per event the site reports about itself.
-- id is server-generated ('evt_' + 16 hex characters); props stores a JSON object as text.
CREATE TABLE shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);
