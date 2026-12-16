const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { randomUUID, createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', persist: true, remoteBindings: false });
  const db = proxy.env.DB, base = process.env.TEST_URL || 'http://localhost:8788', orders = [], ids = [];
  assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
  const owner = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const guest = await guestContext.newPage(), errors = [];
  for (const page of [owner, guest]) page.on('pageerror', error => errors.push(error.message));
  let writer;
  async function create() { await owner.goto(base); await owner.locator('#owner-name').fill('Premium fixture'); await owner.locator('.create-cta').click(); await owner.waitForSelector('#delete-calendar'); const id = new URL(owner.url()).pathname.split('/').pop(), key = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id); ids.push({ id, key }); return id; }
  async function grant(sku, units, amount) {
    const id = randomUUID(), actor = createHash('sha256').update(writer).digest('hex'); orders.push(id);
    await db.batch([db.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash) VALUES(?,'',?,'test',?,'paid',?,?)").bind(id, sku, amount, new Date().toISOString(), actor), db.prepare("INSERT INTO shop_grants(order_id,actor_hash,environment,sku,units) VALUES(?,?,'test',?,?)").bind(id, actor, sku, units)]); return id;
  }
  async function send(id, door, sku, payment, scene) {
    await guest.goto(`${base}/calendar/${id}`); await guest.locator(`[data-door="${door}"]`).click(); await guest.locator('#note-body').fill(`A private ${scene || sku} Christmas note.`); await guest.locator('#author-name').fill('A friend');
    await guest.locator('.wrapping-picker').evaluate(el => el.closest('details').open = true); await guest.locator('#note-wrapping').selectOption(sku);
    if (scene) await guest.locator('#deluxe-scene').selectOption(scene);
    await guest.locator('#wrapping-payment').selectOption(payment);
    await guest.locator('.wrapping-thumbnail').evaluate(img => img.decode());
    if(door===24&&sku==='wrap_gold') {
      assert.match(await guest.locator('.wrapping-status').innerText(), /need 5 more/i);
      await guest.locator('#buy-note-snowflakes').click();
      await grant('snowflakes_20', 20, 499);
      await guest.locator('#return-to-note-draft').click();
      await guest.waitForFunction(()=>document.querySelector('#note-wrapping')?.value==='wrap_gold');
      assert.equal(await guest.locator('#note-body').inputValue(),'A private wrap_gold Christmas note.');
    }
    await guest.locator('#note-form button[type="submit"]').click(); await guest.locator('#reread-my-note').waitFor(); await guest.locator('.modal-close').click();
    await guest.locator(`[data-door="${door}"].has-premium-wrap`).waitFor();
  }
  try {
    await owner.goto(`${base}/pricing`); await owner.locator('.pricing-faq').waitFor();
    fs.mkdirSync('test-results/paid-shop', { recursive: true });
    assert.equal(await owner.locator('main img').count(),0,'pricing must explain products without showing the hidden reveals');
    await owner.screenshot({ path: 'test-results/paid-shop/pricing-desktop.png', fullPage: true });
    for (const width of [697, 390, 320]) { await owner.setViewportSize({ width, height: 862 }); assert(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `pricing overflow ${width}`); }
    const id = await create(); await guest.goto(`${base}/calendar/${id}`); await guest.locator('#fill-next').waitFor(); writer = await guest.evaluate(() => localStorage.getItem('hf-writer'));
    await guest.locator('[data-door="24"]').click();await guest.locator('#note-body').fill('A draft worth keeping.');await guest.locator('.modal-close').click();await guest.reload();await guest.locator('[data-door="24"]').click();assert.equal(await guest.locator('#note-body').inputValue(),'A draft worth keeping.');await guest.locator('#discard-note-draft').click();assert.equal(await guest.locator('#note-body').inputValue(),'');await guest.locator('.modal-close').click();
    await owner.locator('[data-boutique]').first().click();
    const choices = owner.locator('.village-picker img');
    assert.equal(await choices.count(),6);
    await choices.evaluateAll(images => Promise.all(images.map(img=>img.decode())));
    assert.equal(await owner.locator('[data-village]').count(),0);
    await owner.locator('.modal-close').click();
    const upgrade = randomUUID();
    orders.push(upgrade);
    await db.batch([
      db.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at) VALUES(?,?,'calendar_gold','test',799,'paid',?)").bind(upgrade,id,new Date().toISOString()),
      db.prepare("INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id) VALUES(?,'calendar_gold','test',?)").bind(id,upgrade)
    ]);
    await owner.reload();
    await owner.locator('.town .town-heading + button').click();
    assert.equal(await owner.locator('[data-village]').count(),6);
    await owner.locator('.village-picker').screenshot({path:'test-results/paid-shop/village-choices.png'});
    await owner.locator('[data-village="aurora"]').click();
    await owner.locator('.town [data-scene="aurora"]').waitFor();
    await guest.reload();
    await guest.locator('.town [data-scene="aurora"]').waitFor();
    assert.equal(await guest.locator('.town .town-heading + button').count(),0);
    await owner.evaluate(() => Object.defineProperty(navigator, 'canShare', {value:undefined, configurable:true}));
    const download = owner.waitForEvent('download',{timeout:7000});
    await owner.locator('#story-picture').click();
    await (await download).saveAs('test-results/paid-shop/village-story.png');
    const deluxeOrders = []; for (let i = 0; i < 6; i++) deluxeOrders.push(await grant('wrap_deluxe', 1, 1999));
    await send(id, 24, 'wrap_gold', 'snowflakes');
    await send(id, 1, 'wrap_frosted', 'snowflakes');
    await owner.goto(`${base}/calendar/${id}`); await owner.locator('[data-door="24"].has-premium-wrap').waitFor(); await owner.locator('[data-door="24"]').click(); assert.equal(await owner.locator('.letter-paper').count(), 0, 'future premium wrap must not bypass lock');
    await owner.locator('[data-door="1"]').click(); await owner.locator('.premium-stage.style-wrap_frosted').waitFor(); await owner.locator('#premium-open').click(); await owner.locator('.premium-note-banner').waitFor(); assert((await owner.locator('.letter-paper').textContent()).includes('private wrap_frosted')); await owner.locator('.modal-close').click();
    await guest.locator('.site-footer [data-wallet]').click(); await guest.locator('.wallet-balance strong').waitFor(); assert.equal(await guest.locator('.wallet-balance strong').innerText(), '13'); await guest.locator('.modal-close').click();
    const scenes = ['snow_globe', 'gingerbread_house', 'royal_gift', 'flying_reindeer', 'hot_cocoa', 'candle_wreath'];
    const id2 = await create(), id3 = await create();
    for (let i = 0; i < scenes.length; i++) {
      const target = i === 0 ? id : i < 4 ? id2 : id3, door = i + 2;
      await send(target, door, 'wrap_deluxe', 'credit', scenes[i]);
      await owner.goto(`${base}/calendar/${target}`); await owner.locator(`[data-door="${door}"].has-premium-wrap`).waitFor();
      const unlocked = await owner.locator(`[data-door="${door}"]`).evaluate((_, door) => calendar.doors.find(item => item.number === door).unlocked, door);
      if (unlocked) { await owner.locator(`[data-door="${door}"]`).click(); await owner.locator(`.premium-stage.scene-${scenes[i]}`).waitFor(); await owner.locator('.premium-stage img').evaluate(img => img.decode()); await owner.screenshot({ path: `test-results/paid-shop/${scenes[i]}.png` }); await owner.locator('#premium-open').click(); await owner.locator('.letter-paper').waitFor(); await owner.locator('.modal-close').click(); }
    }
    for(const {id} of ids)await db.prepare('UPDATE calendars SET calendar_year=2025 WHERE id=?').bind(id).run();
    for(let i=0;i<scenes.length;i++) {
      const target=i===0?id:i<4?id2:id3,door=i+2;
      await owner.goto(`${base}/calendar/${target}`);await owner.locator(`[data-door="${door}"]`).click();
      await owner.locator('.premium-stage, .replay-premium').first().waitFor();
      if(!await owner.locator('.premium-stage').count())await owner.locator('.replay-premium').click();
      await owner.locator(`.premium-stage.scene-${scenes[i]}`).waitFor();await owner.locator('.premium-stage img').evaluate(img=>img.decode());await owner.screenshot({path:`test-results/paid-shop/${scenes[i]}.png`});await owner.locator('#premium-open').click();await owner.locator('.letter-paper').waitFor();await owner.locator('.modal-close').click();
    }
    const recovery = await browser.newPage({ viewport: { width: 390, height: 844 } }); recovery.on('pageerror', error => errors.push(error.message));
    await recovery.goto(`${base}/wallet`); await recovery.locator('[data-wallet]').first().click(); await recovery.locator('.wallet-recovery').evaluate(el => el.open = true); await recovery.locator('#restore-wallet-key').fill(writer); await recovery.locator('#restore-wallet button').click(); await recovery.waitForFunction(() => document.querySelector('.wallet-balance strong')?.textContent === '16');
    assert.equal(await recovery.evaluate(() => localStorage.getItem('hf-writer')), writer); await recovery.close();
    await db.prepare('UPDATE shop_grants SET active=0 WHERE order_id=?').bind(deluxeOrders[0]).run();
    await guest.goto(`${base}/calendar/${id}`); await guest.locator('[data-door="2"]').waitFor(); assert.equal(await guest.locator('[data-door="2"].has-premium-wrap').count(), 0, 'refund must revoke only paid appearance'); await guest.locator('[data-door="2"]').click(); await guest.locator('.letter-paper').waitFor(); assert((await guest.locator('.letter-paper').textContent()).includes('private snow_globe')); await guest.locator('.modal-close').click();
    assert.deepEqual(errors, []);
    console.log('PASS: text-only pricing preserves reveal suspense; 320/390/697 layout; real note submission consumes 5/8 snowflakes or one credit; sealed premium doors; all six Deluxe reveals and replay; separate-browser wallet recovery; refund appearance removal preserves private messages. All paid grants are local fixtures, not payment transactions.');
  } finally {
    for (const { id } of ids) await db.prepare('DELETE FROM calendars WHERE id=?').bind(id).run();
    for (const id of orders) { await db.prepare('DELETE FROM shop_spends WHERE order_id=?').bind(id).run(); await db.prepare('DELETE FROM shop_grants WHERE order_id=?').bind(id).run(); await db.prepare('DELETE FROM shop_events WHERE order_id=?').bind(id).run(); await db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id).run(); }
    await browser.close(); await proxy.dispose();
  }
})().catch(error => { console.error(error); process.exit(1); });
