const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

(async () => {
  const base = process.env.TEST_URL || 'http://localhost:8788';
  assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const status = await (await fetch(base+'/api/shop/status')).json();
  assert.equal(status.environment,'test');
  assert.equal(status.salesOpen,false);
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const makePage = width => browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const maker = await makePage(320), friend = await makePage(390);
  const errors = [];
  try {
    for (const page of [maker,friend]) {
      page.setDefaultTimeout(6000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',r=>new URL(r.request().url()).origin===base ? r.continue() : r.abort());
    }
    await maker.goto(base);
    await maker.locator('#owner-name').fill('Robin');
    await maker.locator('.create-cta').click();
    await maker.locator('#delete-calendar').waitFor();
    await maker.locator('#claim-snowflakes').click();
    await maker.locator('#snowflake-rewards').getByText('5 snowflakes',{exact:true}).waitFor();
    await maker.reload();
    await maker.locator('#snowflake-rewards').getByText('5 snowflakes',{exact:true}).waitFor();
    assert.equal(await maker.locator('#claim-snowflakes').count(),0);
    await friend.goto(maker.url());
    await friend.locator('[data-door="1"]').click();
    await friend.locator('#note-body').fill('Wishing you a cozy December!');
    await friend.locator('#anonymous').check();
    await friend.locator('#note-form button[type=submit]').click();
    await friend.locator('#snowflake-rewards').getByText('3 snowflakes',{exact:true}).waitFor();
    await friend.locator('.toast').getByText(/3 snowflakes/).waitFor();
    await maker.reload();
    const door = maker.locator('[data-door="1"]');
    await door.waitFor();
    const unlocked = await maker.evaluate(()=>calendar.doors[0].unlocked);
    if (unlocked) {
      await door.click();
      await maker.locator('#snowflake-rewards').getByText('6 snowflakes',{exact:true}).waitFor();
      await maker.locator('.letter-paper').waitFor();
      await maker.reload();
      await door.click();
      await maker.locator('.letter-paper').waitFor();
      await maker.locator('#snowflake-rewards').getByText('6 snowflakes',{exact:true}).waitFor();
    }
    // Keep the calendar session while switching away from this fixture's private wallet.
    const key = await maker.evaluate(()=>{
      const key = writerToken();
      localStorage.setItem('hf-writer',randomToken());
      return key;
    });
    await maker.reload();
    await maker.locator('#snowflake-rewards').getByText('0 snowflakes',{exact:true}).waitFor();
    assert.equal(await maker.locator('#claim-snowflakes').count(),0,'a different wallet cannot claim an already linked calendar');
    await maker.locator('#snowflake-rewards [data-wallet]').click();
    await maker.locator('.wallet-recovery summary').click();
    await maker.locator('#restore-wallet-key').fill(key);
    await maker.locator('#restore-wallet button').click();
    await maker.locator('#snowflake-rewards').getByText(unlocked?'6 snowflakes':'5 snowflakes',{exact:true}).waitFor();
    for (const page of [maker,friend]) {
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: mobile welcome claim, persistent balance, friend note and reward display.',unlocked ? 'Opening and replay passed.' : 'Opening skipped outside the season.');
  } finally {
    try {
      if (await maker.locator('#delete-calendar').count()) {
        await maker.evaluate(()=>api('calendars/'+calendar.id,{method:'DELETE',headers:paymentHeaders()}));
      }
    } finally { await browser.close(); }
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
