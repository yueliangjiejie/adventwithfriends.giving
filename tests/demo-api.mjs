import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// Demo calendar isolation + contract test. Same harness as tests/api-integration.mjs:
// run against `npm run dev` (wrangler pages dev on :8788) or set TEST_URL.
// Usage: node tests/demo-api.mjs
const base = process.env.TEST_URL || 'http://localhost:8788';
const demoOwner = 'demo-owner-token-example-0123456789abcdef';
const demoId = 'dec0de51a2b3c4d5';
const fixtureWriter = 'demo-writer-01-ffffffffffffffffffffffff';
const demoWriter = () => `demo-writer-test-${randomBytes(16).toString('hex')}`;
const secret = () => randomBytes(32).toString('hex');

async function call(path, method = 'GET', data, headers = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...headers, ...(data ? { 'content-type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, headers: response.headers, body };
}
const demo = (path, method, data, headers = {}, clock) =>
  call(`/api/demo${path}${clock ? `?demoClock=${clock}` : ''}`, method, data, headers);

try {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'America/New_York' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const now = { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
  const demoYear = now.month === 12 && now.day >= 25 ? now.year + 1 : now.year;
  const realUnlocked = (door) => now.year > demoYear || (now.year === demoYear && now.month === 12 && now.day >= door);

  // 1) Read contract: pre-filled example, demo markers, cache + noindex headers.
  const root = await demo('/calendar');
  assert.equal(root.status, 200, JSON.stringify(root.body));
  assert.ok(root.headers.get('x-demo-calendar'), 'demo responses must identify themselves');
  assert.equal(root.headers.get('x-robots-tag'), 'noindex');
  assert.match(root.headers.get('cache-control') || '', /max-age|no-store/);
  assert.equal(root.body.demo, true);
  assert.equal(root.body.id, demoId);
  assert.equal(root.body.doors.length, 24);
  assert.ok(root.body.filledCount >= 3, 'sample friends must have filled doors');
  assert.ok(root.body.friendCount >= 3);
  assert.equal(root.body.collection.medals, 0);
  assert.equal(typeof root.body.review, 'boolean');
  assert.ok(root.body.demoReview.sampleOnly);
  assert.ok(root.body.demoReview.notes.length >= 3);
  assert.ok(root.body.demoReview.poster);
  assert.equal(root.body.doors.filter((d) => d.unlocked).length, Array.from({ length: 24 }, (_, i) => i + 1).filter(realUnlocked).length, 'unlock rule must match the real December rule');
  assert.ok(!JSON.stringify(root.body).includes('cinnamon smell'), 'public example view must hide note bodies');

  // 2) Maker view with the sample clock fast-forwarded to December 26.
  const ownerHeaders = { authorization: `Bearer ${demoOwner}` };
  const ownerView = await demo('/calendar', 'GET', null, ownerHeaders, 26);
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.owner, true);
  assert.equal(ownerView.body.review, true);
  assert.ok(ownerView.body.doors.every((d) => d.unlocked));
  assert.ok(ownerView.body.collection.medals >= 1);
  const door3 = ownerView.body.doors[2];
  assert.ok(door3.filled && door3.note);
  assert.ok(door3.note.body.includes('cinnamon'));
  assert.equal(door3.note.reaction, '❤️');
  assert.ok(door3.note.ownerConfirmed && door3.note.writerConfirmed);
  assert.ok(ownerView.body.doors[11].note.ownerConfirmed && !ownerView.body.doors[11].note.writerConfirmed);
  assert.ok(ownerView.body.doors[17].note.anonymous);
  assert.ok(ownerView.body.opened.includes(3) && ownerView.body.opened.includes(12));
  assert.ok(ownerView.body.fortunes.length >= 2);
  const mine = await demo('/calendar', 'GET', null, { 'x-writer-token': fixtureWriter }, 26);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.doors[2].mine, true);
  assert.ok(mine.body.doors[2].note);
  assert.equal(mine.headers.get('cache-control'), 'no-store');

  // 3) Simulated write paths: owner gating, three-door limit, promises, review.
  const free = ownerView.body.doors.filter((d) => d.unlocked && !d.filled).map((d) => d.number);
  assert.ok(free.length >= 3, 'the example must keep doors free for visitors');
  const [d1, d2, d3] = free;
  const d4 = ownerView.body.doors.find((d) => d.unlocked).number;
  assert.equal((await demo('/calendar/open', 'POST', { door: d1 }, {}, 26)).status, 403);
  assert.equal((await demo('/calendar/open', 'POST', { door: d1 }, ownerHeaders, 26)).status, 200);
  const writer = demoWriter();
  const writerHeaders = { 'x-writer-token': writer };
  const note = { sticker: '⭐', promise: 'Stargazing after the winter market', writerToken: writer, authorName: 'Tester' };
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d1, body: 'x' }, ownerHeaders, 26)).status, 403);
  const created = await demo('/calendar/notes', 'POST', { ...note, door: d1, body: 'Testing the example flow end to end.' }, {}, 26);
  assert.equal(created.status, 200);
  assert.ok(created.body.id.startsWith('demo-note-'));
  assert.ok(created.headers.get('x-demo-calendar'));
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d1, body: 'x', writerToken: demoWriter(), authorName: 'B' }, {}, 26)).status, 409);
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d2, body: 'x', sticker: '🤔' }, {}, 26)).status, 400);
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d2, body: 'x'.repeat(201) }, {}, 26)).status, 400);
  const second = await demo('/calendar/notes', 'POST', { ...note, door: d2, body: 'Second sample note.' }, {}, 26);
  assert.equal(second.status, 200);
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d3, body: 'Third sample note.' }, {}, 26)).status, 200);
  assert.equal((await demo('/calendar/notes', 'POST', { ...note, door: d4, body: 'One door too many.' }, {}, 26)).status, 409, 'friend limit of three doors must hold in the example');
  const note1 = created.body.id;
  const note2 = second.body.id;
  assert.equal((await demo('/calendar/reaction', 'POST', { noteId: note1, reaction: '❤️' }, {}, 26)).status, 403);
  assert.equal((await demo('/calendar/reaction', 'POST', { noteId: note1, reaction: '🤔' }, ownerHeaders, 26)).status, 400);
  assert.equal((await demo('/calendar/reaction', 'POST', { noteId: note1, reaction: '❤️' }, ownerHeaders, 26)).status, 200);
  assert.equal((await demo('/calendar/promise-confirm', 'POST', { noteId: note1, role: 'owner' }, writerHeaders, 26)).status, 403);
  assert.equal((await demo('/calendar/promise-confirm', 'POST', { noteId: note1, role: 'writer' }, writerHeaders, 26)).status, 200);
  const confirmed = await demo('/calendar/promise-confirm', 'POST', { noteId: note1, role: 'owner' }, ownerHeaders, 26);
  assert.equal(confirmed.status, 200);
  assert.ok(confirmed.body.ownerConfirmed && confirmed.body.writerConfirmed);
  const medalsBefore = ownerView.body.collection.medals;
  if (medalsBefore < 3) assert.equal((await demo('/calendar/craft-badge', 'POST', {}, ownerHeaders, 26)).status, 409);
  assert.equal((await demo('/calendar/promise-confirm', 'POST', { noteId: note2, role: 'writer' }, writerHeaders, 26)).status, 200);
  assert.equal((await demo('/calendar/promise-confirm', 'POST', { noteId: note2, role: 'owner' }, ownerHeaders, 26)).status, 200);
  const badge = await demo('/calendar/craft-badge', 'POST', {}, ownerHeaders, 26);
  assert.equal(badge.status, 200);
  assert.equal(badge.body.gold, true);
  assert.ok(badge.body.medals >= 3);
  const fortune = await demo('/calendar/fortune', 'POST', { door: d1 }, ownerHeaders, 26);
  assert.equal(fortune.status, 200);
  assert.equal(fortune.body.fortuneIndex, (await demo('/calendar/fortune', 'POST', { door: d1 }, ownerHeaders, 26)).body.fortuneIndex);
  assert.equal((await demo('/calendar/review', 'GET', null, {}, 26)).status, 403);
  assert.equal((await demo('/calendar/review', 'GET', null, ownerHeaders, 10)).status, 409);
  const review = await demo('/calendar/review', 'GET', null, ownerHeaders, 26);
  assert.equal(review.status, 200);
  assert.ok(review.body.notes.length >= 4);
  assert.ok(review.body.notes.some((n) => n.door === d1 && n.body));
  assert.ok(review.body.poster);

  // 4) Isolation: nothing above may exist in D1 or touch real calendars.
  assert.equal((await call(`/api/calendars/${demoId}`)).status, 404);
  const realOwner = secret();
  const real = await call('/api/calendars', 'POST', { ownerName: 'Isolation Check', theme: 'snowy', year: demoYear, timezone: 'America/New_York', ownerToken: realOwner, ownerPassword: 'isolation-password' });
  assert.equal(real.status, 200, JSON.stringify(real.body));
  const realId = real.body.id;
  const realView = await call(`/api/calendars/${realId}`, 'GET', null, { authorization: `Bearer ${realOwner}` });
  assert.equal(realView.body.filledCount, 0);
  assert.ok(realView.body.doors.every((d) => !d.filled && d.note === null), 'demo writes must never leak into real calendars');
  assert.equal((await call('/api/notes/report', 'POST', { noteId: note1, reason: 'other', reporterToken: secret() })).status, 404);
  assert.equal((await call(`/api/notes/${note1}`, 'GET', null, { 'x-writer-token': writer })).status, 403);
  assert.equal((await call(`/api/calendars/${demoId}/notes`, 'POST', { door: 1, sticker: '⭐', body: 'x', writerToken: secret(), authorName: 'X' })).status, 404);
  assert.equal((await call(`/api/calendars/${demoId}`, 'DELETE', null, { authorization: `Bearer ${demoOwner}` })).status, 404);
  assert.equal((await call(`/api/calendars/${realId}`, 'DELETE', null, { authorization: `Bearer ${realOwner}` })).status, 200);
  assert.equal((await call(`/api/calendars/${realId}`)).status, 404);

  // 5) /demo page: noindex meta and never listed for crawlers.
  const page = await fetch(`${base}/demo`);
  assert.equal(page.status, 200);
  assert.ok((page.headers.get('content-type') || '').includes('text/html'));
  const html = await page.text();
  assert.ok(html.includes('<meta name="robots" content="noindex">'), '/demo must carry a noindex meta');
  for (const path of ['/robots.txt', '/sitemap.xml']) {
    const res = await fetch(`${base}${path}`);
    if (res.status === 200) assert.ok(!(await res.text()).includes('/demo'), `${path} must not allow-list the example page`);
  }
  console.log('PASS: demo calendar contract, timed unlock, simulated friend/maker flow, review sample, demo/D1 isolation and noindex page.');
} catch (error) {
  console.error(error);
  process.exit(1);
}
