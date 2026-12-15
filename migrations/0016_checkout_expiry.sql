-- Only a verified checkout.expired event with no provider order releases a purchase.
-- The clock can disable an old URL, but cannot establish that no payment was made.
ALTER TABLE shop_orders ADD COLUMN checkout_expires_at TEXT;
ALTER TABLE shop_orders ADD COLUMN expired_without_order INTEGER NOT NULL DEFAULT 0 CHECK(expired_without_order IN (0,1));
ALTER TABLE shop_orders ADD COLUMN checkout_source TEXT NOT NULL DEFAULT '' CHECK(checkout_source IN ('','gift'));

DROP INDEX one_calendar_gold_purchase;
CREATE UNIQUE INDEX one_calendar_gold_purchase ON shop_orders(calendar_id,sku,environment)
  WHERE sku='calendar_gold' AND expired_without_order=0 AND status IN ('creating','checkout','unknown','paid','review');
DROP INDEX shop_client_key;
CREATE UNIQUE INDEX shop_client_key ON shop_orders(actor_hash,environment,client_key)
  WHERE client_key IS NOT NULL AND expired_without_order=0;
