CREATE UNIQUE INDEX one_book_per_calendar ON shop_orders(calendar_id,environment)
  WHERE sku='calendar_book' AND expired_without_order=0 AND status IN ('creating','checkout','unknown','paid','review');
