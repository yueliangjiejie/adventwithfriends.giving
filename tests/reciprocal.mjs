import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mock } from 'node:test';
import { getPlatformProxy, unstable_splitSqlQuery } from 'wrangler';
import { onRequest } from '../functions/api/[[path]].js';

const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', envFiles: ['/dev/null'], persist: false, remoteBindings: false });
const db = proxy.env.DB;
const secret = () => randomBytes(32).toString('hex');
const sourceOwner = secret(), targetOwner = secret(), friend = secret(), maker = secret(), other = secret();
const origin = 'https://calendar.example';
async function call(path, { token, writer, data, method = data ? 'POST' : 'GET', status = 200 } = {}) {
  const headers = { origin, 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  if (writer) headers['x-writer-token'] = writer;
  const request = new Request(origin + '/api/' + path, { method, headers, body: JSON.stringify(data) });
  const response = await onRequest({ request, env: { DB: db, WAFFO_ENVIRONMENT: 'test' } });
  assert.match(response.headers.get('cache-control'), /no-store/);
  if (!status) return response.status;
  assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status);
  return response.json();
}
async function create(ownerToken, writer, length = 24, mode = 'friends') {
  return (await call('calendars', { writer, data: { ownerToken, ownerName: 'Sam', year: 2026, timezone: 'UTC', theme: 'snowy', mode, length } })).id;
}
const leave = (id, door, writer, anonymous = false, status) => call('calendars/' + id + '/notes', {
  writer, data: { writerToken: writer, door, authorName: 'Robin', anonymous, body: 'A little light', sticker: '🎁' }, status
});
const open = (id, door, token, writer) => call('calendars/' + id + '/open', { writer, token, data: { door } });
const link = (id, data, token, status, writer = friend) => call('notes/' + id + '/reciprocal', { token, writer, data, status });
const send = (id, data, status, token = sourceOwner, writer = maker) => call('notes/' + id + '/return', { token, writer, data, status });
const readOwn = id => call('notes/' + id, { writer: friend });
const count = async table => (await db.prepare('SELECT COUNT(*) AS n FROM ' + table).first()).n;

try {
  for (const file of readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) {
    await db.batch(unstable_splitSqlQuery(readFileSync('migrations/' + file, 'utf8')).map(sql => db.prepare(sql)));
  }
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T23:59:59Z') });
  const source = await create(sourceOwner, maker), existing = await create(targetOwner, friend, 12);
  const story = await create(targetOwner, friend, 24, 'story');
  const view = (id, token, writer) => call('calendars/' + id, { token, writer });
  assert.equal((await view(existing)).todayDoor, null);
  mock.timers.setTime(Date.parse('2026-12-13T00:00:00Z'));
  assert.equal((await view(existing)).todayDoor, 1);
  assert.equal((await view(source)).todayDoor, 13);
  const { id } = await leave(source, 1, friend);
  const anon = await leave(source, 2, friend, true);
  const another = await leave(source, 24, friend);
  const choice = { consentId: randomUUID(), calendarId: existing };
  await link(anon.id, choice, targetOwner, 403);
  await link(id, { ...choice, consentId: [choice.consentId] }, targetOwner, 400);
  await link(id, choice, other, 403);
  await link(id, choice, targetOwner, 403, other);
  await link(id, { ...choice, calendarId: source }, sourceOwner, 409);
  await link(id, { ...choice, calendarId: story }, targetOwner, 409);
  assert.equal(await count('reciprocal_links'), 0);

  const newOwner = secret(), start = { consentId: randomUUID(), timezone: 'UTC', ownerPassword: 'private-recovery' };
  const before = await count('calendars');
  const [a, b] = await Promise.all([link(another.id, start, newOwner), link(another.id, start, newOwner)]);
  assert.equal(a.calendarId, b.calendarId);
  assert.equal(await count('calendars'), before + 1);
  const own = await view(a.calendarId, newOwner);
  assert.equal(own.ownerName, 'Robin');
  assert(own.owner && own.recoveryAvailable);
  await send(another.id, undefined, 403);
  assert.equal((await view(source, sourceOwner)).doors[23].note, null);
  await link(id, choice, targetOwner);
  await link(id, { ...choice, consentId: randomUUID() }, targetOwner, 409);
  for (const response of [await view(source), await view(source, sourceOwner), await view(source, null, other)]) {
    assert(!JSON.stringify(response).includes(existing));
    assert(!JSON.stringify(response).includes(choice.consentId));
  }
  assert.equal((await readOwn(id)).reciprocal.calendarId, existing);
  await send(id, undefined, 403);
  await open(source, 1, sourceOwner, maker);
  await send(id, undefined, 403, other);
  await send(id, undefined, 403, sourceOwner, friend);
  const options = await send(id);
  assert(options.available && options.doors.length === 12);
  assert.equal(options.doors[0], 2);
  assert(!JSON.stringify(options).includes(existing));
  const form = { consentId: options.consentId, body: 'Back to you', authorName: 'Sam', sticker: '⭐', door: 1 };
  const unlink = writer => call('notes/' + id + '/reciprocal', { writer, method: 'DELETE', data: { consentId: choice.consentId }, status: writer === friend ? 200 : 403 });
  await unlink(other);
  await unlink(friend);
  await unlink(friend);
  assert.equal((await send(id)).available, false);
  await send(id, form, 409);
  await link(id, choice, targetOwner, 409);
  choice.consentId = randomUUID();
  await link(id, choice, targetOwner);
  await send(id, form, 409);
  form.consentId = choice.consentId;
  for (const invalid of [{ body: ' ' }, { authorName: '' }, { door: 13 }, { body: '🎁'.repeat(201) }, { anonymous: true }]) {
    await send(id, { ...form, ...invalid }, 400);
  }
  await open(existing, 1, targetOwner, friend);
  const sent = await Promise.all([send(id, form), send(id, form)]);
  assert(sent.every(result => result.sent));
  assert.equal(sent.filter(result => result.reward).length, 1);
  await send(id, { ...form, body: 'Not the same note' }, 409);
  const received = await view(existing, targetOwner, friend);
  assert.equal(received.filledCount, 1);
  assert.deepEqual(received.opened, []);
  assert.equal(received.doors[0].note.body, form.body);
  assert(received.doors[0].returnGift);
  assert(!('returnGift' in (await view(existing)).doors[0]));
  assert.equal((await readOwn(id)).reciprocal.unread, true);
  await open(existing, 1, targetOwner, friend);
  assert.equal((await readOwn(id)).reciprocal.unread, false);
  await leave(existing, 2, maker);
  await leave(existing, 3, maker);
  await leave(existing, 4, maker, false, 409);
  const extra = await leave(source, 3, other);
  const invitation = { calendarId: existing, consentId: randomUUID() };
  await link(extra.id, invitation, targetOwner, 200, other);
  await open(source, 3, sourceOwner, maker);
  assert.equal((await send(extra.id)).available, false);
  await send(extra.id, { ...form, door: 4, consentId: invitation.consentId }, 409);
  assert.equal((await view(existing)).filledCount, 3);

  const reply = text => call('calendars/' + source + '/reply', { token: sourceOwner, data: { noteId: id, reply: text } });
  const mark = (version, writer = friend, status) => call('notes/' + id + '/read', { writer, data: { version }, status });
  await reply('Thank you');
  const first = await readOwn(id);
  assert(first.replyUnread);
  await mark(first.replyVersion, other, 403);
  await reply('Thank you again');
  assert.equal((await mark(first.replyVersion)).read, false);
  const latest = (await view(source, null, friend)).doors[0].note;
  assert(latest.replyUnread);
  assert.equal((await mark(latest.replyVersion)).read, true);
  assert.equal((await mark(latest.replyVersion)).read, false);
  await reply('Thank you again');
  assert.equal((await readOwn(id)).replyUnread, false);
  await unlink(friend);
  assert(!(await readOwn(id)).reciprocal);
  assert.equal((await view(existing, targetOwner)).doors[0].note.body, form.body);
  mock.timers.setTime(Date.parse('2026-12-25T00:00:00Z'));
  assert.equal((await view(source)).todayDoor, null);
  await link(id, { ...choice, consentId: randomUUID() }, targetOwner, 409);
  await call('calendars/' + source, { method: 'DELETE', token: sourceOwner });
  assert.equal(await count('reciprocal_links'), 0);
  const next = await call('calendars', { writer: maker, data: { ownerToken: sourceOwner, ownerName: 'Sam', year: 2027, timezone: 'UTC', theme: 'snowy' } });
  const early = await leave(next.id, 1, friend);
  const earlyLink = await link(early.id, { ...start, consentId: randomUUID() }, secret());
  assert.equal((await view(earlyLink.calendarId)).year, 2027);
  console.log('PASS: voluntary reciprocal calendars, private owner-only return gifts, revocation, retries, read receipts and shared 3-note limit');
} finally {
  mock.timers.reset();
  await proxy.dispose();
}
