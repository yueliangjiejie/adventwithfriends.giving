const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_URL || 'http://localhost:8788';
const {randomUUID} = require('node:crypto');

(async()=>{
  assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const maker = await browser.newPage({viewport:{width:390,height:844}});
  const friend = await browser.newPage({viewport:{width:320,height:740}});
  const errors=[], visits=[];
  const order=randomUUID();
  let paid=false, saved, checkouts=0;
  try {
    for(const page of [maker,friend]){
      page.setDefaultTimeout(5000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.href==='https://pancake.waffo.ai/test')return route.fulfill({contentType:'text/html',body:'Local checkout'});
        if(url.origin!==base) return route.abort();
        if(page===friend)visits.push(url.href);
        if(url.pathname==='/api/shop/status')return route.fulfill({json:{salesOpen:true,environment:'test',availableSkus:['calendar_gold']}});
        if(url.pathname==='/api/shop/checkout'){
          checkouts++;
          assert.equal(req.postDataJSON().sku,'calendar_gold');
          return route.fulfill({json:{orderId:order,checkoutUrl:'https://pancake.waffo.ai/test'}});
        }
        if(url.pathname==='/api/shop/orders/'+order)return route.fulfill({json:{id:order,sku:'calendar_gold',status:'paid',calendarId:'aaaaaaaaaaaaaaaa'}});
        if(url.pathname==='/api/calendars' && req.method()==='POST'){
          const data=req.postDataJSON();
          assert.equal(data.length,12);assert.equal(data.ownerName,'Robin');
          return route.fulfill({json:{id:'aaaaaaaaaaaaaaaa',ownerToken:data.ownerToken}});
        }
        if(url.pathname==='/api/calendars/aaaaaaaaaaaaaaaa'){
          return route.fulfill({json:{id:'aaaaaaaaaaaaaaaa',owner:true,ownerName:'Robin',mode:'friends',length:12,year:2026,timezone:'UTC',appearance:{goldCalendar:paid},hasCountdown:!!saved,theme:'snowy',opened:[],filledCount:0,doors:Array.from({length:12},(_,i)=>({number:i+1})),collection:{medals:0},fortunes:[]}});
        }
        if(url.pathname.endsWith('/countdown')&&url.pathname.startsWith('/api/calendars/')){
          if(req.method()==='DELETE'){saved=null;return route.fulfill({json:{deleted:true}});}
          assert(paid);saved=req.postDataJSON();return route.fulfill({json:{saved:true}});
        }
        if(url.pathname==='/api/countdown'){
          if(!saved || req.headers()['x-countdown-key']!==saved.key)return route.fulfill({status:404,json:{error:'Unavailable'}});
          return route.fulfill({json:{from:'Robin',to:saved.to,year:2026,timezone:'UTC',notes:[saved.notes[0],...Array(11).fill(null)],gold:true}});
        }
        if(req.method()!=='GET') return route.abort();
        return route.continue();
      });
    }
    await maker.goto(base+'/pricing');
    await maker.locator('.gift-options a[href="/countdown"]').click();
    await maker.fill('#from','Robin');await maker.fill('#to','Sky');
    await maker.selectOption('#days','24');assert.equal(await maker.locator('#dates button').count(),24);
    await maker.selectOption('#days','12');
    await maker.fill('#message','Remember our first snow?');
    await maker.click('#preview');
    await maker.getByText('Remember our first snow?',{exact:true}).waitFor();
    assert.equal(checkouts,0);
    await maker.click('#continue');
    await maker.locator('#buy-gold-calendar:enabled').waitFor();
    assert.equal(checkouts,0);
    await maker.click('#buy-gold-calendar');
    await maker.waitForURL('https://pancake.waffo.ai/test');
    assert.equal(checkouts,1);
    paid=true;
    await maker.goto(base+'/calendar/aaaaaaaaaaaaaaaa?purchase='+order);
    await maker.locator('#continue').waitFor();
    assert.match(await maker.locator('#continue').innerText(),/Create private link/);
    await maker.click('#continue');
    await maker.locator('#share-link').waitFor();
    const link=await maker.inputValue('#share-link');
    assert.equal(await maker.locator('#manage a[href^="mailto:"]').getAttribute('href'),'mailto:hello@adventwithfriends.giving?subject=Countdown%20feedback');
    assert.equal(saved.notes.length,12);assert.equal(saved.notes[0],'Remember our first snow?');
    await maker.evaluate(key=>{
      localStorage.removeItem('hf-countdown-link-aaaaaaaaaaaaaaaa');
      sessionStorage.setItem('hf-letters-aaaaaaaaaaaaaaaa',JSON.stringify({key}));
    },saved.key);
    await maker.reload();
    await maker.locator('#share-link').waitFor();
    assert.equal(await maker.inputValue('#share-link'),link);
    await friend.goto(link);
    await friend.locator('#dates button:enabled').first().waitFor();
    assert(await friend.locator('#letter').isHidden());
    await friend.locator('#dates button:enabled').first().click();
    assert.equal(await friend.locator('#letter').innerText(),'Remember our first snow?');
    assert.equal(await friend.locator('#dates button:disabled').count(),11);
    assert(!visits.some(x=>x.includes(saved.key)||x.includes('/_site/events')));
    for(const page of [maker,friend])assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    maker.on('dialog',dialog=>dialog.accept());
    await maker.click('#withdraw');await maker.locator('#share-link').waitFor({state:'hidden'});
    await friend.reload();await friend.getByText('Unavailable',{exact:true}).waitFor();
    assert.equal(checkouts,1);assert.deepEqual(errors,[]);
    console.log('PASS: 3 offers, countdown draft, test purchase return, private link, locked days, withdrawal, phone layouts');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
