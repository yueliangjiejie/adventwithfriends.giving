import { createHash } from 'node:crypto';
import { shopEnvironment, walletGrants, walletHash } from '../_lib/wrapping.js';

const reply = (data,status=200) => Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
const denied = () => reply({error:'Open this calendar in the browser where you made it.'},403);

export async function onRequest({request,env}) {
  if (!env.DB || !['test','prod','live'].includes(env.WAFFO_ENVIRONMENT)) return reply({error:'Rewards are temporarily unavailable.'},503);
  const actor = await walletHash(request), environment = shopEnvironment(env), db = env.DB;
  if (!actor) return denied();
  if (request.method === 'GET') {
    const id = request.headers.get('x-calendar-id') || '';
    const grants = await walletGrants(db,actor,environment);
    const snowflakes = grants.filter(g=>g.sku.startsWith('snowflakes_')).reduce((sum,g)=>sum+g.remaining,0);
    const status = await db.prepare(`SELECT
      EXISTS(SELECT 1 FROM snowflake_rewards WHERE actor_hash=? AND environment=? AND kind='welcome') AS claimed,
      (SELECT actor_hash=? FROM reward_makers WHERE calendar_id=? AND environment=?) AS mine`)
      .bind(actor,environment,actor,id,environment).first();
    return reply({snowflakes,claimed:Boolean(status.claimed),linked:status.mine!==null,mine:Boolean(status.mine)});
  }
  if (request.method !== 'POST') return reply({error:'Method not allowed.'},405);
  const auth = request.headers.get('authorization')?.replace(/^Bearer\s+/i,'') || '';
  if (request.headers.get('origin') !== new URL(request.url).origin || auth.length<32 || auth.length>256) return denied();
  if (Number(request.headers.get('content-length'))>1024) return reply({error:'Request too large.'},413);
  const data = await request.json().catch(()=>null);
  const id = data?.calendarId;
  if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) return denied();
  const owner = createHash('sha256').update(auth).digest('hex');
  const valid = await db.prepare(`SELECT 1 FROM calendars c WHERE c.id=? AND c.deleting=0 AND c.mode='friends'
    AND (c.owner_token_hash=? OR EXISTS(SELECT 1 FROM owner_sessions WHERE calendar_id=c.id AND token_hash=?))
    AND NOT EXISTS(SELECT 1 FROM reward_makers WHERE calendar_id=c.id AND (actor_hash<>? OR environment<>?))`)
    .bind(id,owner,owner,actor,environment).first();
  if (!valid) return denied();
  // Only a verified maker can link a pre-rewards calendar. Each wallet gets one welcome grant.
  const [,grant] = await db.batch([
    db.prepare('INSERT OR IGNORE INTO reward_makers(calendar_id,environment,actor_hash) VALUES(?,?,?)').bind(id,environment,actor),
    db.prepare(`INSERT OR IGNORE INTO snowflake_rewards(actor_hash,environment,kind,calendar_id,door,slot,units)
      SELECT actor_hash,environment,'welcome','',0,0,5 FROM reward_makers
      WHERE calendar_id=? AND actor_hash=? AND environment=?`).bind(id,actor,environment)
  ]);
  return reply({reward:grant.meta.changes ? 5 : 0});
}
