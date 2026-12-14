ALTER TABLE reports ADD COLUMN reviewed_at TEXT;
CREATE INDEX reports_queue ON reports(reviewed_at, created_at);
