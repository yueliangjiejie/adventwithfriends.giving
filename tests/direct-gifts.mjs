import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getPlatformProxy } from 'wrangler';
import { onRequest } from '../functions/api/gifts.js';
import { shopItems, walletGrants } from '../functions/_lib/wrapping.js';

const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', envFiles: [], persist: true, remoteBindings: false });
const { DB: db, VOICE: bucket } = proxy.env;
const keys = new Set(), orders = [];
const voice = {
  put(key, ...args) { keys.add(key); return bucket.put(key, ...args); },
  get: key => bucket.get(key),
  delete: key => bucket.delete(key)
};
const env = { DB: db, VOICE: voice, WAFFO_ENVIRONMENT: 'test' };
const base = 'http://localhost:8788';
const writer = randomBytes(32).toString('hex'), stranger = randomBytes(32).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');

async function credit(sku, { token = writer, status = 'paid', active = 1, environment = 'test', refunded = 0 } = {}) {
  const id = randomUUID(), actor = hash(token), item = shopItems.find(item => item.id === sku);
  orders.push(id);
  await db.batch([
    db.prepare(`INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,refunded_cents,created_at,actor_hash)
      VALUES (?,'',?,?,?,?,?,?,?)`).bind(id, sku, environment, item.amountCents, status, refunded, new Date().toISOString(), actor),
    db.prepare('INSERT INTO shop_grants(order_id,actor_hash,environment,sku,units,active) VALUES (?,?,?,?,?,?)')
      .bind(id, actor, environment, sku, item.quantity || 1, active)
  ]);
  return id;
}

async function call(method, gift, expected = 200, { token = writer, origin = base, bindings = env } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  if (token && method !== 'GET') headers['x-writer-token'] = token;
  if (method !== 'POST' && gift?.id) headers['x-gift-id'] = gift.id;
  const request = new Request(`${base}/api/gifts`, { method, headers, body: method === 'POST' ? JSON.stringify(gift) : undefined });
  const response = await onRequest({ request, env: bindings });
  assert.match(response.headers.get('cache-control'), /no-store/);
  if (!expected) return response.status;
  assert.equal(response.status, expected, `${method} expected ${expected}, got ${response.status}`);
  const result = await response.json();
  if (expected >= 400) assert.deepEqual(Object.keys(result), ['error']);
  return result;
}

function recording(seconds) {
  const wav = Buffer.alloc(44 + seconds * 32000);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  return { data: wav.toString('base64'), type: 'audio/wav', seconds };
}

const draft = sku => ({ id: randomUUID(), to: 'Robin', from: 'Sam', body: 'Remember the snow?', playlistUrl: null, sku, scene: null });
const wallet = () => walletGrants(db, hash(writer), 'test');
const remaining = async order => (await wallet()).find(g => g.order_id === order)?.remaining;
const stored = order => db.prepare('SELECT * FROM direct_gifts WHERE order_id=?').bind(order).first();

try {
  const gold = draft('wrap_gold');
  await call('GET', null, 404);
  await call('GET', gold, 404);
  await call('POST', gold, 403, { token: null });
  await call('POST', gold, 403, { origin: null });
  await call('POST', gold, 403, { origin: 'https://elsewhere.example' });
  await call('POST', gold, 503, { bindings: { ...env, WAFFO_ENVIRONMENT: 'unknown' } });
  for (const invalid of [
    { id: 'not-a-uuid' }, { to: ' ' }, { from: 'a'.repeat(41) }, { body: '🎁'.repeat(201) },
    { sku: 'calendar_gold' }, { sku: 'free' }, { sku: 'snowflakes_20' }, { scene: 'snow_globe' },
    { sku: 'wrap_deluxe', scene: 'unknown' }, { playlistUrl: 'https://elsewhere.example' },
    { voice: { type: 'audio/wav', data: 'bm90LWF1ZGlv' } }, { voice: { ...recording(1), type: 'audio/mp3' } }
  ]) await call('POST', { ...gold, ...invalid }, 400);
  await call('POST', { ...gold, voice: recording(31) }, 413);

  const flakes = await credit('snowflakes_20');
  for (const options of [{ token: stranger }, { environment: 'prod' }, { status: 'checkout' }, { status: 'review' }, { refunded: 1 }, { active: 0 }]) {
    await credit(gold.sku, options);
  }
  await call('POST', { ...gold, voice: recording(1) }, 409);
  assert.equal(keys.size, 0, 'no voice upload without an eligible paid grant');
  await call('GET', gold, 404);

  const first = await credit(gold.sku), second = await credit(gold.sku);
  for (const result of await Promise.all([call('POST', gold), call('POST', gold)])) assert.deepEqual(result, { id: gold.id });
  await call('POST', { ...gold, body: 'A different message' }, 409);
  await call('POST', gold, 409, { token: stranger });
  assert.deepEqual(await call('GET', gold, 200, { origin: null }), gold);
  await call('GET', gold, 404, { bindings: { ...env, WAFFO_ENVIRONMENT: 'live' } });
  assert.equal(await remaining(first), 0);
  assert.equal(await remaining(second), 1);
  const spend = await db.prepare('SELECT id,note_id,units FROM shop_spends WHERE order_id=?').bind(first).first();
  assert.deepEqual(spend, { id: 'gift:' + hash('test:' + gold.id), note_id: null, units: 1 });
  await call('DELETE', gold, 403, { token: stranger });
  await call('DELETE', gold, 403, { origin: null });
  assert.deepEqual(await call('DELETE', gold), { deleted: true });
  await call('GET', gold, 404);
  await call('POST', gold, 409);
  assert.equal(await remaining(first), 0);
  assert.equal(await remaining(second), 1);
  assert.equal((await stored(first)).content, null);

  const frosted = draft('wrap_frosted');
  await call('POST', frosted, 409);
  const frostOrder = await credit(frosted.sku);
  frosted.playlistUrl = 'https://open.spotify.com/playlist/ABC?si=private';
  await call('POST', frosted);
  assert.equal((await call('GET', frosted)).playlistUrl, 'https://open.spotify.com/playlist/ABC');
  assert.equal(await remaining(frostOrder), 0);

  const aurora = { ...draft('wrap_aurora'), voice: recording(1) };
  const auroraOrder = await credit(aurora.sku);
  await call('POST', aurora, 503, { bindings: { ...env, VOICE: null } });
  const failPut = async (...args) => { await voice.put(...args); throw new Error('Lost upload response'); };
  await call('POST', aurora, 503, { bindings: { ...env, VOICE: { ...voice, put: failPut } } });
  assert.equal(await remaining(auroraOrder), 1);
  assert.equal(await stored(auroraOrder), null);
  const candidates = [aurora, { ...aurora, id: randomUUID() }];
  const results = await Promise.all(candidates.map(gift => call('POST', gift, null)));
  assert.deepEqual([...results].sort(), [200, 409]);
  await call('GET', candidates[results.indexOf(409)], 404);
  const winner = candidates[results.indexOf(200)];
  assert.deepEqual(await call('GET', winner), winner);
  assert.equal(await remaining(auroraOrder), 0);
  const winningKey = (await stored(auroraOrder)).voice_key;
  for (const key of keys) assert.equal(Boolean(await bucket.head(key)), key === winningKey, 'losing uploads must be cleaned up');

  const deluxe = { ...draft('wrap_deluxe'), scene: 'hot_cocoa', voice: recording(30), playlistUrl: 'https://voicetosong.org/music-gift/#open=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' };
  const deluxeOrder = await credit(deluxe.sku);
  await call('POST', { ...deluxe, voice: { ...deluxe.voice, seconds: 1 } });
  await call('POST', deluxe);
  assert.deepEqual(await call('GET', deluxe), deluxe);
  await db.prepare("UPDATE shop_orders SET status='refunded',refunded_cents=amount_cents WHERE id=?").bind(deluxeOrder).run();
  await db.prepare('UPDATE shop_grants SET active=0 WHERE order_id=?').bind(deluxeOrder).run();
  assert.deepEqual(await call('GET', deluxe), { ...deluxe, sku: null, scene: null });
  const failedDelete = { ...voice, delete: async () => { throw new Error('Storage unavailable'); } };
  await call('DELETE', deluxe, 503, { bindings: { ...env, VOICE: failedDelete } });
  await call('GET', deluxe, 404);
  const key = (await stored(deluxeOrder)).voice_key;
  assert.ok(await bucket.head(key));
  await call('DELETE', deluxe);
  assert.equal(await bucket.head(key), null);
  const removed = await stored(deluxeOrder);
  assert.deepEqual([removed.content, removed.content_hash, removed.voice_key], [null, null, null]);
  assert.equal(await remaining(flakes), 20);
  console.log('PASS: local direct gifts, four styles, paid-credit isolation, retries, races, voice cleanup, refunds and withdrawals. All orders are fixtures.');
} finally {
  try {
    for (const key of keys) await bucket.delete(key);
    for (const id of orders) await db.batch([
      db.prepare('DELETE FROM direct_gifts WHERE order_id=?').bind(id),
      db.prepare('DELETE FROM shop_spends WHERE order_id=?').bind(id),
      db.prepare('DELETE FROM shop_grants WHERE order_id=?').bind(id),
      db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id)
    ]);
  } finally { await proxy.dispose(); }
}
