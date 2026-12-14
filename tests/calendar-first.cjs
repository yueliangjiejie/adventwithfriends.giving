const{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',r=>r.abort());let id,key;
try{
 await page.goto('http://localhost:8788');await page.waitForSelector('.gift-art');assert.equal(await page.locator('[data-preview-door]').count(),24);
 const board=await page.locator('.gift-board').boundingBox(),panel=await page.locator('.create-panel').boundingBox();assert(board.y+board.height<900);assert(panel.x>board.x+board.width);assert((await page.locator('.create-cta').boundingBox()).y<700);
 for(const size of [{width:1366,height:768},{width:1280,height:800},{width:1280,height:900}]){await page.setViewportSize(size);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));const b=await page.locator('.gift-board').boundingBox();assert(b.y+b.height<size.height,`Calendar extends below ${size.height}px screen`);}
 assert.equal(await page.locator('.gift-art').evaluateAll(images=>images.filter(i=>i.complete&&i.naturalWidth>0).length),24);
 await page.locator('[data-preview-door="7"]').click();await page.waitForSelector('#preview-create');assert((await page.locator('#modal-content').textContent()).includes('This is a sample'));await page.locator('#preview-create').click();await page.locator('#owner-name:focus').waitFor();assert(await page.locator('#owner-name').evaluate(el=>el===document.activeElement));
 await page.waitForFunction(()=>[...document.querySelectorAll('.theme-emblem img')].length===3&&[...document.querySelectorAll('.theme-emblem img')].every(img=>img.complete&&img.naturalWidth>=64));
 for(const theme of ['gingerbread','snowy','candy']){
  await page.locator(`[name="theme"][value="${theme}"]`).check();
  assert(await page.locator('#preview-board').evaluate((el,theme)=>el.classList.contains(`theme-${theme}`),theme));
  assert(await page.locator(`.theme-choice.theme-${theme}`).evaluate(el=>el.classList.contains('selected')));
 }
 await page.setViewportSize({width:813,height:863});await page.evaluate(()=>scrollTo(0,0));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert((await page.locator('.create-cta').boundingBox()).y<863);
 await page.screenshot({path:'docs/previews/theme-art-813.png'});
 await page.setViewportSize({width:1280,height:900});
 await page.locator('[name="theme"][value="snowy"]').check();assert(await page.locator('#preview-board').evaluate(el=>el.classList.contains('theme-snowy')));
 await page.locator('.operation-sidebar [data-boutique]').click();await page.waitForSelector('#try-velvet');assert((await page.locator('.boutique-disclosure').textContent()).includes('$7.99 once for the whole calendar'));await page.locator('#try-velvet').click();assert(await page.locator('.gift-board').evaluate(el=>el.classList.contains('preview-velvet')));await page.locator('.style-preview-notice button').click();assert.equal(await page.locator('.preview-velvet').count(),0);
 await page.screenshot({path:'docs/previews/calendar-first-desktop.png',fullPage:true});
 for(const width of [390,320]){await page.setViewportSize({width,height:844});await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(w=>innerWidth===w && document.querySelector('.gift-board').offsetWidth===w-26,width);const box=await page.locator('.gift-board').boundingBox();assert(box.y+box.height<844);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert((await page.locator('[data-preview-door="1"]').boundingBox()).width>=44);if(width===390)await page.screenshot({path:'docs/previews/calendar-first-mobile.png',fullPage:true});}
 await page.setViewportSize({width:1280,height:900});await page.locator('#owner-name').fill('Calendar-first check');await page.locator('.create-cta').click();await page.waitForURL('**/calendar/*');await page.waitForSelector('.snowman-guide');id=new URL(page.url()).pathname.split('/').pop();key=await page.evaluate(id=>localStorage.getItem(`hf-owner-${id}`),id);
 assert.equal(await page.locator('[data-door]').count(),24);const real=await page.locator('.gift-board').boundingBox(),extras=await page.locator('.calendar-extras').boundingBox();assert(real.y+real.height<900);assert(extras.y>real.y+real.height);assert((await page.locator('#share-calendar').boundingBox()).x>real.x+real.width);
 await page.screenshot({path:'docs/previews/calendar-first-owner-desktop.png',fullPage:true});
 const guest=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});await guest.route('https://fonts.googleapis.com/**',r=>r.abort());await guest.goto(page.url());await guest.locator('#fill-next').click();await guest.waitForSelector('#note-form');await guest.locator('.modal-close').click();await guest.screenshot({path:'docs/previews/calendar-first-guest-desktop.png',fullPage:true});await guest.close();assert.deepEqual(errors,[]);
 console.log('PASS: 24 actual gift sprites in first viewport, 44px mobile targets at 320/390, desktop right-side creation/share/fill actions, sample interaction, theme switch, honest boutique preview/restore, village below calendar.');
}finally{if(id)await fetch(`http://localhost:8788/api/calendars/${id}`,{method:'DELETE',headers:{authorization:`Bearer ${key}`}});await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
