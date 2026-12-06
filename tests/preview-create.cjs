const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local test database.');
(async () => {
  const browser = await chromium.launch();
  try {
    for (const touch of [false, true]) {
      const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 932, height: 862 }, hasTouch: touch });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const hash of ['', '#make-calendar']) {
        await page.goto(`${base}/${hash}`); await page.locator('#owner-name').fill('Keep my entered name');
        for (const door of [2, 7]) {
          await page.locator(`[data-preview-door="${door}"]`).click();
          const button = page.locator('#preview-create');
          assert.match(await button.innerText(), /Continue/);
          if (touch) await button.tap(); else await button.click();
          await page.waitForFunction(() => !document.querySelector('#modal').open && document.activeElement.id === 'owner-name');
          assert.match(await page.locator('.toast.visible').innerText(), /Add your name/);
          await page.waitForFunction(() => { const r = document.querySelector('#owner-name').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
          assert.equal(await page.locator('#owner-name').inputValue(), 'Keep my entered name');
          await page.locator('#owner-name').fill('Keep my entered name');
        }
      }
      let id, key;
      try {
        await page.locator('.create-cta').click(); await page.locator('#delete-calendar').waitFor();
        id = new URL(page.url()).pathname.split('/').pop();
        key = await page.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
        assert.equal(await page.locator('[data-door]').count(), 24);
        assert.deepEqual(errors, []);
      } finally {
        if (id) assert((await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } })).ok);
        await context.close();
      }
    }
    console.log('PASS: preview CTA closes dialog, visibly guides and focuses the creation form; mouse/touch, root/hash URLs, repeat opening, entered-name preservation and actual calendar creation.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
