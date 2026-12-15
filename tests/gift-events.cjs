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
      if (req.method() !== 'GET') return route.abort();
      return route.continue();
    });
    await page.goto(base);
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
    console.log('PASS: single entrance, SPA and direct pricing impressions, gift preview, no gift content or recipient events.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
