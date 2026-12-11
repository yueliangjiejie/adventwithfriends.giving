import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Demo-calendar contract + isolation checks. Runs standalone against the same
// dev server as tests/api-integration.mjs: TEST_URL=http://localhost:8788 node tests/demo-api.mjs
const base = process.env.TEST_URL || 'http://localhost:8788';

async function call(path, method = 'GET', data, headers = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...headers, ...(data ? { 'content-type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, headers: response.headers, body };
}

function assertDemoHeaders(response) {
  assert.equal(response.headers.get('x-demo-calendar'), 'fixture-memory', 'demo responses must identify the in-memory fixture');
  assert.match(response.headers.get('cache-control') || '', /no-store/);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
}

try {
  // Always start from the pristine fixture so repeated runs are deterministic.
  await call('/api/demo/reset', 'POST', {});

  const view = await call('/api/demo/calendar');
  assert.equal(view.status, 200);
  assertDemoHeaders(view);
  const c = view.body;
  assert.equal(c.demo, true);
  assert.equal(c.doors.length, 24);
  assert.equal(c.filledCount, 8);
  assert.equal(c.friendCount, 5);
  assert.deepEqual(c.doors.filter(door => door.unlocked).map(door => door.number), Array.from({ length: 12 }, (_, i) => i + 1), 'only demo-past doors may be unlocked');
  assert.equal(c.doors[16].filled, true);
  assert.equal(c.doors[16].note, null, 'a filled future door must keep its note hidden');
  assert.equal(c.doors[20].filled, true);
  assert(c.doors[0].note, 'unlocked doors expose their preset note to the demo maker');
  assert.equal(c.doors[0].note.promise, 'Cocoa after the tree lighting');
  assert.equal(c.collection.medals, 1);
  assert.equal(c.review.notes.length, c.filledCount, 'review data must cover every preset note');
  assert.equal(c.review.open, false, 'review stays a labelled preview until December 25');
  assert(!JSON.stringify(c).includes('writerToken'), 'fixture writer tokens must never be exposed');
  assert(!JSON.stringify(c).includes('ownerToken'));
  assert.equal(c.doors.filter(door => door.mine).length, 0);

  const mine = await call('/api/demo/calendar', 'GET', null, { 'x-writer-token': 'demo-writer-mia-000000000000000000000000' });
  assert.equal(mine.body.doors.filter(door => door.mine).length, 3, 'a fixture writer recognizes its own three doors');
  assert.equal(mine.body.myFilledCount, 3);

  const root = await call('/api/demo');
  assert.equal(root.status, 200);
  assert.equal(root.body.id, c.id);

  // Isolation from real calendars: real ids are 16 hex chars, the demo id is
  // not, and demo content only ever lives in the in-memory fixture.
  const real = await call(`/api/calendars/${c.id}`);
  assert.notEqual(real.headers.get('x-demo-calendar'), 'fixture-memory');
  assert([404, 503].includes(real.status), `demo id must not resolve as a real calendar (got ${real.status})`);
  assert(!JSON.stringify(real.body ?? {}).includes('tree lighting'));

  // Simulated writes: daily door opening.
  const opened = await call('/api/demo/open', 'POST', { door: 2 });
  assertDemoHeaders(opened);
  assert.equal(opened.body.opened, true);
  assert.equal((await call('/api/demo/open', 'POST', { door: 13 })).status, 409, 'future doors stay locked');

  // Simulated writes: friends fill doors (max three per writer, one per door).
  const writer = randomUUID().replaceAll('-', '');
  const first = await call('/api/demo/notes', 'POST', { door: 4, writerToken: writer, sticker: '☕', body: 'Demo note from the isolation test.', authorName: 'Tester' });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { id: 'demo-note-4', door: 4 });
  assert.equal((await call('/api/demo/notes', 'POST', { door: 4, writerToken: writer, sticker: '☕', body: 'Again.', authorName: 'Tester' })).status, 409, 'occupied doors reject a second note');
  await call('/api/demo/notes', 'POST', { door: 6, writerToken: writer, sticker: '⭐', body: 'Second demo note.', authorName: 'Tester' });
  await call('/api/demo/notes', 'POST', { door: 8, writerToken: writer, sticker: '🍪', body: 'Third demo note.', authorName: 'Tester' });
  assert.equal((await call('/api/demo/notes', 'POST', { door: 10, writerToken: writer, sticker: '⭐', body: 'Fourth.', authorName: 'Tester' })).status, 409, 'friends may fill at most three doors');
  const futureWriter = randomUUID().replaceAll('-', '');
  assert.equal((await call('/api/demo/notes', 'POST', { door: 14, writerToken: futureWriter, sticker: '⭐', body: 'Hidden until its day.', authorName: 'Future friend' })).status, 200, 'friends may hide notes behind future doors');
  assert.equal((await call('/api/demo/notes', 'POST', { door: 11, writerToken: writer, sticker: '⭐', body: '', authorName: 'Tester' })).status, 400);

  // Simulated writes: reactions and owner replies on opened notes.
  await call('/api/demo/open', 'POST', { door: 4 });
  assert.equal((await call('/api/demo/reaction', 'POST', { noteId: 'demo-note-4', reaction: '❤️' })).body.reaction, '❤️');
  assert.equal((await call('/api/demo/reaction', 'POST', { noteId: 'demo-note-4', reaction: '🎉' })).status, 400);
  assert.equal((await call('/api/demo/reply', 'POST', { noteId: 'demo-note-4', reply: 'Thanks for testing the demo!' })).body.ownerReply, 'Thanks for testing the demo!');
  assert.equal((await call('/api/demo/reply', 'POST', { noteId: 'demo-note-4', reply: 'x'.repeat(121) })).status, 400);
  assert.equal((await call('/api/demo/promise-confirm', 'POST', { noteId: 'demo-note-4', role: 'owner' })).status, 409, 'notes without a promise cannot confirm');

  // Simulated writes: shared promises seal both sides, then craft the badge.
  const sealed3 = await call('/api/demo/promise-confirm', 'POST', { noteId: 'demo-note-3', role: 'writer' });
  assert.equal(sealed3.body.writerConfirmed, true);
  assert.equal(sealed3.body.collection.medals, 2);
  const sealed7 = await call('/api/demo/promise-confirm', 'POST', { noteId: 'demo-note-7', role: 'writer' });
  assert.equal(sealed7.body.collection.medals, 3);
  assert.equal((await call('/api/demo/craft-badge', 'POST', {})).body.gold, true);
  assert.deepEqual(await call('/api/demo/fortune', 'POST', { door: 1 }).then(r => r.body), { door: 1, fortuneIndex: 18 });
  const randomWish = await call('/api/demo/fortune', 'POST', { door: 2 });
  assert(Number.isInteger(randomWish.body.fortuneIndex) && randomWish.body.fortuneIndex >= 0 && randomWish.body.fortuneIndex <= 23);
  assert.equal((await call('/api/demo/nope', 'POST', {})).status, 404);

  // Everything above stayed in memory: reset restores the pristine fixture.
  await call('/api/demo/reset', 'POST', {});
  const after = await call('/api/demo/calendar');
  assert.equal(after.body.filledCount, 8);
  assert.equal(after.body.collection.medals, 1);
  assert.equal(after.body.collection.gold, false);
  assert.equal(after.body.opened.length, 12);

  // The /demo page ships the noindex robots meta and is visibly marked as sample data.
  const page = await fetch(`${base}/demo`);
  assert.equal(page.status, 200);
  const html = (await page.text()).toLowerCase();
  assert(html.includes('name="robots" content="noindex"'), '/demo must send a noindex robots meta');
  assert(html.includes('示例'), 'the demo page must be visibly marked as sample data');
  const robots = await fetch(`${base}/robots.txt`);
  if (robots.ok) {
    const text = await robots.text();
    assert(!/allow:\s*\/demo/im.test(text), '/demo must not be allowed in robots.txt by this change');
  }

  console.log('PASS: demo calendar fixture contract, simulated in-memory writes, real-D1 isolation and the noindex /demo page.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
