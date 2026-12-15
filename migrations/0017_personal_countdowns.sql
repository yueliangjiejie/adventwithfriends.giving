-- Withdrawal erases the recipient and notes but retires the link hash, so
-- retrying an old request cannot restore a withdrawn gift.
CREATE TABLE personal_countdowns (
  key_hash TEXT PRIMARY KEY NOT NULL,
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  content TEXT
);
CREATE UNIQUE INDEX one_personal_countdown ON personal_countdowns(calendar_id)
  WHERE content IS NOT NULL;
