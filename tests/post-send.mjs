import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { getPlatformProxy } from 'wrangler';
import { verifyWebhook } from '@waffo/pancake-ts';
import { handleCommerce } from '../functions/_lib/commerce.js';
import { activeWrapJoin } from '../functions/_lib/wrapping.js';
import catalog from '../public/shop-catalog.json' with { type:'json' };

const proxy = await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
const db = proxy.env.DB, origin = 'http://localhost:8838';
const token = () => randomBytes(32).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');
const alice = token(), bob = token(), maker = token(), calendarId = randomBytes(8).toString('hex');
const first = randomUUID(), second = randomUUID(), third = randomUUID(), other = randomUUID();
const products = [...catalog.noteStyles,...catalog.snowflakePacks,...catalog.calendarGifts];
const env = {DB:db,PUBLIC_ORIGIN:origin,WAFFO_ENVIRONMENT:'test',WAFFO_CREDENTIAL_ENVIRONMENT:'test',WAFFO_SALES_ENABLED:'true',
  WAFFO_MERCHANT_ID:'fixture',WAFFO_PRIVATE_KEY:'fixture',WAFFO_STORE_ID:'fixture',
  WAFFO_PRODUCT_IDS:JSON.stringify(Object.fromEntries([...products,...catalog.keepsakes].map(item=>[item.id,'fixture-'+item.id])))};
const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'}});
const sessions = new Map();
const service = {
  async create(_,params,id) {
    sessions.set(id,params);
    return {sessionId:'fixture-'+id,checkoutUrl:'https://pancake.waffo.ai/fixture/'+id};
  },
  verify(_,raw,signature) { return verifyWebhook(raw,signature,{publicKey}); }
};
async function shop(path,body,writer=alice,asOwner=false,app=env) {
  const headers={origin,'x-writer-token':writer,'cf-connecting-ip':calendarId};
  if(asOwner)headers.authorization='Bearer '+maker;
  const response=await handleCommerce(new Request(origin+'/api/shop/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)}),app,service);
  return {status:response.status,data:await response.json()};
}
const checkout=(sku,noteId,extras={},writer=alice)=>shop('checkout',{sku,calendarId,noteId,clientKey:randomUUID(),...extras},writer);
const wrap=(noteId,wrapping,writer=alice,app=env)=>shop('wrap-note',{calendarId,noteId,wrapping},writer,false,app);
async function notify(id,refund=false) {
  const params=sessions.get(id), amount=params.priceSnapshot.amount;
  const eventType=refund?'refund.succeeded':'order.completed';
  const raw=JSON.stringify({id:randomUUID(),mode:'test',storeId:'fixture',eventType,eventId:eventType+'-'+id,timestamp:new Date().toISOString(),
    data:{orderId:'provider-'+id,orderMerchantExternalId:id,currency:'USD',orderMetadata:params.metadata,
      ...(refund?{refundedAmount:refund===true?amount:refund,originalPayment:{total:amount},refundStatus:'succeeded'}:
        {chargedAmount:amount,listPrice:{total:amount},orderStatus:'completed',paymentStatus:'succeeded'})}});
  const t=Date.now(),signature='t='+t+',v1='+createSign('RSA-SHA256').update(t+'.'+raw).sign(privateKey,'base64');
  const response=await handleCommerce(new Request(origin+'/api/shop/webhook',{method:'POST',headers:{'x-waffo-signature':signature},body:raw}),env,service);
  assert.equal(response.status,200,await response.text());
}
const visible=noteId=>db.prepare('SELECT n.body,w.sku,w.scene FROM notes n '+activeWrapJoin+' WHERE n.id=?').bind('test',noteId).first();
const deluxe={sku:'wrap_deluxe',scene:'hot_cocoa',payment:'credit'}, foil={sku:'wrap_gold',payment:'snowflakes'};
try {
  await db.prepare("INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,created_at) VALUES(?,'Maker','gingerbread',?,'UTC',?,?)")
    .bind(calendarId,new Date().getUTCFullYear()+1,hash(maker),new Date().toISOString()).run();
  for(const [index,id] of [first,second,third,other].entries())await db.prepare("INSERT INTO notes(id,calendar_id,door_number,sticker,body,writer_token_hash,created_at) VALUES(?,?,?,'🎁','Private note',?,?)")
    .bind(id,calendarId,index+1,hash(id===other?bob:alice),new Date().toISOString()).run();
  assert.equal((await wrap(first,deluxe,bob)).status,403);
  assert.equal((await wrap(first,deluxe)).status,409);
  assert.equal((await wrap(first,{sku:'free'})).status,400);
  assert.equal((await checkout('calendar_gold',first,{},bob)).status,403);
  assert.equal((await checkout('calendar_gold',undefined)).status,403);
  assert.equal((await checkout('wrap_deluxe',first,{scene:'unknown'})).status,400);
  assert.deepEqual((await shop('status')).data.availableSkus.sort(),products.map(item=>item.id).sort());
  for(const item of catalog.keepsakes)assert.equal((await checkout(item.id,first)).status,400);
  assert.equal(sessions.size,0);
  const purchase=await checkout('wrap_deluxe',first,{scene:'hot_cocoa'});
  assert.equal(purchase.status,200);
  const order=purchase.data.orderId;
  assert.equal((await checkout('wrap_deluxe',first,{scene:'hot_cocoa'})).data.orderId,order);
  assert.equal((await checkout('wrap_gold',first)).status,409);
  assert.equal(sessions.size,1);
  assert.equal(sessions.get(order).successUrl,origin+'/calendar/'+calendarId+'?purchase='+order);
  assert(!JSON.stringify(sessions.get(order)).includes(first));
  assert.equal((await shop('orders/'+order,undefined,bob)).status,403);
  await Promise.all([notify(order),notify(order)]);
  const restored=(await shop('orders/'+order)).data;
  assert.deepEqual(restored.postSend,{noteId:first,wrapSku:'wrap_deluxe',scene:'hot_cocoa'});
  assert.equal((await visible(first)).sku,null,'payment alone must never spend a wrap');
  assert.equal((await checkout('wrap_deluxe',first,{scene:'hot_cocoa'})).status,409,'a stale tab cannot rebuy an available credit');
  assert.equal(sessions.size,1);
  const attempts=await Promise.all([wrap(first,deluxe),wrap(first,deluxe)]);
  assert.deepEqual(attempts.map(result=>result.status).sort(),[200,409]);
  assert.deepEqual(await visible(first),{body:'Private note',sku:'wrap_deluxe',scene:'hot_cocoa'});
  assert.equal((await shop('wallet')).data.wraps.wrap_deluxe,0);
  assert.equal((await checkout('wrap_gold',first)).status,409);
  await notify(order,true);
  assert.deepEqual(await visible(first),{body:'Private note',sku:null,scene:null});

  const gift=await checkout('calendar_gold',second);
  assert.equal(gift.status,200);
  const gold=gift.data.orderId;
  assert.equal(sessions.get(gold).priceSnapshot.amount,'7.99');
  for(const conflict of [await checkout('calendar_gold',other,{},bob),await shop('checkout',{sku:'calendar_gold',calendarId},maker,true)]) {
    assert.equal(conflict.status,409);assert(!conflict.data.orderId);assert(!conflict.data.checkoutUrl);
  }
  assert.equal((await shop('orders/'+gold,undefined,maker,true)).status,403);
  assert.equal((await shop('orders/'+gold)).data.postSend.noteId,second);
  await Promise.all([notify(gold),notify(gold)]);
  const entitlement=()=>db.prepare("SELECT active FROM calendar_entitlements WHERE calendar_id=? AND environment='test'").bind(calendarId).first();
  assert.equal((await entitlement()).active,1);
  assert.equal((await db.prepare('SELECT owner_token_hash FROM calendars WHERE id=?').bind(calendarId).first()).owner_token_hash,hash(maker));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM owner_sessions WHERE calendar_id=?').bind(calendarId).first()).n,0);
  await notify(gold,true);
  assert.equal((await entitlement()).active,0);

  const pack=await checkout('snowflakes_20',second,{wrapSku:'wrap_gold'});
  assert.equal(pack.status,200);
  await notify(pack.data.orderId);
  assert.equal((await shop('orders/'+pack.data.orderId)).data.postSend.wrapSku,'wrap_gold');
  const opened={...env,DB:{prepare:sql=>db.prepare(sql),async batch(statements){
    await db.prepare('INSERT INTO opened_doors(calendar_id,door) VALUES(?,2)').bind(calendarId).run();
    return db.batch(statements);
  }}};
  assert.equal((await wrap(second,foil,alice,opened)).status,409);
  assert.equal((await wrap(second,foil)).status,409);
  assert.equal((await checkout('wrap_gold',second)).status,409);
  assert.equal((await shop('wallet')).data.snowflakes,20);
  assert.equal((await wrap(third,foil)).status,200);
  assert.equal((await shop('wallet')).data.snowflakes,15);
  assert.equal((await visible(third)).sku,'wrap_gold');
  await notify(pack.data.orderId,true);
  assert.equal((await visible(third)).sku,null);
  const foilOrder=await checkout('wrap_gold',other,{},bob);
  await notify(foilOrder.data.orderId);
  assert.equal((await checkout('wrap_frosted',other,{},bob)).status,200);
  // An older purchase must still accept a partial refund during another checkout.
  await notify(foilOrder.data.orderId,'0.50');
  assert.equal((await shop('orders/'+foilOrder.data.orderId,undefined,bob)).data.status,'review');
  assert.equal((await shop('wallet',undefined,bob)).data.wraps.wrap_gold,0);
  console.log('PASS: sent-note checks, exact checkout recovery, no duplicate grants or spending, atomic open race, private friend Gold, refunds, no provider requests.');
} finally {
  await db.prepare('DELETE FROM calendars WHERE id=?').bind(calendarId).run();
  for(const id of sessions.keys())await db.batch([
    db.prepare("DELETE FROM shipsite_events WHERE json_extract(props,'$.order_id')=?").bind(id),
    ...['shop_spends','shop_grants','shop_events'].map(table=>db.prepare('DELETE FROM '+table+' WHERE order_id=?').bind(id)),
    db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id)
  ]);
  await proxy.dispose();
}
