const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
(async()=>{
 if(!process.env.WRANGLER_BIN)throw Error('Local D1 fixture configuration required.');
 const browser=await chromium.launch();const base='http://localhost:8788';
 const owner=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),guest=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];let id,key,orderId;
 for(const page of [owner,guest]){page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',route=>route.abort());}
 const sql=command=>execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',command],{stdio:'pipe'});
 try{
  await owner.goto(base);await owner.locator('#owner-name').fill('Gold entitlement fixture');await owner.locator('.create-cta').click();await owner.waitForURL('**/calendar/*');await owner.waitForSelector('.winter-scene');id=new URL(owner.url()).pathname.split('/').pop();key=await owner.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
  await owner.locator('.operation-sidebar [data-boutique]').click();await owner.waitForSelector('#buy-gold-calendar');assert(await owner.locator('#buy-gold-calendar').isDisabled());await owner.locator('.modal-close').click();
  await owner.goto(`${base}/calendar/${id}?purchase=${randomUUID()}`);await owner.waitForSelector('#purchase-message');await owner.waitForFunction(()=>document.querySelector('#purchase-message').textContent.includes('not available'));assert.equal(await owner.locator('.owned-gold').count(),0);await owner.locator('.modal-close').click();
  // Local fixtures, not Waffo payments. Test and production entitlements must stay isolated.
  const state=await (await owner.request.get(`${base}/api/shop/status`)).json();assert(['test','prod'].includes(state.environment));
  const wrongEnvironment=state.environment==='test'?'prod':'test';
  orderId=randomUUID();sql(`INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at) VALUES('${orderId}','${id}','calendar_gold','${wrongEnvironment}',799,'paid','2026-12-03T00:00:00Z'); INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id,active) VALUES('${id}','calendar_gold','${wrongEnvironment}','${orderId}',1);`);
  await owner.goto(`${base}/calendar/${id}`);await owner.waitForSelector('.winter-scene');assert.equal(await owner.locator('.owned-gold').count(),0,'An entitlement from the other environment must not decorate this calendar');
  sql(`UPDATE shop_orders SET environment='${state.environment}' WHERE id='${orderId}'; UPDATE calendar_entitlements SET environment='${state.environment}' WHERE order_id='${orderId}';`);
  await owner.goto(`${base}/calendar/${id}`);await owner.waitForSelector('.owned-gold');assert.equal(await owner.locator('[data-door]').count(),24);
  await owner.locator('.operation-sidebar [data-boutique]').click();await owner.locator('.village-picker').waitFor();assert((await owner.locator('#modal-content').innerText()).includes('Choose your village'));assert.equal(await owner.locator('#buy-gold-calendar').count(),0);await owner.locator('.modal-close').click();
  await guest.goto(`${base}/calendar/${id}`);await guest.waitForSelector('.owned-gold');await guest.reload();await guest.waitForSelector('.owned-gold');
  await guest.locator('.operation-sidebar [data-boutique]').click();await guest.locator('#owned-gold-done').waitFor();assert((await guest.locator('#modal-content').innerText()).includes('owns this look'));assert.equal(await guest.locator('#buy-gold-calendar').count(),0);await guest.locator('#owned-gold-done').click();
  sql(`UPDATE calendar_entitlements SET active=0 WHERE order_id='${orderId}';`);
  await guest.reload();await guest.waitForSelector('.winter-scene');assert.equal(await guest.locator('.owned-gold').count(),0);assert.equal(await guest.locator('[data-door]').count(),24);await guest.locator('#fill-next').click();await guest.waitForSelector('#note-form');assert(await guest.locator('#note-body').isVisible());
  assert.deepEqual(errors,[]);console.log('PASS: real Pages/D1 paid-appearance fixture persists for maker and friend; test/prod entitlements isolated; false success URL grants nothing; unconfigured purchase disabled; owned style does not resell; revocation keeps all 24 gifts and free note flow. No real payment was made.');
 }finally{
  if(orderId){sql(`DELETE FROM calendar_entitlements WHERE order_id='${orderId}'; DELETE FROM shop_orders WHERE id='${orderId}';`);}
  if(id&&key)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${key}`}});
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
