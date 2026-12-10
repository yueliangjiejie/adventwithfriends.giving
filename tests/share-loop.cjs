const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({headless:true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
  const base = process.env.TEST_URL || 'http://localhost:8788';
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-share-loop-'));
  const ownerContext = await browser.newContext({acceptDownloads:true, timezoneId:'America/New_York', viewport:{width:390,height:844}, isMobile:true});
  const guestContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const guest = await guestContext.newPage();
  let id, ownerKey;
  try {
    await owner.goto(base);
    await owner.locator('#owner-name').fill('Story test');
    await owner.locator('.create-cta').click();
    await owner.waitForURL('**/calendar/*');
    await owner.locator('#story-picture').waitFor();
    id = new URL(owner.url()).pathname.split('/').pop();
    ownerKey = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
    await owner.locator('[data-door="24"]').click();
    assert.match(await owner.locator('#modal-content h2').textContent(), /Door 24 needs a friend/);
    assert.equal(await owner.locator('#invite-link').inputValue(), `${base}/calendar/${id}`);
    await owner.locator('.modal-close').click();
    await owner.locator('#share-calendar').click();
    assert.match(await owner.locator('#modal-content h2').textContent(), /Invite your friends/);
    await owner.locator('#invite-copy').click();
    await owner.waitForFunction(() => /copy|copied/i.test(document.querySelector('#invite-status')?.textContent || ''), null, {timeout: 5000});
    assert.match(await owner.locator('#invite-status').textContent(), /copy|copied/i);
    await owner.locator('.modal-close').click();
    assert.equal(await owner.locator('#gift-card').count(),0,'physical gift entry must be gone');
    assert.equal(await owner.evaluate(() => typeof window.qrcode),'undefined','QR generator must not be loaded');
    assert.equal(await owner.locator('.calendar-code strong').textContent(), id.toUpperCase().match(/.{4}/g).join('-'));
    await owner.locator('#owner-help').click();
    const recoveryCode = await owner.locator('#saved-recovery-code').inputValue();
    assert.match(recoveryCode, /^[a-f0-9]{16}$/);
    await owner.locator('.modal-close').click();

    await guest.goto(base);
    await guest.locator('[data-enter-code]').first().click();
    await guest.locator('#calendar-code-input').fill('bad-code');
    await guest.locator('#calendar-code-form button').click();
    assert.equal(new URL(guest.url()).pathname, '/');
    await guest.locator('#calendar-code-input').fill(id.toUpperCase().match(/.{4}/g).join('-'));
    await guest.locator('#calendar-code-form button').click();
    await guest.waitForURL(`**/calendar/${id}`);
    await guest.locator('#fill-next').waitFor();
    await guest.locator('[data-door="24"]').click();
    await guest.locator('#note-body').fill('A secret gift for the last night.');
    await guest.locator('input[name="playlistUrl"]').evaluate(el=>el.closest('details').open=true);
    await guest.locator('input[name="playlistUrl"]').fill('https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV');
    await guest.locator('#author-name').fill('A friend');
    await guest.locator('#note-form button[type=submit]').click();
    await guest.locator('#modal-make-calendar').waitFor();
    await guest.locator('#modal-make-calendar').click();
    await guest.locator('#owner-name').waitFor();
    await owner.reload();
    await owner.locator('#story-picture').waitFor();
    assert.match(await owner.locator('.sidebar-intro').textContent(), /23 gifts are waiting/);
    const state = await owner.evaluate(async id => {
      const key = localStorage.getItem(`hf-owner-${id}`);
      return fetch(`/api/calendars/${id}`, {headers:{authorization:`Bearer ${key}`}}).then(r=>r.json());
    }, id);
    assert.equal(state.doors[23].filled, true);
    assert.equal(state.doors[23].note, null, 'future note must stay private');
    await guest.goto(`${base}/calendar/${id}`);
    await guest.locator('[data-door="24"]').waitFor();
    assert.equal(await guest.locator('.playlist-link').count(),0,'opening the calendar must not reveal a note');
    await guest.locator('[data-door="24"]').click();
    assert.equal(await guest.locator('.playlist-link').getAttribute('href'),'https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV','author can reread the attached playlist');
    await guest.locator('.modal-close').click();

    const reminderDownload = owner.waitForEvent('download');
    await owner.locator('#daily-reminder').click();
    const reminder = await reminderDownload;
    const reminderPath = path.join(temp, reminder.suggestedFilename());
    await reminder.saveAs(reminderPath);
    const ics = fs.readFileSync(reminderPath, 'utf8');
    assert.match(ics, /RRULE:FREQ=DAILY;COUNT=24/);
    assert(ics.includes(`/calendar/${id}`));
    assert.match(ics, /DTSTART:\d{4}1201T090000/);

    // The export uses the native share sheet when available; force its download fallback
    // so this browser test can verify the generated image file.
    await owner.evaluate(() => { Object.defineProperty(navigator, 'canShare', {value:undefined, configurable:true}); });
    const storyDownload = owner.waitForEvent('download');
    await owner.locator('#story-picture').click();
    const story = await storyDownload;
    const storyPath = path.join(temp, story.suggestedFilename());
    await story.saveAs(storyPath);
    const png = fs.readFileSync(storyPath);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);

    const secondDevice = await browser.newContext();
    const recovered = await secondDevice.newPage();
    await recovered.goto(owner.url());
    await recovered.locator('#owner-help').click();
    await recovered.locator('#login-password').fill(recoveryCode);
    await recovered.locator('#owner-login-form button').click();
    await recovered.locator('#delete-calendar').waitFor();
    await secondDevice.close();
    console.log('PASS: owner gift and invite button show a copyable link; code entry, secret note, empty-door progress, daily ICS, story PNG and automatic cross-device recovery.');
  } finally {
    if (id && ownerKey) {
      const deleted = await owner.evaluate(async ({id, ownerKey}) => {
        const response = await fetch(`/api/calendars/${id}`, {method:'DELETE', headers:{authorization:`Bearer ${ownerKey}`}});
        return response.ok;
      }, {id, ownerKey}).catch(() => false);
      if (!deleted) console.error(`Test calendar ${id} needs cleanup at ${base}.`);
    }
    await browser.close();
  }
})().catch(error => {console.error(error); process.exit(1)});
