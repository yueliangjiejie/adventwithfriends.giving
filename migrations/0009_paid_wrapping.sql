ALTER TABLE shop_orders ADD COLUMN actor_hash TEXT;
ALTER TABLE shop_orders ADD COLUMN client_key TEXT;
ALTER TABLE shop_orders ADD COLUMN product_id TEXT;
DROP INDEX one_calendar_purchase;
CREATE UNIQUE INDEX one_calendar_gold_purchase ON shop_orders(calendar_id,sku,environment)
  WHERE sku='calendar_gold' AND status IN ('creating','checkout','unknown','paid','review');
CREATE UNIQUE INDEX shop_client_key ON shop_orders(actor_hash,environment,client_key) WHERE client_key IS NOT NULL;
CREATE TABLE shop_grants (
  order_id TEXT PRIMARY KEY REFERENCES shop_orders(id),
  actor_hash TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  sku TEXT NOT NULL,
  units INTEGER NOT NULL CHECK(units>0),
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX shop_wallet ON shop_grants(actor_hash,environment,sku);
CREATE TABLE note_wraps (
  note_id TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
  sku TEXT NOT NULL CHECK(sku IN ('wrap_gold','wrap_frosted','wrap_aurora','wrap_deluxe')),
  scene TEXT CHECK(scene IS NULL OR scene IN ('snow_globe','gingerbread_house','royal_gift','flying_reindeer','hot_cocoa','candle_wreath')),
  environment TEXT NOT NULL CHECK(environment IN ('test','prod'))
);
CREATE TABLE shop_spends (
  id TEXT PRIMARY KEY,
  note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
  order_id TEXT NOT NULL REFERENCES shop_grants(order_id),
  units INTEGER NOT NULL CHECK(units>0),
  UNIQUE(note_id,order_id)
);
CREATE INDEX shop_spends_grant ON shop_spends(order_id);
CREATE TRIGGER prevent_overspending BEFORE INSERT ON shop_spends
WHEN NOT EXISTS(SELECT 1 FROM shop_grants g WHERE g.order_id=NEW.order_id AND g.active=1
  AND g.units-COALESCE((SELECT SUM(s.units) FROM shop_spends s WHERE s.order_id=g.order_id),0)>=NEW.units)
BEGIN SELECT RAISE(ABORT,'insufficient_wrapping_credit'); END;
