const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const id = 'aabbccddeeff0011', order = '11111111-1111-4111-8111-111111111111';
  const calendarURL = base + '/calendar/' + id, calls = [], errors = [];
  const styles = ['wrap_gold', 'wrap_frosted', 'wrap_aurora', 'wrap_deluxe'];
  let paid = false;
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7000);
  // Synthetic mic, catalog and checkout. Never contact a provider or write a local order.
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === 'pancake.waffo.ai') return route.fulfill({ contentType: 'text/html', body: '<p>Checkout fixture</p>' });
    if (url.origin !== new URL(base).origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const reply = json => route.fulfill({ json });
    if (url.pathname === '/api/features') return reply({ voice: true });
    if (url.pathname === '/api/calendars/' + id) return reply({
      id, length: 24, mode: 'friends', owner: false, ownerName: 'Fixture', year: 2026, theme: 'gingerbread',
      filledCount: 0, opened: [], collection: {}, timezone: 'UTC',
      doors: Array.from({ length: 24 }, (_, i) => ({ number: i + 1, filled: false, unlocked: false }))
    });
    if (url.pathname === '/api/shop/status') return reply({ salesOpen: true, environment: 'test', availableSkus: styles });
    if (url.pathname === '/api/shop/wallet') return reply({ snowflakes: 0, wraps: { wrap_deluxe: Number(paid) }, orders: [] });
    if (url.pathname === '/api/shop/checkout') {
      calls.push(request.postDataJSON());
      return reply({ orderId: order, checkoutUrl: 'https://pancake.waffo.ai/fixture' });
    }
    if (url.pathname === '/api/shop/orders/' + order) return reply({ calendarId: id, sku: 'wrap_deluxe', status: 'paid' });
    return route.fulfill({ status: 404, json: {} });
  });
  const audioSize = () => page.locator('#note-form').evaluate(form => form.hfVoice.blob.size);
  const savedVoice = () => page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith('hf-checkout-voice')));
  try {
    await page.goto(calendarURL + '?door=24');
    await page.locator('#note-wrapping').waitFor();
    assert.equal(await page.locator('#note-wrapping').inputValue(), 'free');
    await page.evaluate(() => { window.events = []; window.reportSiteEvent = (name, props) => window.events.push({ name, props }); });
    await page.locator('#note-body').fill('My private draft');
    await page.locator('#anonymous').check();
    await page.locator('#voice-details summary').click();
    await page.locator('#record-voice').click();
    await page.locator('#stop-voice').waitFor();
    await page.waitForTimeout(700);
    await page.locator('#stop-voice').click();
    await page.locator('#voice-preview:not([hidden])').waitFor();
    const bytes = await audioSize();
    assert(bytes > 44);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.wrap-samples [data-offer="wrap_gold"]').click();
    await page.locator('#preview-note-wrap').click();
    assert.equal(await page.locator('.wrapping-picker .premium-stage.is-opening').count(), 0);
    await page.locator('#buy-note-snowflakes').click();
    await page.locator('#return-to-note-draft').waitFor();
    assert.equal(await savedVoice(), true);
    await page.locator('#return-to-note-draft').click();
    await page.locator('#voice-preview:not([hidden])').waitFor();
    assert.equal(await audioSize(), bytes);
    assert.equal(await savedVoice(), false);
    await page.locator('#use-free-wrap').click();
    assert.equal(await page.locator('#note-wrapping').inputValue(), 'free');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const style of styles) {
      await page.locator('#note-wrapping').selectOption(style);
      await page.locator('.wrapping-picker .premium-stage.style-' + style).waitFor();
    }
    const images = new Set();
    for (const scene of ['snow_globe', 'gingerbread_house', 'royal_gift', 'flying_reindeer', 'hot_cocoa', 'candle_wreath']) {
      await page.locator('#deluxe-scene').selectOption(scene);
      const stage = page.locator('.wrapping-picker .scene-' + scene);
      images.add(await stage.locator('img').evaluate(async image => { await image.decode(); return image.src; }));
      await page.locator('#preview-note-wrap').click();
      assert(await stage.evaluate(el => el.classList.contains('is-opening')));
    }
    assert.equal(images.size, 6);
    await page.setViewportSize({ width: 320, height: 760 });
    const overflow = await page.locator('#modal').evaluate(el => el.scrollWidth - el.clientWidth);
    assert(overflow <= 1, '320px dialog overflows by ' + overflow + 'px');
    assert.equal(await audioSize(), bytes);
    assert.equal(calls.length, 0);
    assert.equal(await savedVoice(), false);
    await page.locator('#buy-note-wrap').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.events.some(e => e.name === 'paywall_shown' && e.props.offer_id === 'wrap_deluxe'));
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      window.enableStorage = () => { Storage.prototype.setItem = set; };
      Storage.prototype.setItem = function (key, value) {
        if (this === sessionStorage) throw new DOMException('Full', 'QuotaExceededError');
        set.call(this, key, value);
      };
    });
    await page.locator('#buy-note-wrap').click();
    await page.locator('.toast.visible').filter({ hasText:'could not save your draft' }).waitFor();
    assert.equal(await audioSize(), bytes);
    assert.equal(calls.length, 0);
    const events = await page.evaluate(() => { window.enableStorage(); return window.events; });
    assert(events.some(e => e.name === 'cta_click' && e.props.offer_id === 'wrap_deluxe'));
    for (const { props } of events.filter(e => ['cta_click', 'paywall_shown'].includes(e.name))) {
      assert.deepEqual(Object.keys(props).sort(), ['moment', 'offer_id', 'variant']);
      assert(['note_wrap', 'wallet'].includes(props.moment));
      assert.equal(props.variant, 'inline_preview');
    }
    await page.locator('#buy-note-wrap').click();
    await page.waitForURL('https://pancake.waffo.ai/fixture');
    assert.equal(calls.length, 1);
    assert.deepEqual(Object.keys(calls[0]).sort(), ['calendarId', 'clientKey', 'sku']);
    await page.goBack();
    await page.locator('#voice-preview:not([hidden])').waitFor();
    assert.equal(await audioSize(), bytes);
    assert.equal(await page.locator('#note-body').inputValue(), 'My private draft');
    assert.equal(await page.locator('#deluxe-scene').inputValue(), 'candle_wreath');
    assert.equal(await savedVoice(), false);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('data:audio/')), false);
    await page.locator('#buy-note-wrap').click();
    await page.waitForURL('https://pancake.waffo.ai/fixture');
    paid = true;
    await page.goto(calendarURL + '?purchase=' + order);
    await page.locator('#voice-preview:not([hidden])').waitFor();
    assert.equal(await audioSize(), bytes);
    assert.equal(await page.locator('#deluxe-scene').inputValue(), 'candle_wreath');
    assert(await page.locator('#anonymous').isChecked());
    assert.equal(await savedVoice(), false);
    await page.locator('#remove-draft-voice').click();
    await page.locator('#discard-note-draft').click();
    assert.equal(await page.locator('#note-body').inputValue(), '');
    assert.equal(await page.locator('#note-wrapping').inputValue(), 'free');
    assert.deepEqual(errors, []);
    console.log('PASS: four wrap previews, six Deluxe reveals, reduced motion, 320px dialog, voice draft across wallet, checkout and Back, storage failure and cleanup. Simulated payment only.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
