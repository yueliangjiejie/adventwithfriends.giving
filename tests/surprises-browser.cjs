const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const base = process.env.TEST_URL || 'http://localhost:8788';
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ownerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce', permissions: ['microphone'] });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce', permissions: ['microphone'] });
  const owner = await ownerContext.newPage(), guest = await guestContext.newPage();
  const errors = [], calendars = [];
  for (const page of [owner, guest]) page.on('pageerror', error => errors.push(error.message));
  const noOverflow = async page => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page must fit mobile');
  async function record(page) {
    await page.locator('#record-voice').click(); await page.locator('#stop-voice').waitFor(); await page.waitForTimeout(850); await page.locator('#stop-voice').click(); await page.locator('#voice-preview:not([hidden])').waitFor();
    assert(await page.locator('#voice-preview').evaluate(audio => Boolean(audio.src)));
  }
  try {
    await owner.goto(`${base}/play`); await owner.locator('[data-demo="voice"]').click(); await record(owner); await owner.locator('#remove-draft-voice').click(); assert(await owner.locator('#voice-preview').isHidden()); await owner.locator('.modal-close').click();
    await owner.locator('[data-demo="sweaters"]').click(); await owner.locator('.sweater-grid img').evaluateAll(async images => Promise.all(images.map(image => image.decode()))); await owner.locator('[data-sweater="reindeer"]').click(); assert.equal(await owner.locator('[data-sweater="reindeer"]').getAttribute('aria-pressed'), 'true'); await owner.locator('.modal-close').click();
    await owner.setViewportSize({ width: 1200, height: 900 }); fs.mkdirSync('test-results/surprises', { recursive: true }); await owner.screenshot({ path: 'test-results/surprises/playground-desktop.png', fullPage: true }); await owner.setViewportSize({ width: 390, height: 844 }); await noOverflow(owner);
    await owner.goto(base); await owner.locator('#owner-name').fill('Surprise test'); await owner.locator('.create-cta').click(); await owner.waitForSelector('#delete-calendar');
    const id = new URL(owner.url()).pathname.split('/').pop(); const key = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id); calendars.push({ id, key });
    await owner.locator('#sweater-party').click(); await owner.locator('#start-sweaters button').click(); await owner.locator('[data-sweater="tree"]').waitFor(); await owner.locator('.modal-close').click();
    await guest.goto(`${base}/calendar/${id}`); await guest.locator('#sweater-party').click(); await guest.locator('[data-sweater="gingerbread"]').click(); await guest.locator('.sweater-status').filter({ hasText: 'Your vote is tucked away' }).waitFor(); assert.equal(await guest.locator('.sweater-result').first().innerText(), ''); await guest.locator('.modal-close').click();
    await guest.locator('[data-door="1"]').click(); await guest.locator('#voice-details').evaluate(el => el.open = true); await record(guest); await guest.locator('#note-body').fill('Cocoa and a favorite song, with love.'); await guest.locator('#anonymous').check();
    await guest.locator('[name="playlistUrl"]').evaluate(el => el.closest('details').open = true); await guest.locator('[name="playlistUrl"]').fill('https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV'); await guest.locator('#kindness-id').evaluate(el => el.closest('details').open = true); await guest.locator('#kindness-id').selectOption('feeding-america');
    await guest.locator('#note-form button[type="submit"]').click(); await guest.locator('#reread-my-note').waitFor(); await guest.locator('#reread-my-note').click(); await guest.locator('.voice-gift').waitFor(); await guest.locator('#listen-voice').click(); await guest.locator('.voice-gift audio:not([hidden])').waitFor(); await guest.locator('.voice-gift audio').evaluate(async audio => { await audio.play(); audio.pause(); }); assert(await guest.locator('.voice-gift audio').evaluate(audio => audio.duration > 0 && audio.duration <= 30)); await guest.locator('.modal-close').click();
    await owner.reload(); await owner.locator('[data-door="1"]').click(); await owner.locator('.voice-gift').waitFor(); assert(await owner.locator('.playlist-link').isVisible());
    const donation = owner.getByRole('link', { name: 'Visit Feeding America’s official giving page' }); await donation.waitFor(); assert.equal(await donation.getAttribute('href'), 'https://give.feedingamerica.org/a/donate'); assert((await owner.locator('.kindness-gift').textContent()).includes('do not collect donations'));
    await owner.locator('#listen-voice').click(); await owner.locator('.voice-gift audio:not([hidden])').waitFor(); await owner.locator('#remember-kindness').click(); await owner.locator('#remember-kindness:disabled').waitFor();
    await owner.screenshot({ path: 'test-results/surprises/voice-kindness-mobile.png' }); await noOverflow(owner);
    await owner.locator('#delete-voice').click(); await owner.locator('#confirm-remove-voice').click(); await owner.locator('.voice-gift').waitFor({ state: 'detached' }); await owner.locator('#owner-reply').waitFor(); assert.equal(await owner.locator('.voice-gift').count(), 0); await owner.locator('.modal-close').click();
    await owner.goto(`${base}/play`); await owner.locator('[data-start-story]').click(); await owner.locator('#story-name').fill('Story test'); await owner.locator('#create-story button').click(); await owner.locator('.story-grid').waitFor();
    const sid = new URL(owner.url()).pathname.split('/').pop(); const skey = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), sid); calendars.push({ id: sid, key: skey });
    assert.equal(await owner.locator('.story-door').count(), 24); assert(await owner.locator('[data-chapter="24"]').isDisabled()); assert.equal(await owner.locator('[data-door]').count(), 0, 'story must not occupy friend doors');
    const day = Number(new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', day: 'numeric' }).format(new Date()));
    await guest.goto(`${base}/calendar/${sid}`); await guest.locator(`[data-chapter="${day}"]`).click(); await guest.locator('[data-story-choice="1"]').click(); await guest.locator('.story-vote-status').filter({ hasText: 'Your choice is saved' }).waitFor(); assert.equal(await guest.locator('[data-story-choice="1"]').getAttribute('aria-pressed'), 'true'); await noOverflow(guest); await guest.screenshot({ path: 'test-results/surprises/story-mobile.png' });
    assert.deepEqual(errors, []);
    console.log('PASS: /play practice, real browser mic recording/preview/removal, R2 upload and private playback, sealed playlist/kindness, official charity external link, voice deletion, sweater party with hidden counts, separate story create/read/choose, and mobile fit.');
  } finally {
    for (const { id, key } of calendars) { const response = await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } }); assert(response.ok, 'test calendar cleanup'); }
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
