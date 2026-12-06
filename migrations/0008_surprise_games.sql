ALTER TABLE calendars ADD COLUMN mode TEXT NOT NULL DEFAULT 'friends' CHECK(mode IN ('friends', 'story'));
ALTER TABLE calendars ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notes ADD COLUMN kindness_id TEXT;
ALTER TABLE notes ADD COLUMN kindness_done INTEGER NOT NULL DEFAULT 0;
CREATE TABLE note_audio (
  note_id TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  seconds REAL NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE voice_tickets (
  token_hash TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES note_audio(note_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE sweater_polls (
  calendar_id TEXT PRIMARY KEY REFERENCES calendars(id) ON DELETE CASCADE,
  reveal_door INTEGER NOT NULL CHECK(reveal_door BETWEEN 1 AND 24)
);
CREATE TABLE sweater_votes (
  calendar_id TEXT NOT NULL REFERENCES sweater_polls(calendar_id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  choice TEXT NOT NULL CHECK(choice IN ('gingerbread', 'reindeer', 'tree')),
  PRIMARY KEY(calendar_id, actor_hash)
);
CREATE TABLE story_votes (
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  episode INTEGER NOT NULL CHECK(episode BETWEEN 1 AND 23),
  actor_hash TEXT NOT NULL,
  choice INTEGER NOT NULL CHECK(choice IN (0, 1)),
  PRIMARY KEY(calendar_id, episode, actor_hash)
);
