import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { mock } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { getPlatformProxy, unstable_splitSqlQuery } from 'wrangler';
import { onRequest as calendarApi } from '../functions/api/[[path]].js';
import { onRequest as rewards } from '../functions/api/rewards.js';
import { handleCommerce } from '../functions/_lib/commerce.js';

// Wrangler falls back to .dev.vars when envFiles is an empty array.
const proxy = await getPlatformProxy({ configPath:'wrangler.toml', envFiles:['/dev/null'], persist:false, remoteBindings:false });
const db = proxy.env.DB;
const env = { DB:db, WAFFO_ENVIRONMENT:'test' };
const origin = 'http://localhost:8788';
const secret = () => randomBytes(32).toString('hex');
const owner = secret(), maker = secret(), friend = secret();
const hash = token => createHash('sha256').update(token).digest('hex');
async function call(path, wallet, data, auth = '', expected = 200) {
  const headers = { origin, 'content-type':'application/json', 'x-writer-token':wallet };
  if (auth) headers.authorization = 'Bearer '+auth;
  const request = new Request(origin+'/api/'+path,{method:data?'POST':'GET',headers,body:JSON.stringify(data)});
  const response = path === 'rewards' ? await rewards({request,env})
    : path === 'shop/wallet' ? await handleCommerce(request,env) : await calendarApi({request,env});
  if (!expected) return response.status;
  const result = await response.json();
  assert.equal(response.status,expected,path+' '+(result.error || ''));
  return result;
}
const create = async wallet => {
  const now = new Date();
  const year = now.getUTCFullYear() + Number(now.getUTCMonth()===11 && now.getUTCDate()>=25);
  const {id} = await call('calendars',wallet,{ownerName:'Winter',theme:'snowy',year,timezone:'UTC',ownerToken:owner});
  return id;
};
const balance = wallet => call('shop/wallet',wallet);
const claim = (wallet,id,auth=owner,expected=200) => call('rewards',wallet,{calendarId:id},auth,expected);
const send = (id,door,wallet,sku='free',expected=200) => call('calendars/'+id+'/notes',wallet,
  {door,writerToken:wallet,sticker:'🎁',anonymous:true,body:'Happy Christmas!',wrapping:{sku,payment:'snowflakes'}},'',expected);
const open = (id,door,wallet) => call('calendars/'+id+'/open',wallet,{door},owner);
try {
  for (const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()) {
    const sql = readFileSync('migrations/'+file,'utf8');
    await db.batch(unstable_splitSqlQuery(sql).map(query=>db.prepare(query)));
  }
  mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-16T12:00:00Z')});
  const id = await create(maker);
  assert.equal((await balance(maker)).snowflakes,0);
  await claim(friend,id,secret(),403);
  await claim(friend,id,owner,403);
  const claims = await Promise.all([claim(maker,id),claim(maker,id)]);
  assert.deepEqual(claims.map(c=>c.reward).sort(),[0,5]);
  assert.equal((await claim(maker,await create(maker))).reward,0);
  assert.equal((await balance(maker)).snowflakes,5);
  assert.deepEqual((await balance(maker)).orders,[]);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM shop_orders').first()).n,0);
  assert.equal((await send(id,1,maker)).reward,undefined);
  assert.equal((await send(id,2,friend)).reward,3);
  await db.prepare('DELETE FROM notes WHERE calendar_id=? AND door_number=2').bind(id).run();
  assert.equal((await send(id,3,friend)).reward,undefined);
  assert.equal((await send(id,4,friend)).reward,3);
  assert.equal((await send(id,5,friend)).reward,3);
  const other = await create(maker);
  assert.equal((await send(other,1,friend)).reward,undefined);
  assert.equal((await balance(friend)).snowflakes,9);
  await db.prepare('UPDATE calendars SET calendar_year=2000 WHERE id=?').bind(id).run();
  for (const door of [1,2]) assert.equal((await open(id,door,maker)).reward,undefined);
  const opened = await Promise.all([open(id,3,maker),open(id,3,maker)]);
  assert.deepEqual(opened.map(r=>r.reward || 0).sort(),[0,1]);
  assert.equal((await balance(maker)).snowflakes,6);
  for (const door of [4,5]) assert.equal((await open(id,door,maker)).reward,1);
  assert.equal((await open(other,1,maker)).reward,undefined);
  assert.equal((await balance(maker)).snowflakes,8);
  await db.prepare("UPDATE snowflake_rewards SET earned_on='2000-01-01' WHERE kind IN ('open','note')").run();
  assert.equal((await open(other,1,maker)).reward,undefined,'an old opening cannot earn again tomorrow');
  assert.equal((await send(other,2,friend)).reward,3);
  assert.equal((await open(other,2,maker)).reward,1);
  const older = await create(''), legacy = secret();
  await claim(legacy,older,secret(),403);
  assert.equal((await claim(legacy,older)).reward,5);
  assert.equal((await claim(legacy,await create(''))).reward,0);
  assert.equal((await balance(legacy)).exists,true);
  const first = await send(other,3,legacy,'wrap_gold');
  assert.equal(first.reward,3);
  const view = async () => (await call('calendars/'+other,legacy)).doors;
  assert.equal((await view())[2].wrapping.sku,'wrap_gold');
  assert.equal((await balance(legacy)).snowflakes,3);
  await send(other,4,legacy,'wrap_frosted',409);
  assert.equal((await balance(legacy)).snowflakes,3,'failed note grants and spends nothing');
  const actor = hash(legacy);
  await db.batch([
    db.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash) VALUES('pack','','snowflakes_20','test',499,'paid',CURRENT_TIMESTAMP,?)").bind(actor),
    db.prepare("INSERT INTO shop_grants(order_id,actor_hash,environment,sku,units) VALUES('pack',?,'test','snowflakes_20',20)").bind(actor)
  ]);
  const second = await send(other,4,legacy,'wrap_frosted');
  assert.equal((await db.prepare('SELECT units FROM snowflake_spends WHERE note_id=?').bind(second.id).first()).units,3);
  assert.equal((await db.prepare('SELECT units FROM shop_spends WHERE note_id=?').bind(second.id).first()).units,5);
  assert.equal((await balance(legacy)).snowflakes,18);
  await db.prepare("UPDATE shop_grants SET active=0 WHERE order_id='pack'").run();
  assert.equal((await view())[2].wrapping.sku,'wrap_gold');
  assert.equal((await view())[3].wrapping,null);
  assert.equal((await balance(legacy)).snowflakes,3);
  await db.prepare('DELETE FROM calendars WHERE id=?').bind(other).run();
  assert.equal((await balance(legacy)).snowflakes,3,'deleted gifts never restore spent rewards');
  assert.equal((await claim(legacy,await create(legacy))).reward,0);
  const spender = secret();
  const fresh = await create(maker);
  await claim(spender,await create(spender));
  const race = await Promise.all([1,2].map(door=>send(fresh,door,spender,'wrap_gold',0)));
  assert.deepEqual(race.sort(),[200,409]);
  assert.equal((await balance(spender)).snowflakes,3);
  assert.equal((await call('calendars/'+fresh,spender)).filledCount,1);
  env.WAFFO_ENVIRONMENT = 'prod';
  assert.equal((await balance(spender)).snowflakes,0);
  env.WAFFO_ENVIRONMENT = 'test';
  assert.equal((await balance(spender)).snowflakes,3);
  console.log('PASS: welcome, legacy makers, daily limits, retries, self-gifts, mixed funding, concurrent spending, refunds, deletion and environment isolation.');
} finally {
  mock.timers.reset();
  await proxy.dispose();
}
