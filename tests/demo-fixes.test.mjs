// Minimal regression assertions for the playthrough fixes
// (docs/shipsite/changes/demo-playthrough-report.md, problems P2-1 … P3-5).
//
// Run standalone: node tests/demo-fixes.test.mjs — no dev server, no database, no browser.
// - Behavioral assertions exercise functions/_lib/demo-data.js, the isolated demo backend.
// - Source assertions pin the UI gates in public/app.js and public/demo.js that a unit test
//   cannot click; real-browser coverage stays in tests/demo-playthrough.cjs (steps R3/D3/D5).
//
// functions/*.js are ESM for Wrangler but would parse as CommonJS under plain Node
// (package.json has no "type" field), so the fixture module is imported through a
// temporary .mjs copy of the same source.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');

const appSource = read('public/app.js');
const demoSource = read('public/demo.js');

const tempModule = join(tmpdir(), `demo-data-regression-${process.pid}-${Date.now()}.mjs`);
writeFileSync(tempModule, readFileSync(join(root, 'functions/_lib/demo-data.js'), 'utf8'));
const demoData = await import(pathToFileURL(tempModule).href);
unlinkSync(tempModule);

const { DEMO_TIMEZONE, demoCalendarView, demoSeasonEnded, demoToday, demoWrite, resetDemoState } = demoData;

const WRITER = 'regression-writer-token-0123456789abcdef';

let passed = 0;
function check(name, body) {
  try {
    body();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (error) {
    console.error(`FAIL: ${name}`);
    throw error;
  }
}

try {
  // ---- P2-1 · real link: the sidebar stops the fourth note before the form opens. ----
  check('P2-1: the friend button shows the (N/3) door counter and the placed state', () => {
    assert.match(appSource, /Leave a note \(\$\{mineCount\+1\}\/3\)/);
    assert.match(appSource, /'My three notes are placed'/);
  });

  check('P2-1: #fill-next blocks the cap before the form opens, with the API 409 wording', () => {
    const start = appSource.indexOf("document.querySelector('#fill-next')");
    assert.ok(start >= 0, 'fill-next handler exists');
    const handler = appSource.slice(start, start + 900);
    const capToast = handler.indexOf('already filled three doors');
    const emptyLookup = handler.indexOf('nextEmptyDoor()');
    assert.ok(capToast >= 0, 'cap toast present in the handler');
    assert.ok(emptyLookup >= 0, 'empty-door lookup present in the handler');
    assert.ok(capToast < emptyLookup, 'the cap check must run before the note form opens');
    const apiMessage = read('functions/api/[[path]].js').match(/fail\("([^"]*three doors[^"]*)"/)?.[1];
    assert.ok(apiMessage, 'API three-door 409 message found');
    assert.ok(handler.includes(apiMessage), 'UI toast matches the API 409 message exactly');
  });

  check('P2-1: the sidebar says how many of the three doors a friend has left', () => {
    assert.match(appSource, /Up to 3 gifts per friend · \$\{3-mineCount\} left for you/);
  });

  // ---- P2-2 · demo link: friends can fill any empty door, future days included. ----
  check('P2-2: the demo note form opens for a friend on a door whose day has not arrived', () => {
    assert.doesNotMatch(demoSource, /if \(!door\.unlocked\) return showToast/);
    assert.match(demoSource, /if \(!door\.unlocked && calendar\.owner\) return showToast/);
  });

  check('P2-2: the demo API accepts a friend note behind a still-locked future door', () => {
    resetDemoState();
    const before = demoCalendarView({ writerToken: WRITER, clock: 3 });
    const futureEmpty = before.doors.find((door) => !door.filled && !door.unlocked);
    assert.ok(futureEmpty, 'fixture has an empty door beyond the simulated day');
    const result = demoWrite('notes', { door: futureEmpty.number, sticker: '⭐', body: 'A regression note for a future door', authorName: 'Tester', anonymous: false, promise: '' }, { writerToken: WRITER, clock: 3 });
    assert.equal(result.status, 200);
    const mine = demoCalendarView({ writerToken: WRITER, clock: 3 }).doors.find((door) => door.number === futureEmpty.number);
    assert.equal(mine.mine, true);
    assert.equal(mine.note?.body, 'A regression note for a future door');
  });

  check('P2-2: the example fixture always keeps at least three doors empty for visitors', () => {
    resetDemoState();
    const empty = demoCalendarView({}).doors.filter((door) => !door.filled).length;
    assert.ok(empty >= 3, `expected at least 3 empty doors, found ${empty}`);
  });

  check('P2-2: the /demo banner no longer promises a fully filled sample', () => {
    assert.match(demoSource, /banner\.textContent\.includes\('fully filled'\)/);
    assert.match(demoSource, /A sample with pretend friends/);
  });

  // ---- P3-3 · the example discloses that sample notes are temporary. ----
  check('P3-3: the example notice says sample notes are not stored long-term', () => {
    assert.match(demoCalendarView({}).demoNotice, /not stored long-term/);
  });

  // ---- P3-4 · the December unlock rule and the time zones it runs on. ----
  check('P3-4: past example days unlock immediately, future days stay hidden', () => {
    const day3 = demoCalendarView({ clock: 3 });
    assert.equal(day3.doors.find((door) => door.number === 3).unlocked, true);
    assert.equal(day3.doors.find((door) => door.number === 4).unlocked, false);
    const day4 = demoCalendarView({ clock: 4 });
    assert.equal(day4.doors.find((door) => door.number === 4).unlocked, true);
    assert.equal(day4.doors.find((door) => door.number === 5).unlocked, false);
  });

  check('P3-4: the example review opens only after December 24', () => {
    assert.equal(demoSeasonEnded(demoToday(24)), false);
    assert.equal(demoSeasonEnded(demoToday(25)), true);
    assert.equal(demoSeasonEnded(demoToday(28)), true);
  });

  check('P3-4: without the example clock, "today" follows the example maker’s time zone', () => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: DEMO_TIMEZONE, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
    const today = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    const exampleToday = demoToday(null);
    assert.deepEqual(
      { year: exampleToday.year, month: exampleToday.month, day: exampleToday.day },
      { year: today.year, month: today.month, day: today.day },
    );
  });

  check('P3-4: the real calendar keeps unlocking on its saved IANA time zone', () => {
    assert.match(read('functions/api/[[path]].js'), /currentDate\(calendar\.timezone\)/);
  });

  // ---- Door limit · the example API keeps rejecting a friend's fourth note. ----
  check('door limit: a fourth example note is rejected with the shared 409 wording', () => {
    resetDemoState();
    const context = { writerToken: WRITER, clock: 12 };
    for (const door of [1, 2, 4]) {
      const result = demoWrite('notes', { door, sticker: '🍪', body: `Regression note ${door}`, authorName: 'Tester', anonymous: false, promise: '' }, context);
      assert.equal(result.status, 200, `door ${door}`);
    }
    const fourth = demoWrite('notes', { door: 5, sticker: '🍪', body: 'Regression note 5', authorName: 'Tester', anonymous: false, promise: '' }, context);
    assert.equal(fourth.status, 409);
    assert.match(fourth.body.error, /three doors/);
  });

  // ---- P3-5 · promise confirmations round-trip through the demo contract. ----
  check('P3-5: both sides confirm a seeded promise and earn the promise stamp', () => {
    resetDemoState();
    const ownerConfirm = demoWrite('promise-confirm', { role: 'owner', noteId: 'demo-note-0002' }, { owner: true, writerToken: '', clock: 26 });
    assert.equal(ownerConfirm.status, 200);
    assert.equal(ownerConfirm.body.ownerConfirmed, true);
    assert.equal(ownerConfirm.body.collection.medals, 2);
    const writerToken = `demo-writer-02-${'f'.repeat(24)}`;
    const writerConfirm = demoWrite('promise-confirm', { role: 'writer', noteId: 'demo-note-0002' }, { owner: false, writerToken, clock: 26 });
    assert.equal(writerConfirm.status, 200);
    assert.equal(writerConfirm.body.writerConfirmed, true);
    assert.equal(writerConfirm.body.collection.medals, 1);
    assert.equal(demoCalendarView({ owner: true, clock: 26 }).collection.medals, 2);
  });

  // ---- Isolation · the fixes must not blur the demo / real boundary. ----
  check('isolation: the demo backend keeps zero database access', () => {
    assert.doesNotMatch(read('functions/_lib/demo-data.js'), /\.prepare\(|SELECT |INSERT |UPDATE |env\./);
  });

  check('isolation: the example page fetches only its rewritten /api/demo path', () => {
    assert.match(demoSource, /join\('demo\/calendar'\)/);
    const calls = demoSource.match(/fetch\((`[^`]*`|'[^']*'|"[^"]*")/g) || [];
    assert.ok(calls.length >= 1, 'demo page issues fetch calls');
    for (const call of calls) assert.ok(call.includes('demoPath'), `unexpected fetch target: ${call}`);
  });

  check('isolation: demo responses stay marked noindex and example-only', () => {
    const route = read('functions/api/demo/[[path]].js');
    assert.match(route, /'x-robots-tag': 'noindex'/);
    assert.match(route, /'x-demo-calendar': 'example-fixture'/);
  });

  console.log(`PASS: demo fixes — ${passed} regression assertions hold (P2-1, P2-2, P3-3, P3-4, P3-5, door limit, isolation).`);
} finally {
  resetDemoState();
}
