-- The link secret is never stored. Withdrawal clears the payload but keeps the
-- spent credit and the hash so an old link cannot be issued a second time.
CREATE TABLE direct_gifts (
  id_hash TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES shop_grants(order_id),
  content TEXT,
  content_hash TEXT,
  voice_key TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The grant is selected in the INSERT itself. The existing prevent_overspending
-- trigger also checks the balance against concurrent calendar note purchases.
CREATE TRIGGER spend_direct_gift AFTER INSERT ON direct_gifts
BEGIN
  INSERT INTO shop_spends(id,note_id,order_id,units)
  VALUES ('gift:' || NEW.id_hash,NULL,NEW.order_id,1);
END;
