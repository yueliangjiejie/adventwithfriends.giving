const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local test database.');
(async () => {
  const browser = await chromium.launch();
  const owner = await browser.newPage({ viewport: { width: 932, height: 862 }, reducedMotion: 'reduce' });
  const author = await browser.newPage({ viewport: { width: 932, height: 862 } });
  const errors = []; let id, key;
  for (const page of [owner, author]) page.on('pageerror', error => errors.push(error.message));
  try {
    await owner.goto(base); await owner.locator('#owner-name').fill('Note options test'); await owner.locator('.create-cta').click();
    await owner.locator('#delete-calendar').waitFor(); id = new URL(owner.url()).pathname.split('/').pop();
    key = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
    await author.goto(`${base}/calendar/${id}`); await author.locator('[data-door="1"]').click();
    await author.locator('#note-body').fill('还是'); await author.locator('#anonymous').check();
    await author.locator('#note-form button[type="submit"]').click(); await author.locator('#reread-my-note').click();
    assert.equal(await author.locator('.letter-paper > p').innerText(), '还是');
    assert.equal(await author.locator('#report-note, .note-more').count(), 0, 'author must not see self-report options');
    await author.reload(); await author.locator('[data-door="1"]').click(); await author.locator('.letter-paper').waitFor();
    assert.equal(await author.locator('#report-note, .note-more').count(), 0);
    await owner.reload(); await owner.locator('[data-door="1"]').click(); await owner.locator('.letter-paper').waitFor();
    assert.equal(await owner.locator('.letter-paper > p').innerText(), '还是', 'preserve the original submitted message');
    assert.equal(await owner.locator('#modal-content > #report-note').count(), 0, 'no standalone report CTA');
    assert(!(await owner.locator('#report-note').isVisible()), 'report is collapsed by default');
    const menu = owner.locator('.note-more > summary'); await menu.focus(); await menu.press('Enter');
    assert(await owner.locator('#report-note').isVisible());
    await menu.click(); assert(!(await owner.locator('#report-note').isVisible()));
    await owner.setViewportSize({ width: 390, height: 844 }); await menu.click();
    const panel = await owner.locator('.note-more-panel').boundingBox(); assert(panel.x >= 0 && panel.x + panel.width <= 390);
    fs.mkdirSync('test-results/note-options', { recursive: true });
    await owner.screenshot({ path: 'test-results/note-options/owner-more.png' });
    await owner.locator('#report-note').click(); await owner.locator('#report-form').waitFor();
    await owner.locator('#report-form [value="spam"]').check();
    await owner.locator('#report-form button').click(); await owner.waitForFunction(() => !document.querySelector('#modal').open);
    assert.match(await owner.locator('.toast.visible').innerText(), /keep it kind/);
    await owner.locator('[data-door="1"]').click(); assert.equal(await owner.locator('.letter-paper > p').innerText(), '还是');
    assert(!(await owner.locator('#report-note').isVisible()), 'the menu resets when reopening a note');
    assert.deepEqual(errors, []);
    console.log('PASS: author rereads have no report control; owner report hidden under keyboard-accessible More; menu fits mobile; report submission still works; original Chinese user content is preserved.');
  } finally {
    if (id) assert((await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } })).ok);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
