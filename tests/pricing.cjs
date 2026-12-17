const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
 const base=process.env.TEST_URL||'http://localhost:8788';
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 const errors=[],writes=[];let id,key;
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>{if(request.url().includes('/api/')&&request.method()!=='GET')writes.push(request.url());});
 await page.route('https://fonts.googleapis.com/**',route=>route.abort());
 try{
  const response=await page.goto(`${base}/pricing`);assert.equal(response.status(),200);
  await page.waitForSelector('.pricing-intro [data-pricing-create]');assert.equal(await page.title(),'Advent With Friends Pricing | Free Calendar & Gifts From $2.99');
  const html=await response.text();assert(html.includes('<title>Advent With Friends Pricing | Free Calendar & Gifts From $2.99</title>'));
  assert(html.includes('property="og:url" content="https://adventwithfriends.giving/pricing"'));
  for(const selector of ['#free-plan-title','#pricing-faq-title','.plan-availability>span']){
   const brightness=await page.locator(selector).evaluate(el=>{const [r,g,b]=getComputedStyle(el).color.match(/\d+/g).map(Number);return(.2126*r+.7152*g+.0722*b)/255;});
   assert(brightness<.4,selector+' needs dark, readable text on paper');
  }
  const summary=await page.locator('.pricing-faq summary').first().boundingBox(),toggle=await page.locator('.pricing-faq .help-toggle').first().boundingBox();
  assert(toggle.x+toggle.width>summary.x+summary.width-20,'FAQ toggle belongs at the right edge');
  assert.equal(await page.locator('.price-card').count(),2);assert.equal(await page.locator('.plan-price strong').innerText(),'$0');
  assert((await page.locator('.pricing-disclosure').innerText()).includes('live checkout is not open'));
  assert.equal(await page.locator('[data-pricing-buy]').count(),0);
  assert.equal(await page.locator('.gift-options b').filter({hasText:'Preview only'}).count(),3);
  assert.match(await page.locator('.shop-payment-flow').innerText(),/Create gift link/);
  assert.match(await page.locator('.pricing-included').innerText(),/private countdown/i);
  assert.equal(await page.locator('.price-card-free a[href="/demo"]').count(),1);
  assert.equal(await page.locator('.shop-payment-flow a[href="/terms#refunds"]').count(),1);
  assert.match(await page.locator('.shop-payment-flow').innerText(),/before confirming/i);
  assert((await page.locator('.boutique-sale-status').innerText()).includes('checkout is not open'));
  assert.equal(await page.locator('.top-nav [data-pricing-link]').count(),1,'Pricing is easy to find while purchases are clearly marked as not open');
  for(const [sku,amount] of [['snowflakes_20','$4.99'],['snowflakes_45','$9.99'],['snowflakes_100','$19.99'],['wrap_gold','$2.99'],['wrap_frosted','$4.99'],['wrap_aurora','$9.99'],['wrap_deluxe','$19.99'],['calendar_gold','$7.99']])assert((await page.locator(`[data-shop-product="${sku}"]`).innerText()).includes(amount));
  assert((await page.locator('.shop-payment-flow').innerText()).includes('Waffo'));
  assert((await page.locator('.shop-sales-status').innerText()).includes('checkout is not open'));
  assert.equal(await page.locator('main img').count(),0,'Pricing should describe scope and price without revealing the paid scenes');
  for(const width of [1280,813,390,320]){
   await page.setViewportSize({width,height:863});await page.evaluate(()=>scrollTo(0,0));
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overflow at ${width}`);
   const free=await page.locator('.pricing-intro [data-pricing-create]').boundingBox();
   assert(free && free.y+free.height<700,'Free creation is visible before scrolling');
   assert(await page.locator('.site-footer [data-pricing-link]').isVisible());
   const navigation=await page.locator('.top-nav').boundingBox();assert(navigation.x+navigation.width<=width);
   if(width===1280||width===390){fs.mkdirSync('docs/previews',{recursive:true});await page.screenshot({path:`docs/previews/pricing-${width}.png`,fullPage:true});}
  }
  await page.locator('.pricing-faq summary').first().click();assert(await page.locator('.pricing-faq details').first().evaluate(el=>el.open));
  await page.locator('.top-nav [data-help]').click();await page.waitForSelector('.help-sheet');await page.locator('#help-continue').click();await page.waitForSelector('#owner-name');assert(await page.locator('#owner-name').evaluate(el=>el===document.activeElement));
  await page.locator('.site-footer [data-pricing-link]').click();await page.waitForSelector('#pricing-title');
  await page.setViewportSize({width:1280,height:900});
  await page.locator('[data-global-boutique]').click();await page.waitForSelector('#try-velvet');assert.equal(new URL(page.url()).pathname,'/');
  await page.locator('#try-velvet').click();assert(await page.locator('.gift-board').evaluate(el=>el.classList.contains('preview-velvet')));
  await page.locator('.style-preview-notice button').click();assert.equal(await page.locator('.preview-velvet').count(),0);
  assert.equal(writes.length,0,'Pricing, Help and style preview must not create data or payment requests');
  await page.locator('.boutique-pricing-link').click();await page.waitForSelector('#pricing-title');
  await page.route('**/api/shop/status',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({salesOpen:true,environment:'prod',availableSkus:['calendar_gold']})}));
  await page.reload();await page.waitForSelector('[data-pricing-buy]');
  assert.match(await page.locator('[data-gift-choice=calendar_gold] b').innerText(),/\$7.99/);
  assert.match(await page.locator('[data-gift-choice=wrap_gold] b').innerText(),/Preview only/);
  assert((await page.locator('[data-pricing-buy]').innerText()).includes('$7.99'));
  await page.locator('[data-pricing-buy]').click();await page.waitForSelector('#owner-name');
  await page.locator('#owner-name').fill('Pricing check');await page.locator('.create-cta').click();await page.waitForURL('**/calendar/*');await page.waitForSelector('#delete-calendar');
  await page.waitForSelector('#buy-gold-calendar:not([disabled])');
  assert((await page.locator('#buy-gold-calendar').innerText()).includes('$7.99'));
  await page.locator('.modal-close').click();
  id=new URL(page.url()).pathname.split('/').pop();key=await page.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
  await page.locator('.site-footer [data-pricing-link]').click();await page.waitForSelector('[data-pricing-return]');
  await page.reload();await page.waitForSelector('[data-pricing-return]');
  await page.locator('[data-pricing-buy]').click();await page.waitForSelector('#buy-gold-calendar:not([disabled])');assert.equal(new URL(page.url()).pathname,`/calendar/${id}`);assert(await page.locator('#delete-calendar').isVisible());
  await page.locator('.modal-close').click();
  await page.locator('.site-footer [data-pricing-link]').click();await page.waitForSelector('#pricing-title');
  await page.locator('[data-pricing-return]').click();await page.waitForSelector('#delete-calendar');assert.equal(new URL(page.url()).pathname,`/calendar/${id}`);
  await page.locator('.site-footer [data-pricing-link]').click();await page.waitForSelector('#pricing-title');
  await page.goBack();await page.waitForSelector('#delete-calendar');assert.equal(await page.title(),'Your Advent Calendar — Advent With Friends');
  await page.goForward();await page.waitForSelector('#pricing-title');assert.equal(await page.title(),'Advent With Friends Pricing | Free Calendar & Gifts From $2.99');
  await page.locator('.shop-payment-flow a[href="/terms#refunds"]').click();
  assert.match(await page.locator('#refunds').innerText(),/Refunds and cancellations/);
  await page.goto(base+'/pricing');
  await page.locator('.pricing-intro [data-pricing-create]').waitFor();
  await page.locator('.price-card-free a[href="/demo"]').click();
  await page.locator('[data-door="1"]').click({timeout:7000});
  assert.match(await page.locator('.letter-paper p').first().innerText({timeout:5000}),/tree lighting/i);
  const group=await page.goto(base+'/advent-calendar-for-group-chat?utm_source=sample');
  assert.equal(group.status(),200);
  assert.equal(page.url(),base+'/group-advent-calendar?utm_source=sample');
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://adventwithfriends.giving/group-advent-calendar');
  assert.equal(await page.locator('a[href="/#make-calendar"]').count(),1);
  await page.locator('.seo-related a[href="/how-it-works/"]').click();
  assert.match(await page.title(),/4 Steps/);
  assert.equal(await page.locator('h2').filter({hasText:/^Step [1-4]/}).count(),4);
  assert.deepEqual(errors,[]);
  console.log('PASS: direct /pricing metadata, honest closed-sale state, gold purchase CTA only for production-ready status, 1280/813/390/320 layout, purchase-first calendar creation and maker return, preview/restore, history and owner identity preserved. No payment request was made.');
 }finally{
  if(id&&key)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${key}`}});
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exit(1)});
