import assert from 'node:assert/strict';
import {createHash,createSign,generateKeyPairSync,randomBytes,randomUUID} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';
import {verifyWebhook} from '@waffo/pancake-ts';
import {handleCommerce} from '../functions/_lib/commerce.js';

const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
const db=proxy.env.DB, origin='http://localhost:8841', calendarId=randomBytes(8).toString('hex');
const token=()=>randomBytes(32).toString('hex'), hash=value=>createHash('sha256').update(value).digest('hex');
const ownerKey=token(), recoveredKey=token(), maker={'x-writer-token':token(),authorization:'Bearer '+ownerKey};
const recovered={'x-writer-token':token(),authorization:'Bearer '+recoveredKey};
const writer={'x-writer-token':token()}, walletOnly={'x-writer-token':maker['x-writer-token']};
const env={DB:db,PUBLIC_ORIGIN:origin,WAFFO_ENVIRONMENT:'test',WAFFO_CREDENTIAL_ENVIRONMENT:'test',WAFFO_SALES_ENABLED:'true',
  WAFFO_MERCHANT_ID:'fixture',WAFFO_PRIVATE_KEY:'fixture',WAFFO_STORE_ID:'fixture',BOOK_DELIVERY_VERIFIED:'true',
  WAFFO_PRODUCT_IDS:JSON.stringify({wrap_gold:'fixture-wrap',calendar_book:'fixture-book',note_song:'retired-mapping'})};
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'}});
const sessions=new Map();
const service={
  async create(_,params,id) {
    sessions.set(id,params);
    return {sessionId:'fixture-'+id,checkoutUrl:'https://pancake.waffo.ai/fixture/'+id};
  },
  verify(_,raw,signature){return verifyWebhook(raw,signature,{publicKey});}
};
const book='keepsake?calendar='+calendarId;
async function shop(path,headers,expected=200,body,settings=env) {
  const request=new Request(origin+'/api/shop/'+path,{method:body?'POST':'GET',
    headers:{origin,'cf-connecting-ip':calendarId,...headers},body:body&&JSON.stringify(body)});
  const response=await handleCommerce(request,settings,service), data=await response.json();
  assert.equal(response.status,expected,path+' '+JSON.stringify(data));
  return data;
}
const buy=(headers,status=200,settings=env,extra={})=>shop('checkout',headers,status,{
  sku:'calendar_book',calendarId,clientKey:randomUUID(),amountCents:1,...extra
},settings);
async function notify(id,refund='',changes={},expected=200,eventId=refund||'payment') {
  const eventType=refund?'refund.succeeded':'order.completed';
  const raw=JSON.stringify({id:randomUUID(),eventType,eventId:eventId+'-'+id,timestamp:new Date().toISOString(),storeId:'fixture',mode:'test',
    data:{currency:'USD',orderMerchantExternalId:id,orderId:'provider-'+id,orderMetadata:sessions.get(id).metadata,
      ...(refund?{refundedAmount:refund,originalPayment:{total:'4.99'},originalChargedAmount:'4.99',refundStatus:'succeeded'}:
        {chargedAmount:'4.99',listPrice:{total:'4.99'},paymentStatus:'succeeded',orderStatus:'completed'}),...changes}});
  const time=Date.now(),signature='t='+time+',v1='+createSign('RSA-SHA256').update(time+'.'+raw).sign(privateKey,'base64');
  const response=await handleCommerce(new Request(origin+'/api/shop/webhook',{method:'POST',headers:{'x-waffo-signature':signature},body:raw}),env,service);
  assert.equal(response.status,expected,await response.text());
}
try {
  const year=new Date().getUTCFullYear(), now=new Date().toISOString();
  await db.prepare("INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,created_at) VALUES(?,'Maker','gingerbread',?,'UTC',?,?)")
    .bind(calendarId,year-1,hash(ownerKey),now).run();
  await db.prepare('INSERT INTO owner_sessions(calendar_id,token_hash,created_at) VALUES(?,?,?)').bind(calendarId,hash(recoveredKey),now).run();
  await buy(maker,403); // No notes to print.
  await db.prepare("INSERT INTO notes(id,calendar_id,door_number,sticker,body,writer_token_hash,created_at) VALUES(?,?,1,'🎁','Private note',?,?)")
    .bind(randomUUID(),calendarId,hash(writer['x-writer-token']),now).run();
  await db.prepare('UPDATE calendars SET calendar_year=? WHERE id=?').bind(year+1,calendarId).run();
  await buy(maker,403);
  await shop(book,maker,403);
  await db.prepare('UPDATE calendars SET calendar_year=? WHERE id=?').bind(year-1,calendarId).run();
  await buy(writer,403);
  await buy(walletOnly,403);
  await shop(book,writer,403);
  const {availableSkus}=await shop('status',maker);
  assert(availableSkus.includes('calendar_book'));
  assert(!availableSkus.includes('note_song'));
  await buy(maker,400,env,{sku:'note_song'});
  for(const verified of [undefined,'false']) {
    const disabled={...env,BOOK_DELIVERY_VERIFIED:verified};
    assert(!(await shop('status',maker,200,undefined,disabled)).availableSkus.includes('calendar_book'));
    assert.equal((await shop(book,maker,200,undefined,disabled)).available,false);
    await buy(maker,400,disabled);
  }
  await buy(maker,503,{...env,WAFFO_SALES_ENABLED:'false'});
  assert.equal(sessions.size,0);
  const {orderId}=await buy(maker);
  assert.equal((await buy(maker)).orderId,orderId);
  assert.equal(sessions.size,1);
  const session=sessions.get(orderId);
  assert.equal(session.productId,'fixture-book');
  assert.equal(session.priceSnapshot.amount,'4.99');
  assert.equal(session.currency,'USD');
  assert.equal(session.successUrl,origin+'/calendar/'+calendarId+'?purchase='+orderId);
  assert(!JSON.stringify(session).includes('Private note'));
  await notify(orderId,'',{chargedAmount:'0.01'},409);
  await notify(orderId,'',{listPrice:{total:'0.01'}},409);
  assert.equal((await shop(book,maker)).paid,false);
  assert.equal((await shop('orders/'+orderId,maker)).status,'checkout');
  await Promise.all([notify(orderId),notify(orderId)]);
  const receipt=await shop('orders/'+orderId,maker);
  assert.equal(receipt.status,'paid');
  assert.equal(receipt.amountCents,499);
  assert.equal((await shop(book,maker)).paid,true);
  assert.equal((await shop(book,recovered)).paid,true);
  const closed=await shop(book,recovered,200,undefined,{...env,BOOK_DELIVERY_VERIFIED:'false'});
  assert.equal(closed.available,false);
  assert.equal(closed.paid,true);
  await db.prepare("UPDATE calendar_entitlements SET active=0 WHERE order_id=?").bind(orderId).run();
  assert.equal((await shop(book,maker)).paid,false,'a revoked book must stay locked even when the order is paid');
  await db.prepare("UPDATE calendar_entitlements SET active=1 WHERE order_id=?").bind(orderId).run();
  await db.prepare("UPDATE shop_orders SET status='review' WHERE id=?").bind(orderId).run();
  assert.equal((await shop(book,maker)).paid,false,'an active row alone must not unlock an unpaid book');
  await db.prepare("UPDATE shop_orders SET status='paid',refunded_cents=1 WHERE id=?").bind(orderId).run();
  assert.equal((await shop(book,maker)).paid,false,'a partially refunded order cannot grant access');
  await db.prepare('UPDATE shop_orders SET refunded_cents=0 WHERE id=?').bind(orderId).run();
  await shop(book,walletOnly,403);
  await shop(book,writer,403);
  await shop('orders/'+orderId,writer,403);
  await buy(maker,409);
  await buy(recovered,409);
  assert.equal(sessions.size,1);
  const entitlement=()=>db.prepare("SELECT sku,active FROM calendar_entitlements WHERE calendar_id=? AND environment='test'").bind(calendarId).all();
  assert.deepEqual((await entitlement()).results,[{sku:'calendar_book',active:1}]);
  assert.equal(await db.prepare('SELECT 1 FROM shop_grants WHERE order_id=?').bind(orderId).first(),null);
  await notify(orderId,'4.99',{originalChargedAmount:'0.01'},409);
  assert.equal((await shop(book,maker)).paid,true);
  await Promise.all([notify(orderId,'1.00'),notify(orderId,'1.00')]);
  assert.equal((await shop('orders/'+orderId,maker)).status,'review');
  assert.equal((await shop(book,maker)).paid,false);
  await notify(orderId,'3.99');
  await notify(orderId,'',{},200,'late-payment');
  assert.equal((await shop('orders/'+orderId,maker)).status,'refunded');
  assert.equal((await shop(book,recovered)).paid,false);
  assert.deepEqual((await entitlement()).results,[{sku:'calendar_book',active:0}]);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM shop_events WHERE order_id=?').bind(orderId).first()).n,3);
  console.log('PASS: local signed $4.99 calendar book, delivery gate, retired song rejected, owner and season checks, duplicate payment and refunds, no Gold or wallet grants. No external requests.');
} finally {
  await db.prepare('DELETE FROM calendars WHERE id=?').bind(calendarId).run();
  for(const id of sessions.keys())await db.batch([
    db.prepare("DELETE FROM shipsite_events WHERE json_extract(props,'$.order_id')=?").bind(id),
    db.prepare('DELETE FROM shop_grants WHERE order_id=?').bind(id),
    db.prepare('DELETE FROM shop_events WHERE order_id=?').bind(id),
    db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id)
  ]);
  await proxy.dispose();
}
