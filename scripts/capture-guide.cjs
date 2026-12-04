// Capture the real local app with example data. Never use this to message real people.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {execFileSync}=require('node:child_process');
(async()=>{
 const base=process.env.TEST_URL||'http://localhost:8788';
 if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Guide capture is local-only.');
 const browser=await chromium.launch();let id,key;
 try {
  async function screen(){const context=await browser.newContext({viewport:{width:390,height:780},timezoneId:'America/New_York',reducedMotion:'reduce',deviceScaleFactor:1});await context.route('https://fonts.googleapis.com/**',r=>r.abort());return context.newPage();}
  async function cleanCapture(page){await page.addStyleTag({content:'body{background:#123b32!important}body:before,body:after,.snowfall{display:none!important}.modal::backdrop{background:#123b32!important;backdrop-filter:none!important}'});}
  const owner=await screen();await owner.goto(base);await cleanCapture(owner);await owner.locator('#owner-name').fill('Avery');await owner.locator('#make-calendar').scrollIntoViewIfNeeded();await owner.evaluate(()=>document.fonts.ready);await owner.waitForFunction(()=>[...document.querySelectorAll('.theme-emblem img')].every(image=>image.complete&&image.naturalWidth>0));await owner.screenshot({path:'docs/previews/guide-create.png'});
  await owner.locator('.create-cta').click();await owner.waitForURL('**/calendar/*');await owner.waitForSelector('.snowman-guide');await cleanCapture(owner);id=new URL(owner.url()).pathname.split('/').pop();key=await owner.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
  await owner.locator('.calendar-control-panel').scrollIntoViewIfNeeded();await owner.waitForFunction(()=>[...document.querySelectorAll('.gift-board .gift-art')].every(image=>image.complete&&image.naturalWidth>0));await owner.screenshot({path:'docs/previews/guide-share.png'});
  const friend=await screen();await friend.goto(owner.url());await cleanCapture(friend);await friend.locator('[data-door="1"]').click();await friend.waitForSelector('#note-form');await friend.locator('#note-body').fill('That snow-day walk still makes me smile. Same time next year?');await friend.locator('#author-name').fill('Sam');await friend.locator('[name="sticker"][value="☕"]').check();await friend.locator('#note-body').blur();await friend.waitForTimeout(300);await friend.screenshot({path:'docs/previews/guide-write.png'});
  await friend.locator('#note-form button[type=submit]').click();await friend.waitForSelector('#modal-make-calendar');
  await owner.reload();await owner.waitForSelector('.snowman-guide');await cleanCapture(owner);await owner.locator('[data-door="1"]').click();await owner.waitForSelector('.letter-paper');await owner.waitForTimeout(300);await owner.screenshot({path:'docs/previews/guide-open.png'});
  for(const name of ['create','share','write','open'])execFileSync('cwebp',['-quiet','-q','90',`docs/previews/guide-${name}.png`,'-o',`public/guide/${name}.webp`]);
  console.log('Captured four real mobile screens: create, share, write, open. Temporary calendar removed.');
 }finally{if(id&&key)await fetch(`${base}/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${key}`}});await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
