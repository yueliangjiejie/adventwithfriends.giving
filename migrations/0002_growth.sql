ALTER TABLE notes ADD COLUMN reaction TEXT CHECK(reaction IN ('❤️', '😂') OR reaction IS NULL);
CREATE TABLE opened_doors(calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE, door INTEGER NOT NULL CHECK(door BETWEEN 1 AND 24), PRIMARY KEY(calendar_id, door));
