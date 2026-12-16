const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base));
(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const opts = {viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'UTC'};
  const owner = await browser.newPage(opts), friend = await browser.newPage(opts);
  const errors = [];
  let id, key;
  for (const page of [owner,friend]) {
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort());
  }
  try {
    await owner.goto(base+'/?days=12');
    await owner.locator('[data-days="12"]').click();
    await owner.locator('#owner-name').fill('Season QA');
    await owner.locator('.create-cta').click();
    await owner.locator('#delete-calendar').waitFor();
    id = new URL(owner.url()).pathname.split('/').pop();
    key = await owner.evaluate(id=>localStorage.getItem('hf-owner-'+id),id);
    assert.equal(await owner.locator('[data-door]').count(),12);
    const day = new Date().getUTCDate();
    // This live-date integration runs during the short season. Other dates use tests/season.cjs.
    if (new Date().getUTCMonth()!==11 || day<13 || day>24) {
      console.log('SKIP outside Dec 13–24');
      return;
    }
    const door = day - 12;
    assert.equal(await owner.locator('[aria-current=date]').getAttribute('data-door'),String(door));
    await friend.goto(base+'/code');
    await friend.locator('#calendar-code-input').fill(id);
    await friend.locator('#calendar-code-form button').click();
    await friend.locator('#today-invite').click();
    assert.match(await friend.locator('#modal-content h2').innerText(),new RegExp('door '+door+'$'));
    await friend.locator('#note-body').fill('Dear friend.');
    await friend.locator('#suggest-note').click();
    await friend.locator('.note-starters button').first().click();
    assert.equal(await friend.locator('#note-body').inputValue(),'Dear friend. I still smile about ');
    await friend.locator('#note-body').fill('Thank you for the snow day.');
    await friend.locator('#author-name').fill('Jamie');
    await friend.locator('#note-form button[type=submit]').click();
    await friend.locator('.song-handoff summary').click();
    assert.equal(await friend.locator('.song-handoff a').getAttribute('href'),'https://voicetosong.org/music-gift/');
    const song='https://voicetosong.org/music-gift/#open='+'a'.repeat(48);
    await friend.locator('#sent-song').fill('https://voicetosong.org/music-gift/?order=private');
    await friend.locator('.song-handoff button[type=submit]').click();
    await friend.locator('.song-handoff [role=status]').getByText(/share link/).waitFor();
    await friend.locator('#sent-song').fill(song);
    await friend.locator('.song-handoff button[type=submit]').click();
    await friend.locator('.playlist-link').waitFor();
    const noteId=await friend.evaluate(d=>calendar.doors[d-1].note.id,door);
    const post=writer=>fetch(base+'/api/calendars/'+id+'/song',{method:'POST',headers:{origin:base,'content-type':'application/json','x-writer-token':writer},body:JSON.stringify({noteId,url:song})});
    assert.equal((await post('b'.repeat(64))).status,409);
    await owner.reload();
    await owner.locator('.wall-tools [data-open-door]').click();
    assert.equal(await owner.locator('.playlist-link').getAttribute('href'),song);
    await owner.locator('#owner-reply-form .text-button').click();
    assert.match(await owner.locator('#owner-reply').inputValue(),/grateful/);
    assert.equal((await post(await friend.evaluate(()=>writerToken()))).status,409);
    const evening=owner.locator('#modal-content .evening-reminder');
    if (day<24 || new Date().getUTCHours()<19) {
      const link=await evening.locator('a').getAttribute('href');
      assert(!link.includes(id) && !link.includes('Jamie') && link.includes('T190000'));
      const download=owner.waitForEvent('download');
      await evening.locator('button').click();
      const ics=fs.readFileSync(await (await download).path(),'utf8');
      assert(ics.includes('BEGIN:VALARM') && ics.includes('T190000') && !ics.includes(id) && !ics.includes('Jamie'));
    }
    for(const page of [owner,friend]) assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && modal.scrollWidth<=modal.clientWidth+1));
    await owner.locator('.modal-close').click();
    await owner.locator('[aria-current=date]').click();
    assert.equal(await evening.count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS /code, today and Dec 13 offset, editable starters, private VoiceToSong link and author check, draft reply, evening ICS and Google');
  } finally {
    if (key) await fetch(base+'/api/calendars/'+id,{method:'DELETE',headers:{authorization:'Bearer '+key}});
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exit(1)});
