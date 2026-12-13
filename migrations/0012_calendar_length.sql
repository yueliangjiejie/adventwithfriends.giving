-- Advent calendars come in two lengths: 12 doors (December 1–12) and the
-- original 24 doors (December 1–24). Every calendar created before this
-- migration is a 24-door calendar, so the new column defaults to 24 and
-- SQLite backfills the stored rows with that value.
ALTER TABLE calendars ADD COLUMN length INTEGER NOT NULL DEFAULT 24 CHECK(length IN (12, 24));
