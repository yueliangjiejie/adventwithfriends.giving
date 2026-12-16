const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
 const base=process.env.TEST_URL||'http://localhost:8788';
 const reviewTested=Boolean(process.env.WRANGLER_BIN && new URL(base).hostname==='localhost');
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/New_York',reducedMotion:'reduce'});
 const guestContext=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles',reducedMotion:'reduce'});
 const owner=await context.newPage(),guest=await guestContext.newPage();const errors=[];let id,ownerKey;
 for(const p of [owner,guest]){p.on('pageerror',e=>errors.push(e.message));await p.route('https://fonts.googleapis.com/**',r=>r.abort());}
 try {
  await owner.goto(base);await owner.locator('#owner-name').fill('Launch check');await owner.locator('.recovery-details').evaluate(el=>el.open=true);await owner.locator('#owner-password').fill('browser-recovery-password');await owner.getByRole('button',{name:'Create my calendar'}).click();await owner.waitForURL('**/calendar/*');await owner.waitForSelector('.winter-scene');id=new URL(owner.url()).pathname.split('/').pop();ownerKey=await owner.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
  await guest.goto(owner.url());await guest.waitForSelector('.winter-scene');
  await guest.locator('[data-door="24"]').click();await guest.locator('#note-body').fill('A secret Christmas memory');await guest.locator('#anonymous').check();await guest.locator('[name="promise"]').evaluate(el=>el.closest('details').open=true);await guest.locator('[name="promise"]').fill('Hot cocoa together');await guest.getByRole('button',{name:'Leave it behind door 24'}).click();await guest.waitForSelector('#modal-make-calendar');await guest.locator('.modal-close').click();
  await guest.locator('[data-door="1"]').click();await guest.locator('#note-body').fill('Thanks for making this year brighter');await guest.locator('#author-name').fill('<b>Friend</b>');await guest.getByRole('button',{name:'Leave it behind door 1'}).click();await guest.waitForSelector('#modal-make-calendar');await guest.locator('.modal-close').click();
  await owner.reload();await owner.waitForSelector('.winter-scene');assert.equal(await owner.locator('.village-window.is-lit').count(),2);await owner.locator('[data-door="24"]').click();assert.equal(await owner.locator('.letter-paper').count(),0);
  await owner.locator('[data-door="1"]').click();await owner.waitForSelector('.letter-paper');assert((await owner.locator('.letter-signature').textContent()).includes('<b>Friend</b>'));assert.equal(await owner.locator('.letter-signature b').count(),0);await owner.getByRole('button',{name:'Love',exact:true}).click();await owner.waitForFunction(()=>document.querySelector('.reaction-row button[aria-pressed=true]')!==null);await owner.locator('#owner-reply').fill('Thanks, <b>friend</b>!');await owner.getByRole('button',{name:'Send a little reply'}).click();await owner.waitForSelector('#owner-reply-form button:text("Update my reply")');await owner.locator('.modal-close').click();
  await guest.reload();await guest.waitForSelector('.winter-scene');await guest.locator('[data-door="1"]').click();await guest.waitForSelector('.reaction-row');assert((await guest.locator('.reaction-row').textContent()).includes('responded: love'));assert((await guest.locator('.reply-received').textContent()).includes('Thanks, <b>friend</b>!'));assert.equal(await guest.locator('.reply-received b').count(),0);await guest.locator('.modal-close').click();
  const recover=await browser.newContext({reducedMotion:'reduce'});await recover.route('https://fonts.googleapis.com/**',r=>r.abort());const recoveryPage=await recover.newPage();await recoveryPage.goto(owner.url(),{waitUntil:'domcontentloaded'});await recoveryPage.locator('#owner-help').click();await recoveryPage.locator('#login-password').fill('browser-recovery-password');await recoveryPage.getByRole('button',{name:'Open as owner'}).click();await recoveryPage.waitForSelector('#delete-calendar');await recover.close();
  await owner.emulateMedia({reducedMotion:'no-preference'});
  await owner.locator('[data-door="2"]').click();await owner.waitForSelector('.present-stage');await owner.getByRole('button',{name:'Pull the ribbon'}).click();await owner.waitForSelector('.present-stage.is-unwrapped');await owner.locator('.modal-close').click();
  await owner.locator('#owner-help').click();await owner.waitForTimeout(1300);assert((await owner.locator('#modal-content').textContent()).includes('Open it on another device'));await owner.locator('.modal-close').click();
  await owner.locator('[data-door="2"]').click();await owner.getByRole('button',{name:'Skip animation'}).click();await owner.locator('#empty-invite').waitFor();assert.equal(await owner.locator('[data-ornaments]').innerText(),'2');assert((await owner.locator('#modal-content').textContent()).includes('No note here yet'));await owner.locator('.modal-close').click();
  await owner.emulateMedia({reducedMotion:'reduce'});
  assert(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));fs.mkdirSync('docs/previews',{recursive:true});await owner.screenshot({path:'docs/previews/live-local-mobile.png',fullPage:true});
  if(reviewTested) {
   const year=new Date().getFullYear();execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',`UPDATE calendars SET calendar_year=${year-1} WHERE id='${id}'; INSERT OR IGNORE INTO opened_doors(calendar_id,door) VALUES ${Array.from({length:24},(_,i)=>"('"+id+"',"+(i+1)+")").join(',')}`],{stdio:'pipe'});
   await owner.reload();await owner.waitForSelector('#review-all');assert.equal(await owner.locator('.tree-ornament').count(),24);await owner.locator('#review-all').click();await owner.waitForSelector('#modal-content .review-note');assert.equal(await owner.locator('#modal-content .review-note').count(),2);await owner.locator('.modal-close').click();
   // Exercise the download fallback consistently on browsers with native file sharing.
   await owner.evaluate(()=>Object.defineProperty(navigator,'canShare',{value:()=>false}));
   const downloaded=owner.waitForEvent('download',{timeout:10000});await owner.getByRole('button',{name:'Save our 24 days poster'}).click();const download=await downloaded;await download.saveAs('docs/previews/keepsake-poster.png');
  }
  await owner.setViewportSize({width:1280,height:900});await owner.screenshot({path:'docs/previews/live-local-desktop.png',fullPage:true});assert.deepEqual(errors,[]);
  console.log('PASS: real browser create, friend submission, anonymous locked promise, escaped author, owner reading, reaction and private reply round-trip, recovery and mobile fit.'+(reviewTested?' Review and PNG download also passed.':' Review and PNG download were not exercised on this host.'));
 } finally {
  if(id&&ownerKey)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${ownerKey}`}});
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
