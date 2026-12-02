const{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/')&&r.method()!=='GET')writes.push(r.url());});await page.route('https://fonts.googleapis.com/**',r=>r.abort());
 try{
  await page.goto('http://localhost:8788/#how-it-works');await page.waitForSelector('.guide-phone img');await page.locator('#how-it-works').scrollIntoViewIfNeeded();assert.equal(await page.locator('.guide-step').count(),4);
  await page.waitForFunction(()=>[...document.querySelectorAll('.guide-phone img')].every(i=>i.complete&&i.naturalWidth>0));
  assert((await page.locator('#guide-heading').innerText()).includes('Four simple steps'));
  for(const width of [1280,813,390,320]){
   await page.setViewportSize({width,height:863});
   const sizes=await page.locator('.guide-heading').evaluate(el=>({title:parseFloat(getComputedStyle(el.querySelector('h2')).fontSize),tagline:parseFloat(getComputedStyle(el.querySelector('.guide-tagline')).fontSize)}));
   assert(sizes.title>=sizes.tagline*2,'Functional four-step heading must dominate the small mood line');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===813)await page.locator('#how-it-works').screenshot({path:'docs/previews/how-it-works-813.png'});
  }
  await page.setViewportSize({width:1280,height:900});await page.locator('#how-it-works').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  assert((await page.locator('#how-it-works').boundingBox()).y>=-5);await page.locator('#how-it-works').screenshot({path:'docs/previews/how-it-works-desktop.png'});
  await page.locator('[data-guide-screen="2"]').click();await page.waitForSelector('.guide-enlarged-image');assert((await page.locator('.modal-inner').textContent()).includes('EXAMPLE DATA'));await page.locator('.modal-close').click();
  await page.locator('[data-guide-action="1"]').click();assert((await page.locator('.invite-example').textContent()).includes('Example invitation'));await page.locator('[data-guide-create]').click();assert(await page.locator('#owner-name').evaluate(el=>el===document.activeElement));
  await page.locator('[data-guide-action="2"]').click();assert((await page.locator('.modal-inner').textContent()).includes('NOTHING WILL BE SENT'));await page.locator('#practice-note-body').fill('x'.repeat(201));await page.locator('#practice-note-form .button').click();assert(await page.locator('#practice-note-form').isVisible());
  await page.locator('#practice-note-body').fill('Thanks for the cocoa! <b>My friend</b>');await page.locator('#practice-note-form .button').click();await page.waitForSelector('.letter-paper');assert((await page.locator('.letter-paper').textContent()).includes('<b>My friend</b>'));assert.equal(await page.locator('.letter-paper b').count(),0);await page.locator('[data-guide-create]').click();assert(await page.locator('#owner-name').evaluate(el=>el===document.activeElement));
  await page.locator('[data-guide-action="3"]').click();await page.waitForSelector('.letter-paper');assert((await page.locator('.modal-inner').textContent()).includes('EXAMPLE GIFT'));await page.locator('.modal-close').click();
  await page.locator('#guide-create-calendar').click();assert(await page.locator('#owner-name').evaluate(el=>el===document.activeElement));assert.equal(writes.length,0);
  await page.waitForFunction(()=>!document.querySelector('.toast.visible'));
  for(const width of [390,320]){await page.setViewportSize({width,height:844});await page.locator('#how-it-works').scrollIntoViewIfNeeded();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('.guide-step').count(),4);if(width===390)await page.locator('#how-it-works').screenshot({path:'docs/previews/how-it-works-mobile.png'});}
  assert.deepEqual(errors,[]);console.log('PASS: real guide images, four actionable steps, hash entry, screen enlargement, invitation, practice validation/escaping, return to creation, no API writes, 390/320 responsive layout.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
