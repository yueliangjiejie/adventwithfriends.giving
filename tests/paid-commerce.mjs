import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign, randomBytes, randomUUID, createHash } from 'node:crypto';
import { getPlatformProxy } from 'wrangler';
import { verifyWebhook } from '@waffo/pancake-ts';
import { handleCommerce } from '../functions/_lib/commerce.js';
import catalog from '../public/shop-catalog.json' with { type: 'json' };
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', persist: true, remoteBindings: false });
const db = proxy.env.DB, owner = randomBytes(32).toString('hex'), writer = randomBytes(32).toString('hex'), bob = randomBytes(32).toString('hex');
const hash = key => createHash('sha256').update(key).digest('hex');
const items = [...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts];
const env = { DB: db, WAFFO_SALES_ENABLED: 'true', WAFFO_ENVIRONMENT: 'test', WAFFO_CREDENTIAL_ENVIRONMENT:'test', WAFFO_STORE_ID: 'fixture-store', WAFFO_MERCHANT_ID: 'fixture-merchant', WAFFO_PRIVATE_KEY: 'fixture-unused', WAFFO_PRODUCT_IDS: JSON.stringify(Object.fromEntries(items.map(item => [item.id, `fixture-${item.id}`]))), PUBLIC_ORIGIN: base };
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ids = [], orders = [];
let apiRequests = 0;
let remoteCalls = 0;
const service = {
  async create(_, params, id) { remoteCalls++; const item = items.find(item => item.id === params.metadata.sku); assert.equal(params.productId, `fixture-${item.id}`); assert.equal(params.priceSnapshot.amount, (item.amountCents / 100).toFixed(2)); return { sessionId: `fixture-${id}`, checkoutUrl: `https://pancake.waffo.ai/fixture/${id}` }; },
  verify(_, raw, signature) { return verifyWebhook(raw, signature, { publicKey: publicKey.export({ format: 'pem', type: 'spki' }) }); }
};
async function api(path, method = 'GET', data, writerKey = writer, expected = 200, asOwner = false) {
  const response = await fetch(`${base}/api/${path}`, { method, headers: { 'content-type': 'application/json', 'x-writer-token': writerKey, 'cf-connecting-ip': `198.51.100.${Math.floor(apiRequests++ / 30) + 1}`, ...(asOwner ? { authorization: `Bearer ${owner}` } : {}) }, body: data ? JSON.stringify(data) : undefined });
  const result = await response.json(); assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`); return result;
}
async function shop(path, method = 'GET', data, writerKey = writer, expected = 200) {
  const response = await handleCommerce(new Request(`${base}/api/shop/${path}`, { method, headers: { origin: base, 'x-writer-token': writerKey, authorization: `Bearer ${owner}`, 'cf-connecting-ip': '198.51.100.100' }, body: data ? JSON.stringify(data) : undefined }), env, service);
  const result = await response.json(); assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`); return result;
}
async function calendar() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map(p => [p.type, Number(p.value)]));
  const result = await api('calendars', 'POST', { ownerName: 'Paid wrapping fixture', theme: 'gingerbread', year: parts.month === 12 && parts.day >= 25 ? parts.year + 1 : parts.year, timezone: 'America/New_York', ownerToken: owner }); ids.push(result.id); return result.id;
}
async function event(order, kind = 'order.completed') {
  const item = items.find(item => item.id === order.sku), amount = (item.amountCents / 100).toFixed(2);
  const data = { orderMerchantExternalId: order.id, orderId: `provider-${order.id}`, currency: 'USD', orderMetadata: { sku: item.id, calendarId: order.calendar_id }, ...(kind === 'refund.succeeded' ? { refundedAmount: amount, originalChargedAmount: amount, originalPayment: { total: amount, taxAmount:'0.00' }, refundStatus: 'succeeded' } : { chargedAmount: amount, listPrice: { total: amount, taxAmount:'0.00' }, orderStatus:'completed', paymentStatus:'succeeded' }) };
  const payload = { id: `${kind}-${order.id}`, eventId: `${kind}-${order.id}`, eventType: kind, mode: 'test', storeId: env.WAFFO_STORE_ID, timestamp: new Date().toISOString(), data };
  const raw = JSON.stringify(payload), t = String(Date.now()), signature = `t=${t},v1=${createSign('RSA-SHA256').update(`${t}.${raw}`).sign(privateKey, 'base64')}`;
  const response = await handleCommerce(new Request(`${base}/api/shop/webhook`, { method: 'POST', headers: { 'x-waffo-signature': signature }, body: raw }), env, service);
  assert.equal(response.status, 200, await response.text());
}
async function buy(sku, calendarId, writerKey = writer) {
  const clientKey = randomUUID();
  const first = await shop('checkout', 'POST', { sku, calendarId, clientKey, amountCents: 1 }, writerKey);
  orders.push(first.orderId);
  assert.equal((await shop('checkout', 'POST', { sku, calendarId, clientKey }, writerKey)).orderId, first.orderId);
  const order = await db.prepare('SELECT * FROM shop_orders WHERE id=?').bind(first.orderId).first();
  await Promise.all([event(order), event(order)]); return order;
}
const note = (door, sku, payment, scene) => ({ door, writerToken: writer, sticker: '🎁', body: 'A private paid-wrapping memory', authorName: 'A friend', wrapping: { sku, payment, scene } });
try {
  const id = await calendar(), id2 = await calendar(), id3 = await calendar();
  assert.equal((await shop('status')).availableSkus.length, 8);
  const bought = {};
  for (const item of items) bought[item.id] = await buy(item.id, item.scope === 'one_calendar' ? id : id2);
  assert.equal(remoteCalls, 8);
  await api(`calendars/${id}/scene`, 'POST', {scene:'aurora'}, bob, 403);
  await api(`calendars/${id2}/scene`, 'POST', {scene:'aurora'}, writer, 403, true);
  await api(`calendars/${id}/scene`, 'POST', {scene:'unknown'}, writer, 400, true);
  for (const scene of ['snow', 'aurora', 'rose', 'lantern', 'candy', 'midnight', 'classic']) {
    await api(`calendars/${id}/scene`, 'POST', {scene}, writer, 200, true);
    assert.equal((await api(`calendars/${id}`)).appearance.scene, scene);
  }
  assert.equal((await shop('wallet')).snowflakes, 165);
  assert(Object.values((await shop('wallet')).wraps).every(amount => amount === 1));
  assert.equal((await shop('wallet', 'GET', null, bob)).snowflakes, 0);
  for (const [door, sku] of [[1, 'wrap_gold'], [2, 'wrap_frosted'], [24, 'wrap_aurora']]) await api(`calendars/${id}/notes`, 'POST', note(door, sku, 'snowflakes'));
  assert.equal((await shop('wallet')).snowflakes, 140);
  const publicView = await api(`calendars/${id}`, 'GET', null, bob); assert.equal(publicView.doors[23].wrapping.sku, 'wrap_aurora'); assert.equal(publicView.doors[23].note, null);
  const before = (await shop('wallet')).snowflakes;
  await api(`calendars/${id}/notes`, 'POST', note(24, 'wrap_gold', 'snowflakes'), writer, 409); assert.equal((await shop('wallet')).snowflakes, before);
  for (const [door, sku] of [[1, 'wrap_gold'], [2, 'wrap_frosted'], [3, 'wrap_aurora']]) await api(`calendars/${id2}/notes`, 'POST', note(door, sku, 'credit'));
  await api(`calendars/${id3}/notes`, 'POST', note(24, 'wrap_deluxe', 'credit', 'snow_globe'));
  assert.equal((await api(`calendars/${id3}`,'GET',null,bob)).doors[23].wrapping.scene,null,'the sealed Deluxe scene must not be disclosed to visitors');
  assert(Object.values((await shop('wallet')).wraps).every(amount => amount === 0));
  await api(`calendars/${id3}/notes`, 'POST', note(22, 'wrap_deluxe', 'credit', '<script>'), writer, 400);
  await api(`calendars/${id3}/notes`, 'POST', note(23, 'wrap_deluxe', 'credit', 'hot_cocoa'), writer, 409);
  await Promise.all([event(bought.snowflakes_20, 'refund.succeeded'), event(bought.snowflakes_20, 'refund.succeeded')]);
  const refunded = await api(`calendars/${id}`, 'GET', null, writer); assert(refunded.doors.filter(door => door.filled).every(door => !door.wrapping)); assert.equal(refunded.doors[23].note.body, 'A private paid-wrapping memory'); assert.equal((await shop('wallet')).snowflakes, 140);
  await event(bought.wrap_deluxe, 'refund.succeeded'); assert.equal((await api(`calendars/${id3}`, 'GET', null, writer)).doors[23].wrapping, null);
  const bobOrder = await buy('snowflakes_20', '', bob);
  const bobCal = await calendar(), bobRace = await calendar();
  for (const door of [1, 2, 3]) await api(`calendars/${bobCal}/notes`, 'POST', { ...note(door, 'wrap_gold', 'snowflakes'), writerToken: bob }, bob);
  // Three earned bonuses leave room for exactly one 12-snowflake purchase.
  assert.equal((await shop('wallet', 'GET', null, bob)).snowflakes, 20 - 3 * 5 + 3 * 3);
  const responses = await Promise.all([4, 5].map(door => fetch(`${base}/api/calendars/${bobRace}/notes`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.250' }, body: JSON.stringify({ ...note(door, 'wrap_aurora', 'snowflakes'), writerToken: bob }) })));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]); assert.equal((await shop('wallet', 'GET', null, bob)).snowflakes, 2);
  await api(`calendars/${bobCal}`, 'DELETE', null, writer, 200, true); ids.splice(ids.indexOf(bobCal), 1); assert.equal((await shop('wallet', 'GET', null, bob)).snowflakes, 2, 'deleting notes must not restore spent coins');
  await event(bobOrder, 'refund.succeeded'); const raceView = await api(`calendars/${bobRace}`, 'GET', null, bob); assert(raceView.doors.filter(door => door.filled).every(door => !door.wrapping));
  console.log('PASS: all eight canonical SKUs; signed replay/concurrent callbacks grant once; private recoverable wallet; cash wrapping credits; FIFO snowflake spending; concurrent overspending rolls back the note; duplicate/invalid submissions do not deduct; future notes stay sealed; refunds revoke funded decoration; deleting calendars never restores spent credits. Checkout provider responses are fixtures, not real payments.');
} finally {
  for (const id of ids) await api(`calendars/${id}`, 'DELETE', null, writer, 200, true);
  for (const order of orders) { await db.prepare('DELETE FROM shop_spends WHERE order_id=?').bind(order).run(); await db.prepare('DELETE FROM shop_grants WHERE order_id=?').bind(order).run(); await db.prepare('DELETE FROM shop_events WHERE order_id=?').bind(order).run(); await db.prepare('DELETE FROM calendar_entitlements WHERE order_id=?').bind(order).run(); await db.prepare('DELETE FROM shop_orders WHERE id=?').bind(order).run(); }
  await proxy.dispose();
}
