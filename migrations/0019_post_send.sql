-- Preserve the intended note on checkout recovery, even if the writer later withdraws it.
-- No message, author name, or wallet key belongs in the order or payment metadata.
ALTER TABLE shop_orders ADD COLUMN post_note_id TEXT;
ALTER TABLE shop_orders ADD COLUMN post_wrap_sku TEXT;
ALTER TABLE shop_orders ADD COLUMN post_scene TEXT;
-- A partial refund also enters review, but must never compete for a checkout slot.
CREATE UNIQUE INDEX one_pending_note_wrap ON shop_orders(post_note_id,environment)
  WHERE post_note_id IS NOT NULL AND sku!='calendar_gold' AND expired_without_order=0
    AND refunded_cents=0 AND status IN ('creating','checkout','unknown','review');

-- A maker can open a door between the preview and the wallet transaction.
-- Initial sends also use note_wraps and may refill a previously opened empty door.
ALTER TABLE note_wraps ADD COLUMN post_send INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER require_sealed_note BEFORE INSERT ON note_wraps
WHEN NEW.post_send=1 AND NOT EXISTS (
  SELECT 1 FROM notes n JOIN calendars c ON c.id=n.calendar_id
  WHERE n.id=NEW.note_id AND c.deleting=0 AND c.mode!='story'
    AND NOT EXISTS(SELECT 1 FROM opened_doors d WHERE d.calendar_id=n.calendar_id AND d.door=n.door_number)
)
BEGIN SELECT RAISE(ABORT,'note_unavailable'); END;
