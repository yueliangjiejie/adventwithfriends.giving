import { shopEnvironment, walletHash } from './wrapping.js';

// The action and its reward commit together. Client input never sets the amount or the daily limit.
export async function rewardBatch(env, request, statements, kind, calendarId, door=0, writerHash='') {
  const db = env.DB, environment = shopEnvironment(env);
  const actor = await walletHash(request);
  const eligible = actor && ['test','live','prod'].includes(env.WAFFO_ENVIRONMENT);
  let extra;
  if (eligible && kind === 'create') {
    extra = db.prepare('INSERT INTO reward_makers(calendar_id,environment,actor_hash) VALUES(?,?,?)')
      .bind(calendarId,environment,actor);
  } else if (eligible && (kind === 'open' || (kind === 'note' && actor === writerHash))) {
    const writing = kind === 'note';
    const slot = writing ? '(SELECT COUNT(*) FROM notes WHERE calendar_id=n.calendar_id AND writer_token_hash=n.writer_token_hash)' : 'n.door_number';
    // Opening requires a new opened_doors row in the immediately preceding statement.
    const condition = writing ? 'n.writer_token_hash=?' : 'm.actor_hash=? AND changes()=1';
    extra = db.prepare(`INSERT OR IGNORE INTO snowflake_rewards(actor_hash,environment,kind,calendar_id,door,slot,units)
      SELECT ?,m.environment,?,n.calendar_id,n.door_number,${slot},?
      FROM notes n JOIN reward_makers m ON m.calendar_id=n.calendar_id
      WHERE n.calendar_id=? AND n.door_number=? AND m.environment=? AND n.writer_token_hash<>m.actor_hash AND ${condition}
      AND (SELECT COUNT(*) FROM snowflake_rewards WHERE actor_hash=? AND environment=? AND kind=? AND earned_on=CURRENT_DATE)<3`)
      .bind(actor,kind,writing ? 3 : 1,calendarId,door,environment,actor,actor,environment,kind);
  }
  const results = await db.batch(extra ? [...statements,extra] : statements);
  const earned = extra && kind !== 'create' && results.at(-1).meta.changes;
  return {result:results[0],reward:earned ? (kind === 'note' ? 3 : 1) : 0};
}
