const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.env.TEST_URL || 'http://127.0.0.1:8788').origin;
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname), 'Use only a disposable local test server.');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
  const errors = [], events = [], calendars = [];
  async function page(width) {
    const p = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', timezoneId: 'UTC' });
    p.setDefaultTimeout(8000);
    await p.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    p.on('pageerror', error => errors.push(error.message));
    await p.exposeFunction('captureEvent', (name, props) => events.push([name, props]));
    await p.addInitScript(() => {
      addEventListener('DOMContentLoaded', () => { window.reportSiteEvent = (name, props) => window.captureEvent(name, props); });
    });
    return p;
  }
  const maker = await page(1150), friend = await page(360);
  try {
    await maker.goto(origin);
    await maker.locator('#owner-name').fill('Sam & Co.');
    await maker.locator('.create-cta').click();
    await maker.waitForURL('**/calendar/*');
    await maker.waitForSelector('#delete-calendar');
    const source = maker.url();
    calendars.push([maker, new URL(source).pathname.split('/').pop()]);
    await friend.goto(source);
    const leave = async (number, anonymous = false) => {
      await friend.locator('[data-door="' + number + '"]').click();
      await friend.locator('#note-body').fill('An original note');
      if (anonymous) await friend.locator('#anonymous').check();
      else await friend.locator('#author-name').fill('Robin <b>friend</b>');
      await friend.locator('#note-form button[type=submit]').click();
      await friend.waitForSelector('#modal-make-calendar');
    };
    await leave(24, true);
    assert.equal(await friend.locator('.reciprocal-panel').count(), 0);
    await friend.locator('.modal-close').click();
    await leave(1);
    await friend.waitForSelector('#return-create');
    assert(await friend.locator('#return-create').evaluate(el => el.getBoundingClientRect().bottom <= modal.getBoundingClientRect().bottom));
    assert.equal(await friend.locator('.reciprocal-panel b').count(), 0);
    assert.equal(await friend.evaluate(() => localStorage.getItem('hf-last-friends')), null);
    // Lose the response after the server commits. Reload must still restore the maker's credentials.
    await friend.route('**/api/notes/*/reciprocal', async route => {
      await route.fetch();
      await route.abort();
    }, { times: 1 });
    const lost = friend.waitForEvent('requestfailed', request => request.url().endsWith('/reciprocal'));
    await friend.locator('#return-create').click();
    await lost;
    await friend.reload();
    await friend.waitForSelector('.door-grid');
    const destination = await friend.evaluate(() => localStorage.getItem('hf-last-friends'));
    assert(destination && !source.includes(destination));
    calendars.push([friend, destination]);
    assert(await friend.evaluate(id => Boolean(localStorage.getItem('hf-recovery-' + id)), destination));
    await friend.locator('[data-door="1"]').click();
    await friend.locator('#return-disconnect').click();
    await friend.waitForSelector('#return-create');
    await friend.locator('#return-choose').click();
    await friend.locator('[data-return-calendar]').first().click();
    await friend.waitForSelector('#return-disconnect');
    await friend.locator('.modal-close').click();
    await maker.reload();
    await maker.locator('[data-door="1"]').click();
    await maker.waitForSelector('#return-start');
    assert.equal(await maker.locator('#modal-content').evaluate((node, id) => node.innerHTML.includes(id), destination), false);
    await maker.locator('#owner-reply').fill('A regular reply');
    await maker.locator('#owner-reply-form button[type=submit]').click();
    await maker.getByText('Update my reply').waitFor();
    await maker.locator('#return-start').click();
    assert.equal(await maker.locator('#return-author').inputValue(), 'Sam & Co.');
    assert(Number(await maker.locator('#return-door').inputValue()) > 1);
    await maker.locator('#return-door').selectOption('1');
    await maker.locator('#return-body').fill('A gift back');
    await maker.locator('#return-form button[type=submit]').click();
    await maker.waitForSelector('#return-sent');
    assert.equal(await maker.locator('#owner-reply').inputValue(), 'A regular reply');
    await friend.reload();
    await friend.locator('[data-new-reply]').click();
    assert.equal(await friend.locator('.reply-received p').textContent(), 'A regular reply');
    await friend.locator('[data-new-reply]').waitFor({ state: 'detached' });
    await friend.locator('.modal-close').click();
    await friend.locator('[data-new-return]').click();
    await friend.locator('[data-open-return]').click();
    assert.equal(await friend.locator('.letter-paper > p').textContent(), 'A gift back');
    assert.equal(await friend.locator('[data-open-return]').count(), 0);
    for (const p of [maker, friend]) {
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && modal.scrollWidth <= modal.clientWidth + 1));
    }
    await friend.goto(source);
    await friend.waitForSelector('.door-grid');
    assert.equal(await friend.locator('#reciprocal-updates').count(), 0);
    for (const name of ['reciprocal_consent', 'reciprocal_click', 'reciprocal_sent', 'reciprocal_read']) assert(events.some(([event]) => event === name), name);
    assert(!/Sam|Robin|original note|gift back|[0-9a-f]{16}/.test(JSON.stringify(events.filter(([event]) => event.startsWith('reciprocal_')))));
    assert.deepEqual(errors, []);
    console.log('PASS: desktop/mobile signed opt-in, existing calendar, anonymous privacy, return form, original reply and read states');
  } finally {
    for (const [p, id] of calendars) await p.evaluate(id => api('calendars/' + id, { method: 'DELETE', headers: { authorization: 'Bearer ' + ownerToken(id) } }), id).catch(() => {});
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
