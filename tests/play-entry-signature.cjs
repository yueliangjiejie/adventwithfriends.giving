const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local test database.');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const owner = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const guest = await browser.newPage({ viewport: { width: 932, height: 862 } });
  const errors = []; let id, key;
  for (const page of [owner, guest]) page.on('pageerror', error => errors.push(error.message));
  try {
    await owner.goto(base); await owner.locator('.home-play-entry').waitFor();
    for (const size of [{ width: 320, height: 844 }, { width: 390, height: 844 }, { width: 932, height: 862 }, { width: 1366, height: 768 }, { width: 1440, height: 862 }]) {
      await owner.setViewportSize(size); await owner.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))); await owner.evaluate(() => scrollTo(0, 0));
      const entry = await owner.locator('.home-play-entry').boundingBox(), board = await owner.locator('#preview-board').boundingBox();
      assert(entry.y >= 0 && entry.y + entry.height < size.height, `Play entry outside first viewport at ${size.width}`);
      assert(board.y + board.height < size.height, `Gift board outside first viewport at ${size.width}`);
      assert(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${size.width}`);
    }
    await owner.locator('.home-play-entry').click(); await owner.locator('[data-demo="voice"]').waitFor();
    assert.equal(await owner.locator('.play-card').count(), 6);
    await owner.goto(base); await owner.setViewportSize({ width: 1280, height: 900 });
    await owner.locator('#owner-name').fill('Signature regression'); await owner.locator('.create-cta').click();
    await owner.locator('#delete-calendar').waitFor(); id = new URL(owner.url()).pathname.split('/').pop();
    key = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
    await guest.goto(`${base}/calendar/${id}`); await guest.locator('[data-door="1"]').click();
    await guest.locator('#note-body').fill('A private Christmas note.'); await guest.locator('#anonymous').check();
    await guest.locator('#author-name').fill('This name stays private');
    assert(await guest.locator('#author-name').isEnabled()); assert(await guest.locator('#anonymous').isChecked());
    assert.match(await guest.locator('#signature-hint').innerText(), /won.t be sent/);
    await guest.reload(); await guest.locator('[data-door="1"]').click();
    assert(await guest.locator('#anonymous').isChecked()); assert(await guest.locator('#author-name').isEnabled());
    assert.equal(await guest.locator('#author-name').inputValue(), 'This name stays private');
    await guest.locator('#discard-note-draft').click(); assert(!(await guest.locator('#anonymous').isChecked()));
    assert(await guest.locator('#author-name').evaluate(input => input.required));
    await guest.locator('#note-body').fill('An anonymous Christmas note.'); await guest.locator('#anonymous').check();
    await guest.locator('#author-name').fill('Do not send this name');
    const request = guest.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/notes'));
    await guest.locator('#note-form button[type="submit"]').click(); const payload = (await request).postDataJSON();
    assert.equal(payload.anonymous, true); assert.equal(payload.authorName, '');
    await guest.locator('#reread-my-note').waitFor(); await guest.locator('.modal-close').click();
    await guest.locator('[data-door="2"]').click(); await guest.locator('#note-body').fill('A signed Christmas note.');
    await guest.locator('#anonymous').check(); await guest.locator('#author-name').fill('Taylor'); await guest.locator('#anonymous').uncheck();
    assert.equal(await guest.locator('#author-name').inputValue(), 'Taylor');
    await guest.locator('#note-form button[type="submit"]').click(); await guest.locator('#reread-my-note').waitFor();
    const response = await fetch(`${base}/api/calendars/${id}`, { headers: { authorization: `Bearer ${key}` } });
    const result = await response.json(); assert.equal(result.doors[0].author, 'A friend'); assert.equal(result.doors[0].note.anonymous, true);
    assert.equal(result.doors[1].author, 'Taylor'); assert.equal(result.doors[1].note.anonymous, false);
    fs.mkdirSync('test-results/play-entry-signature', { recursive: true });
    await guest.screenshot({ path: 'test-results/play-entry-signature/sent.png' });
    assert.deepEqual(errors, []);
    console.log('PASS: first-screen playground and calendar at 320–1440px; playground link opens six activities; anonymous name stays editable and survives draft reload; clearing resets required state; anonymous payload omits typed name; signed note preserves name.');
  } finally {
    if (id) assert((await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } })).ok);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
