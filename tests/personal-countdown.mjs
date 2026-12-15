import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mock } from 'node:test';
import { getPlatformProxy, unstable_splitSqlQuery } from 'wrangler';
import { onRequest } from '../functions/api/[[path]].js';

const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', envFiles: [], persist: false, remoteBindings: false });
const db = proxy.env.DB;
const owner = randomBytes(32).toString('hex'), stranger = randomBytes(32).toString('hex');
const timezone = 'America/New_York', year = 2026, origin = 'https://calendar.example';
const draft = length => ({ key: randomUUID(), to: 'Robin', notes: Array.from({ length }, (_, i) => `Private note ${i + 1}`) });

async function call(path, { method = 'GET', body, token, key, environment = 'test', status = 200, streamed = false } = {}) {
  const headers = { origin, 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (key) headers['x-countdown-key'] = key;
  const payload = JSON.stringify(body);
  if (payload && !streamed) headers['content-length'] = String(Buffer.byteLength(payload));
  const request = new Request(`${origin}/api/${path}`, { method, headers, body: payload });
  const response = await onRequest({ request, env: { DB: db, WAFFO_ENVIRONMENT: environment } });
  assert.match(response.headers.get('cache-control'), /no-store/);
  if (!status) return response.status;
  assert.equal(response.status, status, `${method} ${path} expected ${status}, got ${response.status}`);
  const result = await response.json();
  if (status >= 400) assert.deepEqual(Object.keys(result), ['error']);
  return result;
}

async function grant(id, environment) {
  const order = randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at)
      VALUES (?,?,'calendar_gold',?,799,'paid',?)`).bind(order, id, environment, new Date().toISOString()),
    db.prepare(`INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id)
      VALUES (?,'calendar_gold',?,?)`).bind(id, environment, order)
  ]);
}

async function calendar(length, mode = 'friends') {
  const body = { ownerName: 'Sam', ownerToken: owner, length, mode, theme: 'snowy', year, timezone };
  const { id } = await call('calendars', { method: 'POST', body });
  await grant(id, 'test');
  return `calendars/${id}`;
}

const send = (path, body, status, token = owner) => call(`${path}/countdown`, { method: 'POST', body, token, status });
const read = (key, status) => call('countdown', { key, status });
const revoke = (path, token = owner, status) => call(`${path}/countdown`, { method: 'DELETE', token, status });

try {
  for (const file of readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) {
    const sql = readFileSync(`migrations/${file}`, 'utf8');
    await db.batch(unstable_splitSqlQuery(sql).map(query => db.prepare(query)));
  }
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-13T04:59:59Z') });
  const short = await calendar(12), full = await calendar(24), story = await calendar(24, 'story');
  const gift = draft(12), large = draft(24);
  const shortId = short.split('/')[1];
  const setActive = active => db.prepare("UPDATE calendar_entitlements SET active=? WHERE calendar_id=? AND environment='test'").bind(active, shortId).run();
  assert.equal((await call(short, { token: owner })).hasCountdown, false);
  await send(short, gift, 403, null);
  await send(short, gift, 403, stranger);
  await send(story, large, 409);
  await call(`${short}/countdown`, { method: 'POST', body: gift, token: owner, environment: 'live', status: 403 });
  const oversized = { ...gift, extra: 'x'.repeat(65536) };
  await send(short, oversized, 413);
  await call(`${short}/countdown`, { method: 'POST', body: oversized, token: owner, streamed: true, status: 413 });
  await call(`${short}/notes`, { method: 'POST', body: { extra: 'x'.repeat(8192) }, status: 413 });
  await setActive(0);
  await send(short, gift, 403);
  await setActive(1);
  for (const invalid of [
    { key: 'bad' }, { to: '  ' }, { to: 'a'.repeat(41) }, { notes: large.notes }, { notes: null },
    ...['  ', '🎁'.repeat(201), 123].map(first => ({ notes: [first, ...gift.notes.slice(1)] }))
  ]) await send(short, { ...gift, ...invalid }, 400);
  await send(full, gift, 400);
  for (const result of await Promise.all([send(short, gift), send(short, gift)])) assert.deepEqual(result, { saved: true });
  await send(short, { ...gift, to: 'Different' }, 409);
  await send(short, draft(12), 409);
  await send(full, { ...large, key: gift.key }, 409);
  assert.equal(JSON.stringify(await db.prepare('SELECT * FROM personal_countdowns').all()).includes(gift.key), false);
  await read(undefined, 404);
  await read(randomUUID(), 404);
  await grant(shortId, 'prod');
  await call(`${short}/countdown`, { method: 'POST', body: gift, token: owner, environment: 'live', status: 409 });
  await call('countdown', { key: gift.key, environment: 'live', status: 404 });
  const expected = { from: 'Sam', to: 'Robin', year, timezone, gold: true, notes: Array(12).fill(null) };
  assert.deepEqual(await read(gift.key), expected);
  large.notes.fill('🎁'.repeat(200));
  const contenders = [large, { ...large, key: randomUUID() }];
  const race = await Promise.all(contenders.map(body => send(full, body, null)));
  assert.deepEqual([...race].sort(), [200, 409]);
  assert.equal((await call(full, { token: owner })).hasCountdown, true);
  assert.deepEqual((await read(contenders[race.indexOf(200)].key)).notes, [...large.notes.slice(0, 12), ...Array(12).fill(null)]);
  await read(contenders[race.indexOf(409)].key, 404);

  mock.timers.setTime(Date.parse('2026-12-13T05:00:00Z'));
  expected.notes[0] = gift.notes[0];
  assert.deepEqual(await read(gift.key), expected);
  const writerNote = door => ({ door, writerToken: stranger, sticker: '🎁', body: 'A friend note', authorName: 'Chris' });
  await call(`${short}/notes`, { method: 'POST', token: owner, body: writerNote(1), status: 403 });
  for (const door of [1, 2, 3, 4]) await call(`${short}/notes`, { method: 'POST', body: writerNote(door), status: door === 4 ? 409 : 200 });
  for (const token of [owner, stranger, undefined]) {
    const view = await call(short, { token });
    assert.equal(view.filledCount, 3);
    assert.equal(view.friendCount, 1);
    assert.equal(view.hasCountdown, token === owner ? true : undefined);
    assert(!JSON.stringify(view).includes('Private note'));
  }
  await revoke(short, stranger, 403);
  await revoke(short, gift.key, 403);
  await setActive(0);
  assert.deepEqual(await read(gift.key), { ...expected, gold: false });
  await send(short, gift, 403);
  assert.deepEqual(await revoke(short), { deleted: true });
  await read(gift.key, 404);
  assert.equal((await call(short, { token: owner })).hasCountdown, false);
  assert.equal((await db.prepare('SELECT content FROM personal_countdowns WHERE calendar_id=?').bind(shortId).first()).content, null);
  await setActive(1);
  await send(short, gift, 409);
  const replacement = draft(12);
  await send(short, replacement);
  await read(gift.key, 404);
  await db.prepare('UPDATE calendars SET deleting=1 WHERE id=?').bind(shortId).run();
  await read(replacement.key, 404);
  await send(short, replacement, 409);
  await db.prepare('UPDATE calendars SET deleting=0 WHERE id=?').bind(shortId).run();
  mock.timers.setTime(Date.parse('2026-12-25T05:00:00Z'));
  assert.deepEqual((await read(replacement.key)).notes, replacement.notes);
  await revoke(full);
  await send(full, draft(24), 409);
  await call(short, { method: 'DELETE', token: owner });
  await read(replacement.key, 404);
  assert.equal(await db.prepare('SELECT 1 FROM personal_countdowns WHERE calendar_id=?').bind(shortId).first(), null);
  console.log('PASS: personal countdown access, retries, withdrawal, calendar dates, refund behavior and independent friend notes');
} finally {
  mock.timers.reset();
  await proxy.dispose();
}
