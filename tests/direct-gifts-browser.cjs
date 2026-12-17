const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {randomUUID,createHash} = require('node:crypto');
const assert = require('node:assert/strict');

(async () => {
  const base = process.env.TEST_URL || 'http://localhost:8788';
  assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const status = await (await fetch(base+'/api/shop/status')).json();
  assert.equal(status.environment,'test','Use a local test environment.');
  assert.equal(status.salesOpen,false,'Disable live checkout during this test.');
  const {getPlatformProxy} = await import('wrangler');
  const proxy = await getPlatformProxy({configPath:'wrangler.toml',envFiles:[],persist:true,remoteBindings:false});
  const db = proxy.env.DB;
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const sender = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',permissions:['microphone']});
  const friend = await browser.newPage({viewport:{width:320,height:760},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const order = randomUUID(), errors = [], external = [];
  let pending, gift, actor, paid = false;
  let checkouts = 0;
  try {
    for (const page of [sender,friend]) {
      page.setDefaultTimeout(8000);
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('**/*',route=>{
        const url = new URL(route.request().url());
        if (url.origin === base) return route.continue();
        if (url.hostname === 'pancake.waffo.ai' && url.pathname === '/fixture') {
          return route.fulfill({contentType:'text/html',body:'Local checkout fixture'});
        }
        external.push(url.origin);
        return route.abort();
      });
    }
    await sender.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:text=>{window.copiedGift=text;}}}));
    await sender.route('**/api/shop/status', r=>r.fulfill({json:{salesOpen:true,availableSkus:['wrap_gold'],environment:'test'}}));
    await sender.route('**/api/shop/checkout', r=>{
      checkouts++;
      pending = r.request().postDataJSON();
      actor = createHash('sha256').update(r.request().headers()['x-writer-token']).digest('hex');
      return r.fulfill({json:{orderId:order,checkoutUrl:'https://pancake.waffo.ai/fixture'}});
    });
    await sender.route('**/api/shop/orders/*', r=>r.fulfill({json:{status:paid?'paid':'checkout',source:'gift',sku:'wrap_gold'}}));
    await sender.goto(base);
    await sender.locator('.home-intro-actions a[href="/gift"]').click();
    await sender.locator('[data-sku=wrap_gold][aria-pressed=true]').waitFor();
    await sender.goto(base+'/gift?style=wrap_frosted');
    await sender.locator('[data-sku=wrap_frosted][aria-pressed=true]').waitFor();
    assert.match(await sender.locator('#price').innerText(),/\$4\.99/);
    assert.match(await sender.locator('#editor').innerText(),/No sign-up, no waiting/);
    await sender.goto(base+'/gift?style=calendar_gold');
    await sender.locator('[data-sku=wrap_gold][aria-pressed=true]').waitFor();
    await sender.goto(base+'/gift?style=wrap_gold');
    await sender.locator('[name=to]').fill('Robin');
    await sender.locator('[name=from]').fill('Jamie');
    const text = 'Meet me under the pine tree. <b>Snow!</b>';
    await sender.locator('textarea').fill(text);
    await sender.locator('#extras summary').click();
    await sender.locator('[name=playlistUrl]').fill('https://example.org/unsupported');
    await sender.locator('[type=submit]').click();
    await sender.getByText(/Use a Spotify/).waitFor();
    assert.equal(await sender.locator('#viewer').isVisible(),false);
    await sender.locator('[name=playlistUrl]').fill('https://open.spotify.com/playlist/test123');
    await sender.locator('#record-voice').click();
    await sender.locator('#stop-voice').waitFor();
    await sender.waitForTimeout(1200);
    await sender.locator('#stop-voice').click();
    await sender.locator('#voice-preview').waitFor();
    assert.equal(await sender.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await sender.locator('[type=submit]').click();
    await sender.locator('#parcel button').click();
    assert.equal(await sender.locator('article p').innerText(),text);
    assert.equal(await sender.locator('article b').count(),0);
    await sender.waitForFunction(()=>document.querySelector('article audio')?.duration>0);
    assert.equal(await sender.evaluate(()=>sessionStorage.getItem('hf-direct-draft')),null);
    await sender.locator('#controls .action').click();
    await sender.waitForURL('https://pancake.waffo.ai/fixture');
    assert.deepEqual(Object.keys(pending).sort(),['calendarId','clientKey','sku','source']);
    assert.equal(pending.source,'gift'); assert.equal(pending.sku,'wrap_gold');
    await sender.goto(base+'/gift?purchase='+order+'&style=wrap_frosted');
    await sender.getByText('Check payment status',{exact:true}).waitFor();
    assert.equal(await sender.locator('#sent input').count(),0);
    await sender.getByText('Edit gift',{exact:true}).click();
    const revised = text + ' See you soon!';
    await sender.locator('textarea').fill(revised);
    await sender.locator('[type=submit]').click();
    await sender.locator('#controls .action').waitFor();
    assert.equal(await sender.locator('#controls .action').innerText(),'Check payment status');
    assert.equal(await sender.getByText('Reopen secure checkout',{exact:true}).isVisible(),true);
    await sender.goto(base+'/gift?style=wrap_frosted');
    await sender.getByText('Check payment status',{exact:true}).waitFor();
    await sender.locator('#parcel button').click();
    assert.equal(await sender.locator('article p').innerText(),revised);
    assert.match(await sender.locator('main').innerText(),/Check again before paying/);
    await sender.waitForFunction(()=>document.querySelector('article audio')?.duration>0);
    // Signed provider callbacks are covered in commerce.mjs. Use an isolated paid fixture here.
    await db.batch([
      db.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash) VALUES(?,'','wrap_gold','test',299,'paid',?,?)").bind(order,new Date().toISOString(),actor),
      db.prepare("INSERT INTO shop_grants(order_id,actor_hash,environment,sku,units) VALUES(?,?,'test','wrap_gold',1)").bind(order,actor)
    ]);
    paid = true;
    await sender.getByText('Check payment status',{exact:true}).click();
    await sender.getByText('Create gift link →').waitFor();
    await sender.reload();
    await sender.getByText('Create gift link →').waitFor();
    assert.equal(await sender.locator('#sent input').count(),0);
    assert.equal(await sender.locator('textarea').inputValue(),revised);
    assert.equal(checkouts,1);
    await sender.getByText('Create gift link →').click();
    gift = await sender.locator('#sent input').inputValue();
    assert.equal(await sender.locator('#sent a[href^="mailto:"]').getAttribute('href'),'mailto:hello@adventwithfriends.giving?subject=Gift%20feedback');
    assert.match(gift,/\/gift#[0-9a-f-]{36}$/);
    await sender.getByText('Copy gift link',{exact:true}).click();
    assert.equal(await sender.evaluate(()=>window.copiedGift===document.querySelector('#sent input').value),true);
    assert.equal(await sender.evaluate(()=>sessionStorage.getItem('hf-direct-draft')),null);
    await friend.goto(gift);
    await friend.locator('#parcel button').click();
    assert.equal(await friend.locator('article p').innerText(),revised);
    assert.equal(await friend.locator('article a').getAttribute('href'),'https://open.spotify.com/playlist/test123');
    await friend.locator('article audio').evaluate(audio=>audio.play());
    await friend.waitForFunction(()=>document.querySelector('article audio')?.ended);
    assert.equal(await friend.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await friend.locator('#sent input').count(),0);
    assert.equal(await friend.locator('script[src^="https:"]').count(),0);
    await sender.reload(); await sender.getByText(/Manage gift/).click();
    sender.on('dialog',dialog=>dialog.accept());
    await sender.getByText('Withdraw this gift',{exact:true}).click();
    await sender.getByText(/Gift withdrawn/).waitFor();
    await friend.reload(); await friend.getByText(/unavailable or has been withdrawn/).waitFor();
    assert.deepEqual(external,[]); assert.deepEqual(errors,[]);
    console.log('PASS: two isolated browsers, simulated checkout and microphone, real local wallet, gift, voice, playlist, share link and withdrawal.');
  } finally {
    await browser.close();
    const row = await db.prepare('SELECT voice_key FROM direct_gifts WHERE order_id=?').bind(order).first();
    if (row?.voice_key) await proxy.env.VOICE.delete(row.voice_key);
    await db.batch(['direct_gifts','shop_spends','shop_grants','shop_orders'].map(t=>db.prepare('DELETE FROM '+t+' WHERE '+(t==='shop_orders'?'id':'order_id')+'=?').bind(order)));
    await proxy.dispose();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
