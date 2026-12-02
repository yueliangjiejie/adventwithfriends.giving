CREATE TABLE IF NOT EXISTS calendars (
  id TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  theme TEXT NOT NULL CHECK (theme IN ('gingerbread', 'snowy', 'candy')),
  calendar_year INTEGER NOT NULL,
  timezone TEXT NOT NULL,
  owner_token_hash TEXT NOT NULL,
  password_salt TEXT,
  password_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS owner_sessions (
  token_hash TEXT PRIMARY KEY,
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  door_number INTEGER NOT NULL CHECK (door_number BETWEEN 1 AND 24),
  sticker TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) <= 200),
  author_name TEXT,
  anonymous INTEGER NOT NULL DEFAULT 0,
  promise TEXT CHECK (promise IS NULL OR length(promise) <= 100),
  writer_token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(calendar_id, door_number)
);

CREATE INDEX IF NOT EXISTS notes_calendar_idx ON notes(calendar_id);
CREATE INDEX IF NOT EXISTS notes_writer_idx ON notes(calendar_id, writer_token_hash);

CREATE TRIGGER IF NOT EXISTS limit_three_notes_per_writer
BEFORE INSERT ON notes
WHEN (SELECT COUNT(*) FROM notes WHERE calendar_id = NEW.calendar_id AND writer_token_hash = NEW.writer_token_hash) >= 3
BEGIN
  SELECT RAISE(ABORT, 'writer_note_limit');
END;

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  reporter_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(note_id, reporter_hash)
);
