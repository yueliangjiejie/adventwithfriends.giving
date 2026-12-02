CREATE TABLE shop_orders (
  id TEXT PRIMARY KEY,
  calendar_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL CHECK(status IN ('creating','checkout','unknown','paid','refunded','review')),
  session_id TEXT,
  checkout_url TEXT,
  provider_order_id TEXT UNIQUE,
  refunded_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_calendar_purchase ON shop_orders(calendar_id,sku,environment)
  WHERE status IN ('creating','checkout','unknown','paid','review');

CREATE TABLE shop_events (
  store_id TEXT NOT NULL,
  environment TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES shop_orders(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY(store_id,environment,event_type,event_id)
);

CREATE TABLE calendar_entitlements (
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  environment TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES shop_orders(id),
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(calendar_id,sku,environment)
);
