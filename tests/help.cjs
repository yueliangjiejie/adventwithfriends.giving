const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch();
 const base=process.env.TEST_URL||'http://localhost:8788';
 const owner=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 const guest=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];let id,key;
 for(const page of [owner,guest]){page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',r=>r.abort());}
 const noEmoji=async page=>assert(!/(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u.test(await page.locator('body').innerText()),'UI still contains an emoji');
 try{
  fs.mkdirSync('docs/previews',{recursive:true});
  if(fs.existsSync('docs/previews/calendar-first-desktop.png'))fs.copyFileSync('docs/previews/calendar-first-desktop.png','docs/previews/before-help-desktop.png');
  await owner.goto(base);await owner.waitForSelector('.top-nav [data-help]');await noEmoji(owner);
  await owner.locator('.top-nav [data-help]').click();
  assert.equal(await owner.getByRole('dialog',{name:'Help & little answers'}).count(),1);
  assert(await owner.locator('.help-question').first().evaluate(el=>el.open));
  await noEmoji(owner);
  await owner.locator('.help-question').nth(2).locator('summary').click();
  assert(await owner.locator('.help-question').nth(2).evaluate(el=>el.open));
  assert.equal(await owner.locator('.help-question').first().evaluate(el=>el.open),false);
  await owner.screenshot({path:'docs/previews/help-desktop.png'});
  await owner.keyboard.press('Escape');assert.equal(await owner.locator('#modal').evaluate(el=>el.open),false);
  assert(await owner.locator('.top-nav [data-help]').evaluate(el=>el===document.activeElement));
  await owner.locator('.top-nav [data-help]').click();
  await owner.locator('#help-continue').click();assert(await owner.locator('#owner-name').evaluate(el=>el===document.activeElement));
  for(const width of [390,320]){
   await owner.setViewportSize({width,height:844});await owner.evaluate(()=>scrollTo(0,0));
   const button=await owner.locator('.top-nav [data-help]').boundingBox();assert(button.height>=44);assert(button.y>=0&&button.y<200);
   await owner.locator('.top-nav [data-help]').click();assert(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const cta=await owner.locator('#help-continue').boundingBox();assert(cta.y>=0&&cta.y+cta.height<844);
   for(const summary of await owner.locator('.help-question summary').all())assert((await summary.boundingBox()).height>=44);
   if(width===390)await owner.screenshot({path:'docs/previews/help-mobile.png'});
   await owner.locator('#help-continue').click();assert(await owner.locator('#owner-name').evaluate(el=>el===document.activeElement));
  }
  await owner.locator('#owner-name').fill('Help check');await owner.locator('.create-cta').click();await owner.waitForURL('**/calendar/*');await owner.waitForSelector('#delete-calendar');
  id=new URL(owner.url()).pathname.split('/').pop();key=await owner.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
  await owner.locator('.nearby-help').click();await owner.locator('[data-help-owner]').click();assert(await owner.locator('#saved-recovery-code[readonly]').isVisible());
  assert.equal(await owner.locator('#modal').getAttribute('aria-labelledby'),null);await owner.locator('.modal-close').click();
  await owner.locator('.nearby-help').click();assert((await owner.locator('#help-continue').innerText()).includes('Back to my gifts'));await owner.locator('#help-continue').click();assert.equal(await owner.locator('#modal').evaluate(el=>el.open),false);
  await guest.goto(owner.url());await guest.waitForSelector('#fill-next');await noEmoji(guest);
  await guest.locator('.nearby-help').click();await guest.locator('[data-help-owner]').click();assert(await guest.locator('#owner-login-form').isVisible());await guest.locator('.modal-close').click();
  await guest.locator('.nearby-help').click();await guest.locator('#help-continue').click();await guest.waitForSelector('#note-form');await noEmoji(guest);
  assert.equal(await guest.locator('.sticker-choice .illustrated-sticker').count(),6);
  assert.equal(await guest.getByRole('radio',{name:'Cozy cocoa'}).count(),1);
  await guest.getByRole('radio',{name:'Cozy cocoa'}).check();
  assert(await guest.getByRole('radio',{name:'Cozy cocoa'}).isChecked());
  assert.equal(await guest.getByRole('radio',{name:'Christmas gift',exact:true}).isChecked(),false);
  await guest.waitForFunction(()=>getComputedStyle(document.querySelector('[aria-label="Cozy cocoa"]+span')).borderTopWidth==='2px');
  await guest.screenshot({path:'docs/previews/refined-stickers-mobile.png'});
  const sprite=await guest.request.get(`${base}/vendor/tabler/sprite.svg`);assert(sprite.ok());assert((await sprite.text()).includes('id="mood-happy"'));
  assert.deepEqual(errors,[]);
  console.log('PASS: nearby/header Help, labelled modal, accordion, Escape/focus return, home/owner/guest footer actions, recovery handoff, 320/390 mobile targets, no UI emoji, six accessible SVG stickers.');
 }finally{
  if(id&&key)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${key}`}});
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
