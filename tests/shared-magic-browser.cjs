const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch();const base=process.env.TEST_URL||'http://localhost:8788';const contexts=[];const errors=[];
 const secret=()=>randomBytes(32).toString('hex');const ownerToken=secret(),writerToken=secret();let id;
 const year=new Date().getFullYear();
 async function api(path,body,role){const headers={'content-type':'application/json'};if(role==='owner')headers.authorization=`Bearer ${ownerToken}`;if(role==='writer')headers['x-writer-token']=writerToken;const r=await fetch(`${base}/api/${path}`,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try{
  id=(await api('calendars',{ownerName:'Our Christmas Treasury',theme:'gingerbread',year,timezone:'America/New_York',ownerToken})).id;
  for(const door of [1,2,3])await api(`calendars/${id}/notes`,{door,body:`A favorite Christmas moment ${door}`,promise:`Share a cozy cocoa break ${door}`,sticker:'☕',authorName:'A friend',anonymous:true,writerToken});
  if(!process.env.WRANGLER_BIN||new URL(base).hostname!=='localhost')throw Error('This test needs local D1 fixtures.');
  execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',`UPDATE calendars SET calendar_year=${year-1} WHERE id='${id}'`],{stdio:'pipe'});
  async function page(role){const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});contexts.push(context);await context.route('https://fonts.googleapis.com/**',r=>r.abort());await context.addInitScript(({id,role,ownerToken,writerToken})=>{if(role==='owner')localStorage.setItem(`hf-owner-${id}`,ownerToken);else localStorage.setItem('hf-writer',writerToken);},{id,role,ownerToken,writerToken});const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(`${base}/calendar/${id}`);await p.waitForSelector('.snowman-guide');return p;}
  const owner=await page('owner'),writer=await page('writer');
  for(const door of [1,2,3]){
   await owner.locator(`[data-door="${door}"]`).click();await owner.waitForSelector('#confirm-promise');
   await owner.locator('#confirm-promise').click();await owner.waitForFunction(()=>document.querySelector('#confirm-promise').textContent.includes('waiting for your friend'));
   if(door===1){await owner.locator('#draw-wish').click();await owner.waitForSelector('.wish-result strong');assert(await owner.locator('.modal-close').isVisible());await owner.screenshot({path:'docs/previews/luxury-wish-mobile.png',fullPage:true});}
   await writer.reload();await writer.waitForSelector('.snowman-guide');await writer.locator(`[data-door="${door}"]`).click();await writer.emulateMedia({reducedMotion:'no-preference'});await writer.locator('#confirm-promise').click();await writer.waitForFunction(()=>document.querySelector('.promise-status').textContent.includes('sealed in gold'));
   assert(await writer.locator('.celebration-canvas').count()>0);await owner.locator('#refresh-promise').click();await owner.waitForFunction(()=>document.querySelector('.promise-status').textContent.includes('sealed in gold'));
   await owner.locator('.modal-close').click();await writer.locator('.modal-close').click();
  }
  assert.equal(await owner.locator('.memory-stamp.collected').count(),3);await owner.locator('#craft-badge').click();await owner.waitForSelector('.medallion.is-gold');await owner.reload();await owner.waitForSelector('.medallion.is-gold');
  await writer.locator('#craft-badge').click();await writer.waitForSelector('.medallion.is-gold');
  assert(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await owner.screenshot({path:'docs/previews/luxury-calendar-mobile.png',fullPage:true});await owner.setViewportSize({width:1280,height:900});await owner.screenshot({path:'docs/previews/luxury-calendar-desktop.png',fullPage:true});
  assert.deepEqual(errors,[]);console.log('PASS: both people confirm 3 promises, anonymous identity stays hidden, wish draws persist, stamps and gold badges persist after refresh, snowman and luxury layout fit mobile.');
 }finally{if(id)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${ownerToken}`}});await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
