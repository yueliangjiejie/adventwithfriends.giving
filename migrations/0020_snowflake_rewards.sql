-- Reward wallets are independent of paid products, orders and revenue.
CREATE TABLE reward_makers (
  calendar_id TEXT PRIMARY KEY REFERENCES calendars(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  actor_hash TEXT NOT NULL
);

-- Keep earned units after withdrawal. Reward each door only once, and each
-- writer's first, second and third occupied slot only once on that calendar.
CREATE TABLE snowflake_rewards (
  actor_hash TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  kind TEXT NOT NULL,
  calendar_id TEXT NOT NULL,
  door INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  units INTEGER NOT NULL CHECK((kind='welcome' AND units=5) OR (kind='note' AND units=3) OR (kind='open' AND units=1)),
  earned_on TEXT NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY(actor_hash,environment,kind,calendar_id,door),
  UNIQUE(actor_hash,environment,kind,calendar_id,slot)
);
CREATE INDEX daily_rewards ON snowflake_rewards(actor_hash,environment,kind,earned_on);

CREATE TABLE snowflake_spends (
  note_id TEXT UNIQUE REFERENCES notes(id) ON DELETE SET NULL,
  actor_hash TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('test','prod')),
  units INTEGER NOT NULL CHECK(units>0)
);
CREATE INDEX rewards_spent ON snowflake_spends(actor_hash,environment);
CREATE VIEW reward_balances AS
  SELECT r.actor_hash,r.environment,SUM(r.units)-COALESCE((
    SELECT SUM(s.units) FROM snowflake_spends s WHERE s.actor_hash=r.actor_hash AND s.environment=r.environment
  ),0) AS remaining FROM snowflake_rewards r GROUP BY r.actor_hash,r.environment;
CREATE TRIGGER prevent_reward_overspending BEFORE INSERT ON snowflake_spends
WHEN NOT EXISTS(SELECT 1 FROM reward_balances
  WHERE actor_hash=NEW.actor_hash AND environment=NEW.environment AND remaining>=NEW.units)
BEGIN SELECT RAISE(ABORT,'insufficient_wrapping_credit'); END;
