const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {getPlatformProxy} = require('wrangler');
const {randomUUID} = require('node:crypto');
const origin = process.env.TEST_URL || 'http://localhost:8788';
assert.match(origin,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

(async()=>{
  const status=await (await fetch(origin+'/api/shop/status')).json();
  assert.equal(status.environment,'test');assert.equal(status.salesOpen,false);
  const {handleCommerce}=await import('../functions/_lib/commerce.js');
  const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
  const db=proxy.env.DB, sessions=new Map(), errors=[];
  const env={DB:db,PUBLIC_ORIGIN:origin,WAFFO_ENVIRONMENT:'test',WAFFO_CREDENTIAL_ENVIRONMENT:'test',WAFFO_SALES_ENABLED:'true',
    WAFFO_MERCHANT_ID:'fixture',WAFFO_PRIVATE_KEY:'fixture',WAFFO_STORE_ID:'fixture',
    WAFFO_PRODUCT_IDS:JSON.stringify(Object.fromEntries(status.supportedSkus.map(sku=>[sku,'fixture-'+sku])))};
  const service={
    async create(_,params,id){sessions.set(id,params);return {sessionId:'fixture-'+id,checkoutUrl:'https://pancake.waffo.ai/fixture/'+id};},
    verify(_,raw){return JSON.parse(raw);}
  };
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const maker=await browser.newPage(), friend=await browser.newPage({viewport:{width:320,height:760},reducedMotion:'reduce'});
  let calendarId;
  const pay=async()=>{
    await friend.waitForURL('https://pancake.waffo.ai/fixture/*');
    const id=friend.url().split('/').pop(), params=sessions.get(id);
    const amount=params.priceSnapshot.amount;
    const payload={mode:'test',storeId:'fixture',eventType:'order.completed',eventId:randomUUID(),
      data:{orderId:'provider-'+id,orderMerchantExternalId:id,currency:'USD',orderMetadata:params.metadata,
        chargedAmount:amount,listPrice:{total:amount},orderStatus:'completed',paymentStatus:'succeeded'}};
    const response=await handleCommerce(new Request(origin+'/api/shop/webhook',{method:'POST',body:JSON.stringify(payload)}),env,service);
    assert.equal(response.status,200,await response.text());
    await friend.goto(params.successUrl);
  };
  try {
    for(const page of [maker,friend]) {
      page.setDefaultTimeout(8000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',async route=>{
        const req=route.request(), url=new URL(req.url());
        if(url.hostname==='pancake.waffo.ai')return route.fulfill({contentType:'text/html',body:'Local checkout fixture'});
        if(url.origin!==origin)return route.abort();
        if(!['/api/shop/status','/api/shop/checkout'].includes(url.pathname))return route.continue();
        const response=await handleCommerce(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()}),env,service);
        return route.fulfill({status:response.status,json:await response.json()});
      });
    }
    await maker.goto(origin);await maker.locator('#owner-name').fill('Robin');await maker.locator('.create-cta').click();
    await maker.locator('#delete-calendar').waitFor();
    calendarId=await maker.evaluate(()=>calendar.id);
    await friend.goto(origin+'/calendar/'+calendarId);
    await friend.locator('.operation-sidebar [data-boutique]').click();
    assert.equal(await friend.locator('#buy-gold-calendar').count(),0);
    await friend.locator('.modal-close').click();
    await friend.locator('[data-door="24"]').click();
    const body='My private message <img src=x> '+ 'x'.repeat(120);
    await friend.locator('#note-body').fill(body);await friend.locator('#anonymous').check();
    await friend.locator('#note-form button[type=submit]').click();
    await friend.locator('#post-send-wrap').click();
    await friend.locator('.wrap-example').waitFor();
    assert.equal(await friend.locator('.wrap-example').textContent(),body);
    assert.equal(await friend.locator('.wrap-example img').count(),0);
    assert.match(await friend.locator('.wrapping-status').textContent(),/need [0-9]+ more/);
    await friend.locator('#buy-note-snowflakes').click();
    await friend.locator('#return-to-sent-note').click();
    await friend.locator('#note-wrapping').selectOption('wrap_deluxe');
    await friend.locator('#deluxe-scene').selectOption('hot_cocoa');
    assert(await friend.locator('#modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(sessions.size,0);
    await friend.locator('#buy-note-wrap').click();await pay();
    await friend.locator('#apply-note-wrap').waitFor();
    assert((await friend.locator('#apply-note-wrap').boundingBox()).height<90);
    assert.equal(await friend.locator('#deluxe-scene').inputValue(),'hot_cocoa');
    assert.equal(await friend.locator('.wrap-example').textContent(),body);
    assert.equal(await friend.evaluate(()=>calendar.doors[23].wrapping),null);
    await friend.locator('#apply-note-wrap').click();
    await friend.locator('.premium-note-banner').waitFor();
    assert.equal(await friend.locator('#post-send-wrap').count(),0);
    assert.equal(await friend.evaluate(()=>calendar.doors[23].wrapping.scene),'hot_cocoa');
    await friend.locator('#post-send-gold').click();
    await friend.locator('#buy-gold-calendar').click();await pay();
    await friend.locator('.owned-gold').waitFor();
    assert.equal(await friend.evaluate(()=>calendar.owner),false);
    assert.equal(await friend.locator('#delete-calendar').count(),0);
    await maker.reload();await maker.locator('.owned-gold').waitFor();
    assert.equal(await maker.evaluate(()=>calendar.owner),true);
    assert.equal(await maker.evaluate(()=>calendar.filledCount),1);
    await friend.locator('[data-door="23"]').click();
    await friend.locator('#note-body').fill('Another note, another door.');
    await friend.locator('#anonymous').check();
    await friend.locator('#note-form button[type=submit]').click();
    await friend.locator('#post-send-wrap').click();
    await friend.locator('#note-wrapping').selectOption('wrap_aurora');
    await friend.locator('#buy-note-snowflakes').click();
    await friend.locator('[data-buy-pack="snowflakes_20"]').click();await pay();
    await friend.locator('#apply-note-wrap').waitFor();
    assert.equal(await friend.locator('#wrapping-payment').inputValue(),'snowflakes');
    assert.equal(await friend.locator('#note-wrapping').inputValue(),'wrap_aurora');
    await friend.locator('#apply-note-wrap').click();
    await friend.locator('.premium-note-banner').waitFor();
    assert.equal(await friend.evaluate(()=>calendar.doors[22].wrapping.sku),'wrap_aurora');
    assert.equal(await friend.evaluate(()=>calendar.doors[23].wrapping.scene),'hot_cocoa');
    assert.equal(sessions.size,3);
    assert.deepEqual(errors,[]);
    console.log('PASS: 320px sent-note preview, Deluxe and snowflake pack checkout recovery, explicit spending on the original note, friend Gold and maker access. Local payment fixtures only.');
  } finally {
    await browser.close();
    if(calendarId)await db.batch([
      db.prepare('DELETE FROM snowflake_spends WHERE note_id IN (SELECT id FROM notes WHERE calendar_id=?)').bind(calendarId),
      db.prepare('DELETE FROM calendars WHERE id=?').bind(calendarId),
      db.prepare('DELETE FROM snowflake_rewards WHERE calendar_id=?').bind(calendarId)
    ]);
    for(const id of sessions.keys())await db.batch([
      db.prepare("DELETE FROM shipsite_events WHERE json_extract(props,'$.order_id')=?").bind(id),
      ...['shop_spends','shop_grants','shop_events'].map(table=>db.prepare('DELETE FROM '+table+' WHERE order_id=?').bind(id)),
      db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id)
    ]);
    await proxy.dispose();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
