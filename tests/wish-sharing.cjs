const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local test database.');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}); let id, key;
  try {
    const page = await browser.newPage({ viewport: { width: 932, height: 862 }, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.shared = []; window.copied = []; window.shareMode = 'success'; window.cancelledShares = 0;
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: data => !data.files || window.shareMode !== 'download' });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async data => {
        if (window.shareMode === 'cancel') { window.cancelledShares++; throw new DOMException('Cancelled', 'AbortError'); }
        const files = await Promise.all((data.files || []).map(async f => ({ name: f.name, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) })));
        window.shared.push({ title: data.title, text: data.text, url: data.url, files });
      }});
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => window.copied.push(text) } });
    });
    await page.goto(base); await page.locator('#owner-name').fill('A little kindness'); await page.locator('.create-cta').click();
    await page.locator('#delete-calendar').waitFor(); id = new URL(page.url()).pathname.split('/').pop();
    key = await page.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
    await page.locator('[data-door="1"]').click(); await page.locator('#empty-invite').waitFor();
    await page.locator('#empty-invite').click(); await page.locator('#invite-system').click(); await page.waitForFunction(() => window.shared.length === 1);
    const invite = await page.evaluate(() => window.shared[0]); assert.equal(invite.url, `${base}/calendar/${id}?door=1`); assert(!JSON.stringify(invite).includes(key));
    await page.locator('.modal-close').click();
    await page.locator('[data-door="1"]').click();
    await page.locator('#empty-share-card').click(); await page.waitForFunction(() => window.shared.length === 2);
    const story = Buffer.from(await page.evaluate(() => window.shared[1].files[0].bytes)); assert.equal(story.readUInt32BE(16), 1080); assert.equal(story.readUInt32BE(20), 1920);
    await page.locator('#draw-wish').click(); await page.locator('#share-wish-card').waitFor();
    const title = await page.locator('.wish-result > strong').innerText();
    await page.locator('#share-wish-card').click(); await page.waitForFunction(() => window.shared.length === 3);
    const card = await page.evaluate(() => window.shared[2]); const png = Buffer.from(card.files[0].bytes);
    assert.equal(png.toString('ascii', 1, 4), 'PNG'); assert.equal(png.readUInt32BE(16), 1080); assert.equal(png.readUInt32BE(20), 1350);
    assert.equal(card.title, title); assert.equal(card.url, `${base}/calendar/${id}`); assert(!JSON.stringify(card).includes(key));
    fs.mkdirSync('test-results/wish-sharing', { recursive: true }); fs.writeFileSync('test-results/wish-sharing/wish-card.png', png);
    await page.evaluate(() => { window.shareMode = 'cancel'; window.unexpectedDownloads = 0; });
    page.on('download', () => page.evaluate(() => window.unexpectedDownloads++).catch(() => {}));
    await page.locator('#share-wish-card').click(); await page.waitForFunction(() => window.cancelledShares === 1);
    assert.equal(await page.evaluate(() => window.shared.length), 3); assert.equal(await page.evaluate(() => window.unexpectedDownloads), 0);
    await page.evaluate(() => window.shareMode = 'download');
    const download = page.waitForEvent('download'); await page.locator('#share-wish-card').click();
    assert.match((await download).suggestedFilename(), /christmas-wish-.*-door-1\.png/);
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }));
    await page.locator('#empty-invite').click(); await page.locator('#invite-copy').click(); assert.equal(await page.evaluate(() => window.copied.at(-1)), invite.url);
    await page.reload(); await page.locator('[data-door="1"]').click(); await page.locator('#draw-wish').click();
    assert.equal(await page.locator('.wish-result > strong').innerText(), title, 'sharing never rerolls the saved wish');
    await page.setViewportSize({ width: 390, height: 844 }); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: 'test-results/wish-sharing/mobile.png' });
    await page.locator('.modal-close').click();
    await page.evaluate(() => { calendar.review = true; unwrapDoor({ number: 1, note: null }); });
    assert.equal(await page.locator('#empty-invite, #empty-share-card').count(), 0, 'closed calendars must not invite new notes');
    assert.deepEqual(errors, []);
    console.log('PASS: empty-door invitation and calendar-image export; saved-wish PNG and public link; cancellation does not send/download; download and clipboard fallbacks; wish persists; mobile layout; closed calendars do not invite notes. Native share calls were intercepted; nothing was sent to another person.');
  } finally {
    if (id) assert((await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } })).ok);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
