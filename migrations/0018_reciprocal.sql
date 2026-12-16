-- A repeated save of the same reply does not create another unread item.
ALTER TABLE notes ADD COLUMN reply_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notes ADD COLUMN reply_read INTEGER NOT NULL DEFAULT 0;

-- Revocation detaches the destination but retires the consent ID. A gift that
-- already arrived belongs to its recipient and is not deleted by unlinking.
CREATE TABLE reciprocal_links (
  id TEXT PRIMARY KEY NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  calendar_id TEXT REFERENCES calendars(id) ON DELETE CASCADE,
  gift_id TEXT UNIQUE REFERENCES notes(id) ON DELETE SET NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX one_reciprocal_link ON reciprocal_links(note_id)
  WHERE calendar_id IS NOT NULL OR sent=1;
CREATE INDEX reciprocal_destination ON reciprocal_links(calendar_id);
