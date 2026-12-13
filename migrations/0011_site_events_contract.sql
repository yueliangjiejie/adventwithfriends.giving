-- Shipsite site analytics (change: 统计装到正式站 site_events): reshape
-- shipsite_events to the contract shape (docs/owner-accounts.md,
-- section "Events") while keeping every row already stored.
--   id          server-generated 'evt_' (browser events) or 'evs_' (payment
--               events) plus 16 lowercase hex characters
--   name        event name matching ^[a-z][a-z0-9_]{1,39}$
--   path        the page the event happened on
--   props       JSON text of a few short scalar values
--   occurred_at the Worker's ISO time
--   sid         the consented visit id ('session' mode only, else empty)
-- Earlier rounds left databases on different shapes of this table: 0010
-- created it without sid and an earlier revision of 0006 did too, while the
-- current migration chain creates it with sid. SQLite cannot branch on the
-- schema it finds, so this migration rebuilds the table from the five
-- columns every revision owns and copies the stored rows over; copied rows
-- keep their facts with sid empty, a per-visit id that only matters for new
-- consented 'session'-mode events. The two indexes drop with the old table
-- and are recreated here, so the file applies cleanly to local, preview and
-- production D1 (npm run db:local / npm run db:remote).

CREATE TABLE shipsite_events_contract (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);

INSERT INTO shipsite_events_contract (id, name, path, props, occurred_at)
  SELECT id, name, path, props, occurred_at FROM shipsite_events;

DROP TABLE shipsite_events;
ALTER TABLE shipsite_events_contract RENAME TO shipsite_events;

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_idx ON shipsite_events(occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_name_idx ON shipsite_events(name, occurred_at);
