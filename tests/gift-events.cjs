const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const events = [];
  try {
    page.setDefaultTimeout(5000);
    // Exercise normal measurements only against the isolated local page and intercepted intake.
    await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{value:false}));
    await page.route('**/*',route=>{
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/api/_site/events') {
        events.push(req.postDataJSON()); return route.fulfill({json:{recorded:true}});
      }
      if (url.pathname === '/api/shop/status') return route.fulfill({json:{salesOpen:true,environment:'prod',availableSkus:['wrap_gold']}});
      if (url.pathname === '/api/gifts') return route.fulfill({status:404,json:{error:'Unavailable'}});
      if (/^\/api\/calendars\/[a-f0-9]{16}\/notes$/.test(url.pathname) && req.method()==='POST') return route.continue();
      if (req.method() !== 'GET') return route.abort();
      return route.continue();
    });
    await page.goto(base+'/?days=12');
    await page.locator('.top-nav [data-pricing-link]').click();
    await page.locator('[data-shop-buy=wrap_gold]').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>window.__shipsiteEvents.some(e=>e.name==='paywall_shown'));
    await page.reload();
    await page.locator('[data-shop-buy=wrap_gold]').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>window.__shipsiteEvents.some(e=>e.name==='paywall_shown'));
    await page.locator('.pricing-intro .direct-entry').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>window.__shipsiteEvents.some(e=>e.name==='gift_shown'));
    await page.locator('.pricing-intro .direct-entry').click();
    await page.locator('[name=to]').fill('ExampleRecipient');
    await page.locator('[name=from]').fill('ExampleSender');
    await page.locator('textarea').fill('SampleSecret');
    await page.locator('[type=submit]').click();
    await page.locator('#controls .action').waitFor();
    await page.goto(base+'/gift#11111111-1111-4111-8111-111111111111');
    await page.getByText('Unavailable',{exact:true}).waitFor();
    assert.deepEqual(events.filter(e=>e.name==='page_view').map(e=>e.path),['/','/pricing','/pricing','/gift']);
    assert.equal(events.filter(e=>e.name==='paywall_shown' && e.props.offer_id==='wrap_gold').length,3);
    assert.equal(events.filter(e=>e.name==='task_complete').length,1);
    assert.deepEqual(events.filter(e=>e.name==='gift_selected').map(e=>e.props.offer_id),['wrap_gold']);
    assert(events.some(e=>e.name==='gift_shown' && e.props.offer_id==='wrap_gold'));
    assert.doesNotMatch(JSON.stringify(events),/SampleSecret|ExampleSender|ExampleRecipient|11111111|purchase/);
    assert(!events.some(e=>e.props.operation==='shared_calendar'),'A URL preset is not user input');
    await page.goto(base+'/pricing');
    const free = page.locator('.pricing-intro [data-pricing-create]');
    await free.waitFor();
    assert.equal(await free.count(),1);
    await free.click();
    await page.locator('#owner-name').fill('PrivateName');
    await page.locator('#owner-name').fill('PrivateNameAgain');
    let attempts=0;
    await page.route(base+'/api/calendars',route=>++attempts===1
      ? route.fulfill({status:503,json:{error:'Test unavailable'}}) : route.continue());
    await page.locator('.create-cta').click();
    await page.locator('.create-cta:enabled').waitFor();
    const tasks=()=>events.filter(e=>e.props.operation==='shared_calendar').map(e=>e.name);
    assert.deepEqual(tasks(),['task_start','task_fail']);
    await page.locator('.create-cta').click();
    await page.waitForURL('**/calendar/*');
    await page.locator('#delete-calendar').waitFor();
    assert.equal(await page.locator('.calendar-control-panel a[href^="mailto:"]').getAttribute('href'),'mailto:hello@adventwithfriends.giving?subject=Calendar%20feedback');
    assert.deepEqual(tasks(),['task_start','task_fail','task_complete']);
    assert.equal(events.filter(e=>e.name==='calendar_created').length,1);
    assert.equal(events.filter(e=>e.name==='free_calendar_selected').length,1);
    const id=new URL(page.url()).pathname.split('/').pop();
    await page.evaluate(id=>localStorage.removeItem('hf-owner-'+id),id);
    await page.reload();
    await page.locator('[data-door="24"]').click();
    await page.locator('#note-body').fill('PrivateNote');
    await page.locator('#anonymous').check();
    await page.locator('#note-form button[type=submit]').click();
    await page.locator('#modal-make-calendar').waitFor();
    assert.deepEqual(events.filter(e=>e.props.operation==='calendar_note').map(e=>e.name),['task_start','task_complete']);
    assert(!JSON.stringify(events).includes(id));
    assert.doesNotMatch(JSON.stringify(events),/PrivateName|PrivateNote|ownerToken|ownerPassword/);
    console.log('PASS: pricing, gift preview, calendar retry, saved note, anonymous event counts and private recipient.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
