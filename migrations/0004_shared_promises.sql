ALTER TABLE notes ADD COLUMN owner_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(owner_confirmed IN (0,1));
ALTER TABLE notes ADD COLUMN writer_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(writer_confirmed IN (0,1));
CREATE TABLE crafted_badges(calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE, actor_key TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(calendar_id,actor_key));
CREATE TABLE fortune_draws(calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE, door INTEGER NOT NULL CHECK(door BETWEEN 1 AND 24), fortune_index INTEGER NOT NULL CHECK(fortune_index BETWEEN 0 AND 23), PRIMARY KEY(calendar_id,door));
