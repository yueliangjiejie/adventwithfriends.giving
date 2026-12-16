const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { getPlatformProxy } = require('wrangler');

const base = process.env.TEST_URL || 'http://localhost:8788';
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/, 'Use a disposable local D1 server');
const secret = () => randomBytes(32).toString('hex');
const ownerToken = secret(), writerToken = secret(), order = randomUUID();
const ownerHeaders = { authorization: 'Bearer ' + ownerToken };
const privateName = 'HiddenSignature';
const playlistUrl = 'https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV';
const reply = 'I kept your little paper star. It still sits in my window, and it makes me think of you every morning.';
const notes = [
  { door: 1, sticker: '⭐', authorName: privateName, anonymous: true, playlistUrl, body: 'Our first snow arrived before breakfast.' },
  { door: 4, sticker: '☕', authorName: 'River & Sky', body: 'I remember our walk home.\nThe windows were glowing and the street was quiet.', promise: 'Hot chocolate together next December.' },
  { door: 12, sticker: '🎁', authorName: 'Jamie', body: 'I still keep the paper snowflake you cut out of a wish list. Every December I tape it to the kitchen window, right where the morning sun can find it. I hope we can make another one together next year.' }
];

async function api(path, data, headers = {}, expected = 200) {
  const response = await fetch(base + '/api/' + path, {
    method: data ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers },
    body: data ? JSON.stringify(data) : undefined, redirect: 'error'
  });
  assert.equal(response.status, expected, path + ' returned ' + response.status);
  return response.json();
}

function checkPdf(pdf, calendarId) {
  const run = (tool, args) => execFileSync(tool, args, { encoding: 'utf8' });
  const info = run('pdfinfo', ['-f', '1', '-l', String(notes.length), pdf]);
  assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)?.[1]), notes.length, 'Expected one page per saved note');
  assert.equal(info.match(/size:\s+[\d.]+ x [\d.]+ pts \(A4\)/g)?.length, notes.length, info);
  assert.doesNotMatch(run('pdfinfo', ['-url', pdf]), /https?:|mailto:|\/calendar\//);
  const compact = text => text.normalize('NFKC').replace(/\s/g, '');
  const text = run('pdftotext', ['-layout', pdf, '-']);
  assert.doesNotMatch(text, /https?:|spotify|Print or save|Back to notes|Review all|Read all|Privacy|Pricing|Copy link|Turn off browser|\$4\.99/i);
  for (const value of [calendarId, privateName, ownerToken, writerToken]) assert(!(info + text).includes(value), 'Unexpected private data in the booklet');
  const pages = text.split('\f').filter(page => page.trim());
  assert.equal(pages.length, notes.length);
  for (const [i, note] of notes.entries()) {
    const page = compact(pages[i]);
    for (const expected of ['December ' + (12 + note.door), note.body, 'From ' + (note.anonymous ? 'A friend' : note.authorName), note.promise, i === 1 && reply].filter(Boolean)) {
      assert(page.includes(compact(expected)), 'Missing or clipped text on page ' + (i + 1));
    }
  }
}

(async () => {
  const status = await api('shop/status');
  assert.equal(status.environment, 'test');
  assert.equal(status.salesOpen, false);
  const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', envFiles: ['/dev/null'], persist: true, remoteBindings: false });
  const db = proxy.env.DB, errors = [];
  let id, browser;
  try {
    const now = new Date();
    const year = now.getUTCFullYear() + Number(now.getUTCMonth() === 11 && now.getUTCDate() >= 25);
    ({ id } = await api('calendars', { ownerName: 'Avery', ownerToken, year, timezone: 'UTC', theme: 'snowy', length: 12 }));
    const path = 'calendars/' + id, access = 'shop/keepsake?calendar=' + id;
    const saved = [];
    for (const note of notes) saved.push(await api(path + '/notes', { ...note, writerToken }));
    await api(access, null, ownerHeaders, 403);
    const updated = await db.prepare('UPDATE calendars SET calendar_year=? WHERE id=?').bind(now.getUTCFullYear() - 1, id).run();
    assert.equal(updated.meta.changes, 1, 'Point the local server and getPlatformProxy at the same isolated D1');
    await api(path + '/open', { door: 4, noteId: saved[1].id }, ownerHeaders);
    await api(path + '/reply', { noteId: saved[1].id, reply }, ownerHeaders);

    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/shop/checkout') errors.push('Unexpected checkout request');
      return url.origin === base && url.pathname !== '/api/shop/checkout' ? route.continue() : route.abort();
    });
    await page.addInitScript(({ id, ownerToken }) => {
      localStorage.setItem('hf-owner-' + id, ownerToken);
      window.printCalls = 0;
      window.print = () => { window.printCalls++; };
    }, { id, ownerToken });
    await page.goto(base + '/calendar/' + id);
    await page.locator('#review-all').click();
    const preview = async paid => {
      await page.locator('#preview-booklet').waitFor();
      assert.equal(await page.locator('#modal .review-list > article.review-note').count(), notes.length);
      assert.equal(await page.locator('.review-list .playlist-link').count(), 1);
      await page.locator('#preview-booklet').click();
      await page.locator('#booklet').waitFor();
      assert.equal(await page.locator('#booklet .book-page').count(), paid ? notes.length : 1);
      assert.equal(await page.locator('#print-booklet').count(), paid ? 1 : 0);
      assert.equal(await page.locator('#booklet a, #booklet button').count(), 0);
      const text = await page.locator('#booklet').textContent();
      assert(text.includes(notes[0].body) && text.includes('From A friend') && !text.includes(privateName));
      assert.equal(text.includes(notes[2].body), paid);
      assert.equal(text.includes(reply), paid);
      assert(await page.locator('#modal').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    };
    await preview(false);
    await db.batch([
      db.prepare(`INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at)
        VALUES (?,?,'calendar_book','test',499,'paid',CURRENT_TIMESTAMP)`).bind(order, id),
      db.prepare(`INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id,active)
        VALUES (?,'calendar_book','test',?,1)`).bind(id, order)
    ]);
    await api(access, null, {}, 403);
    await page.locator('#back-review').click();
    await preview(true);
    await page.locator('#print-booklet').click();
    assert.equal(await page.evaluate(() => window.printCalls), 1);
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.fonts.ready);
    const dir = process.env.KEEPSAKE_OUTPUT_DIR || mkdtempSync(join(tmpdir(), 'advent-keepsake-'));
    mkdirSync(dir, { recursive: true });
    const pdf = join(dir, 'christmas-keepsake.pdf');
    await page.pdf({ path: pdf, displayHeaderFooter: false, printBackground: true, preferCSSPageSize: true });
    console.log('Local Chromium PDF', pdf);
    checkPdf(pdf, id);
    await page.emulateMedia({ media: 'screen' });
    await db.batch([
      db.prepare("UPDATE shop_orders SET status='refunded',refunded_cents=499 WHERE id=?").bind(order),
      db.prepare("UPDATE calendar_entitlements SET active=0 WHERE order_id=?").bind(order)
    ]);
    await page.locator('#back-review').click();
    await preview(false);
    assert.deepEqual(errors, []);
    console.log('PASS: owner-only review, unpaid preview, local paid fixture, three private A4 pages and refund.');
  } finally {
    try {
      await browser?.close();
      if (id) await db.batch([
        db.prepare('DELETE FROM calendars WHERE id=?').bind(id),
        db.prepare('DELETE FROM shop_orders WHERE id=? AND calendar_id=?').bind(order, id)
      ]);
    } finally { await proxy.dispose(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
