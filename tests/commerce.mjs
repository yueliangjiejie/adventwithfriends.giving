import assert from 'node:assert/strict';
import {generateKeyPairSync,createSign,randomBytes,createHash,randomUUID} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';
import {verifyWebhook} from '@waffo/pancake-ts';
import {handleCommerce} from '../functions/_lib/commerce.js';
import catalog from '../public/shop-catalog.json' with {type:'json'};

const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
const db=proxy.env.DB;
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
const secret=randomBytes(32).toString('hex'),calendarId=randomBytes(8).toString('hex');
const otherCalendar=randomBytes(8).toString('hex'),orderIds=new Set(),eventIds=[];
let analyticsDown=false;
const env={DB:db,WAFFO_SALES_ENABLED:'true',WAFFO_ENVIRONMENT:'test',WAFFO_CREDENTIAL_ENVIRONMENT:'test',WAFFO_MERCHANT_ID:'fixture-merchant',WAFFO_PRIVATE_KEY:'fixture-not-real',WAFFO_STORE_ID:'fixture-store',WAFFO_PRODUCT_IDS:'{"calendar_gold":"fixture-product"}',PUBLIC_ORIGIN:'http://localhost:8788'};
// Scope analytics assertions and cleanup to this run, including parallel deliveries.
env.DB={
 batch:statements=>db.batch(statements),
 prepare(sql){
  if(!sql.startsWith('INSERT INTO shipsite_events'))return db.prepare(sql);
  if(analyticsDown)throw new Error('Simulated analytics outage');
  return {bind(...args){eventIds.push(args[0]);return db.prepare(sql).bind(...args);}};
 }
};
const analytics=()=>Promise.all(eventIds.map(id=>db.prepare('SELECT id,name,path,props,sid FROM shipsite_events WHERE id=?').bind(id).first()));
const origin=env.PUBLIC_ORIGIN;
let remoteCalls=0,paramsSeen;
const service={
 async create(_env,params,id){remoteCalls++;paramsSeen=params;assert.equal(params.priceSnapshot.amount,'7.99');assert.equal(params.priceSnapshot.taxCategory,'digital_goods');assert.equal(params.priceSnapshot.taxIncluded,true);assert.equal(params.orderMerchantExternalId,id);return {sessionId:`fixture-${id}`,checkoutUrl:`https://pancake.waffo.ai/store/fixture/checkout/${id}`};},
 verify(_env,raw,signature){return verifyWebhook(raw,signature,{publicKey});}
};
async function call(path,method='GET',body,extra={},svc=service,currentEnv=env){
 const req=new Request(`${origin}/api/shop/${path}`,{method,headers:{origin,authorization:`Bearer ${secret}`,'cf-connecting-ip':calendarId,...extra},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await handleCommerce(req,currentEnv,svc),data=await result.json();
 if(data.orderId)orderIds.add(data.orderId);
 return {status:result.status,data};
}
function eventFor(orderId,overrides={}){return {id:`payment-${orderId}`,timestamp:new Date().toISOString(),eventType:'order.completed',eventId:`payment-${orderId}`,storeId:env.WAFFO_STORE_ID,mode:'test',data:{orderMerchantExternalId:orderId,orderId:`provider-${orderId}`,currency:'USD',chargedAmount:'7.99',listPrice:{total:'7.99',taxAmount:'0.00'},orderStatus:'completed',paymentStatus:'succeeded',orderMetadata:{sku:'calendar_gold',calendarId},...overrides}};}
function expiry(sessionId,orderId){return {...eventFor(''),id:sessionId,eventId:sessionId,eventType:'checkout.expired',data:{sessionId,status:'expired',orderId}};}
async function notify(event,{signature,body}={}){
 const raw=body??JSON.stringify(event),t=String(Date.now());
 const signed=signature??`t=${t},v1=${createSign('RSA-SHA256').update(`${t}.${raw}`).sign(privateKey,'base64')}`;
 const result=await handleCommerce(new Request(`${origin}/api/shop/webhook`,{method:'POST',headers:{'x-waffo-signature':signed},body:raw}),env,service);
 return {status:result.status,data:await result.json()};
}
let orderId;
try{
 for(const id of [calendarId,otherCalendar])await db.prepare('INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,created_at) VALUES(?,?,?,?,?,?,?)').bind(id,'Commerce fixture','gingerbread',2026,'America/New_York',createHash('sha256').update(secret).digest('hex'),new Date().toISOString()).run();
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{},service,{...env,WAFFO_SALES_ENABLED:'false'})).status,503);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{},service,{...env,WAFFO_CREDENTIAL_ENVIRONMENT:'prod'})).status,503);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{origin:'https://untrusted.example'})).status,403);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{authorization:'Bearer wrong'})).status,403);
 assert.equal((await call('checkout','POST',{sku:'not-a-product',calendarId})).status,400);
 const checkout=await call('checkout','POST',{sku:'calendar_gold',calendarId,amountCents:1});assert.equal(checkout.status,200);orderId=checkout.data.orderId;assert.equal(remoteCalls,1);assert(paramsSeen.successUrl.includes(`purchase=${orderId}`));
 assert.equal(paramsSeen.successUrl,`${origin}/calendar/${calendarId}?purchase=${orderId}`);
 assert.equal(paramsSeen.expiresInSeconds,1800);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).data.orderId,orderId);assert.equal(remoteCalls,1);
 const row=()=>db.prepare('SELECT * FROM shop_orders WHERE id=?').bind(orderId).first();
 assert.equal((await row()).status,'checkout');
 assert.equal((await call(`orders/${orderId}`,'GET',undefined,{authorization:'Bearer wrong'})).status,403);
 await db.prepare('UPDATE shop_orders SET created_at=? WHERE id=?').bind(new Date(Date.now()-1800_000).toISOString(),orderId).run();
 const stale=await call('checkout','POST',{sku:'calendar_gold',calendarId});
 assert.equal(stale.status,409);assert.equal(stale.data.status,'expired');assert.equal(stale.data.canRetry,false);
 assert.equal(stale.data.orderId,orderId);assert(!stale.data.checkoutUrl);assert.equal(remoteCalls,1);
 assert.equal((await call(`orders/${orderId}`)).data.status,'expired');
 const pendingExpiry=expiry(`fixture-${orderId}`,`provider-${orderId}`);
 assert.equal((await notify(pendingExpiry)).status,200);
 assert.equal((await call(`orders/${orderId}`)).data.canRetry,false);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).status,409);
 assert.equal((await notify(eventFor(orderId,{orderId:'different-provider-order'}))).status,409);
 assert.equal((await notify({...eventFor(orderId,{refundedAmount:'7.99',originalPayment:{total:'7.99'},refundStatus:'succeeded'}),eventType:'refund.succeeded'})).status,409);
 const event=eventFor(orderId);
 assert.equal((await notify(event,{signature:'invalid'})).status,401);
 const signedRaw=JSON.stringify(event),time=String(Date.now()),validSig=`t=${time},v1=${createSign('RSA-SHA256').update(`${time}.${signedRaw}`).sign(privateKey,'base64')}`;
 assert.equal((await notify(event,{signature:validSig,body:signedRaw+' '})).status,401);
 assert.equal((await notify({...event,mode:'prod'})).status,403);
 assert.equal((await notify({...event,storeId:'another-store'})).status,403);
 assert.equal((await notify(eventFor(orderId,{chargedAmount:'0.01'}))).status,409);
 for(const change of [
  {chargedAmount:undefined,amount:'7.99'},
  {listPrice:undefined,amount:'7.99',total:'7.99'},
  {listPrice:{total:'0.01',taxAmount:'0.00'}},
  {chargedAmount:0},
 ])assert.equal((await notify(eventFor(orderId,change))).status,409);
 assert.equal((await notify({...event,eventType:'subscription.activated',data:{planPrice:{total:'7.99',taxAmount:'0.00'}}})).data.ignored,true);
 assert.equal((await row()).status,'checkout');
 const results=await Promise.all([notify(event),notify(event)]);assert(results.every(result=>result.status===200));assert.equal((await row()).status,'paid');
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM shop_events WHERE order_id=? AND event_type='order.completed'").bind(orderId).first()).n,1);
 assert.equal((await notify({...event,eventId:randomUUID()})).data.duplicate,true);
 assert.equal((await db.prepare('SELECT active FROM calendar_entitlements WHERE order_id=?').bind(orderId).first()).active,1);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).status,409);
 const {chargedAmount,listPrice,...refundData}=event.data;
 const refund={...event,eventId:randomUUID(),eventType:'refund.succeeded',data:{...refundData,refundedAmount:'7.99',originalPayment:listPrice,originalChargedAmount:chargedAmount,refundStatus:'succeeded'}};
 for(const change of [
  {refundedAmount:undefined,amount:'7.99'},
  {originalPayment:undefined,amount:'7.99',total:'7.99'},
  {originalPayment:{total:'0.01',taxAmount:'0.00'}},
  {originalChargedAmount:'0.01'},
  {refundedAmount:'8.00'},
 ])assert.equal((await notify({...refund,data:{...refund.data,...change}})).status,409);
 assert.equal((await row()).refunded_cents,0);
 assert((await Promise.all([notify(refund),notify(refund)])).every(result=>result.status===200));assert.equal((await row()).refunded_cents,799);assert.equal((await row()).status,'refunded');
 assert.equal((await db.prepare('SELECT active FROM calendar_entitlements WHERE order_id=?').bind(orderId).first()).active,0);
 assert.equal((await notify({...event,eventId:'late-payment'})).status,200);assert.equal((await db.prepare('SELECT active FROM calendar_entitlements WHERE order_id=?').bind(orderId).first()).active,0);
 assert.equal((await notify({...refund,eventId:randomUUID()})).data.duplicate,true);
 const events=await analytics();
 assert.deepEqual(events.map(e=>e.name),['checkout_started','checkout_completed','purchase','refund']);
 for(const e of events){
  assert.match(e.id,/^evs_[0-9a-f]{16}$/);assert.equal(e.path,'/calendar');assert.equal(e.sid,'');
  assert.deepEqual(JSON.parse(e.props),{environment:'test',amount_usd:7.99,[e.name==='checkout_started'?'plan_id':'plan']:'calendar_gold',offer_id:'calendar_gold',order_id:orderId,provider:'waffo'});
 }
 const broken={...service,async create(){throw new Error('simulated lost provider response');}};
 const uncertain=await call('checkout','POST',{sku:'calendar_gold',calendarId},{},broken);assert.equal(uncertain.status,503);assert(uncertain.data.orderId);const uncertainId=uncertain.data.orderId;
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).status,409);
 assert.equal((await db.prepare('SELECT status FROM shop_orders WHERE id=?').bind(uncertainId).first()).status,'unknown');
 assert.equal((await notify(eventFor(uncertainId))).status,200);
 assert.equal((await call(`orders/${uncertainId}`)).data.status,'paid');
 assert.equal((await db.prepare('SELECT active FROM calendar_entitlements WHERE order_id=?').bind(uncertainId).first()).active,1);
 assert.equal((await notify(eventFor(uncertainId))).data.duplicate,true);
 assert.deepEqual((await analytics()).slice(events.length).map(e=>e.name),['checkout_completed','purchase']);
 const other={sku:'calendar_gold',calendarId:otherCalendar,clientKey:randomUUID()};
 const initial=await call('checkout','POST',other,{'x-writer-token':secret});
 assert.equal(initial.status,200);
 const previous=initial.data.orderId,expired=expiry(`fixture-${previous}`,null);
 assert.equal((await notify(expired,{signature:'wrong'})).status,401);
 assert.equal((await notify({...expired,mode:'prod'})).status,403);
 assert.equal((await notify({...expired,data:{...expired.data,orderId:undefined}})).status,400);
 assert.equal((await notify({...expired,data:{...expired.data,orderId:true}})).status,400);
 assert.equal((await call(`orders/${previous}`)).data.canRetry,false);
 assert((await Promise.all([notify(expired),notify(expired)])).every(r=>r.status===200));
 const approved=(await call(`orders/${previous}`)).data;
 assert.equal(approved.status,'expired');assert.equal(approved.canRetry,true);
 const retries=await Promise.all([1,2].map(()=>call('checkout','POST',other,{'x-writer-token':secret})));
 const replacement=retries.find(r=>r.status===200)?.data.orderId;
 assert(replacement);assert.notEqual(previous,replacement);assert.equal(remoteCalls,3);
 assert.equal((await call('checkout','POST',other,{'x-writer-token':secret})).data.orderId,replacement);
 assert.equal((await db.prepare('SELECT session_id FROM shop_orders WHERE id=?').bind(previous).first()).session_id,expired.data.sessionId);
 assert.equal((await notify(expired)).data.duplicate,true);
 assert.equal((await call(`orders/${replacement}`)).data.status,'checkout');
 const replaced=(await call(`orders/${previous}`)).data;
 assert.equal(replaced.canRetry,false);assert.equal(replaced.replaced,true);
 // A contradictory payment on the closed session must never grant a second decoration.
 const beforeLate=(await analytics()).length;
 assert.equal((await notify(eventFor(previous,{orderMetadata:other}))).status,200);
 assert.deepEqual((await analytics()).slice(beforeLate).map(e=>e.name),['checkout_completed']);
 assert.equal((await call(`orders/${previous}`)).data.status,'review');
 assert.equal((await call('checkout','POST',other)).status,409);
 assert.equal(await db.prepare('SELECT 1 FROM calendar_entitlements WHERE calendar_id=?').bind(otherCalendar).first(),null);
 const walletEnv={...env,WAFFO_PRODUCT_IDS:JSON.stringify(Object.fromEntries([...catalog.noteStyles,...catalog.snowflakePacks].map(item=>[item.id,`fixture-${item.id}`])))};
 const walletService={...service,async create(_env,params,id){paramsSeen=params;return {sessionId:`fixture-wrap-${id}`,checkoutUrl:`https://pancake.waffo.ai/store/fixture/checkout/${id}`};}};
 const keyA=randomUUID(),keyB=randomUUID();
 const staleWalletOrder=await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyA},{'x-writer-token':secret},broken,walletEnv);
 assert.equal(staleWalletOrder.status,503);assert(staleWalletOrder.data.orderId);
 const retryWalletOrder=await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyB},{'x-writer-token':secret},walletService,walletEnv);
 assert.equal(retryWalletOrder.status,409);assert.equal(retryWalletOrder.data.orderId,staleWalletOrder.data.orderId);
 assert.equal((await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyB},{'x-writer-token':secret},walletService,walletEnv)).data.orderId,retryWalletOrder.data.orderId);
 assert.equal((await db.prepare('SELECT status FROM shop_orders WHERE id=?').bind(staleWalletOrder.data.orderId).first()).status,'unknown');
 const writer={'x-writer-token':randomBytes(32).toString('hex'),'cf-connecting-ip':otherCalendar};
 const start=(data,svc=walletService)=>call('checkout','POST',data,writer,svc,walletEnv);
 const gift={sku:'wrap_gold',source:'gift',calendarId:'',clientKey:randomUUID()};
 assert.equal((await start({...gift,calendarId})).status,400);
 assert.equal((await start({...gift,sku:'snowflakes_20'})).status,400);
 assert.equal((await start({...gift,source:'https://untrusted.example'})).status,400);
 const pack=await start({sku:'snowflakes_20',clientKey:randomUUID()});
 assert.equal(paramsSeen.successUrl,`${origin}/wallet?purchase=${pack.data.orderId}`);
 const prematureRefund={...eventFor(pack.data.orderId,{orderId:null,refundedAmount:'4.99',originalPayment:{total:'4.99'},refundStatus:'succeeded'}),eventType:'refund.succeeded'};
 assert.equal((await notify(prematureRefund)).status,409);
 assert.equal((await call(`orders/${pack.data.orderId}`,'GET',undefined,writer)).data.status,'checkout');
 for(const item of catalog.noteStyles){
  const body={...gift,sku:item.id,clientKey:item.id===gift.sku?gift.clientKey:randomUUID()};
  const created=await start(body);assert.equal(created.status,200);
  assert.equal(paramsSeen.successUrl,`${origin}/gift?purchase=${created.data.orderId}`);
  assert.equal(paramsSeen.priceSnapshot.amount,(item.amountCents/100).toFixed(2));
  assert.equal((await start(body)).data.orderId,created.data.orderId);
  assert.equal((await start({...body,source:''})).status,409);
  assert.equal((await call(`orders/${created.data.orderId}`,'GET',undefined,writer)).data.source,'gift');
 }
 const giftOrders=(await call('wallet','GET',undefined,writer)).data.orders;
 const frosted=giftOrders.find(o=>o.sku==='wrap_frosted');
 const paidGift=eventFor(frosted.id,{chargedAmount:'4.99',listPrice:{total:'4.99'},orderMetadata:{sku:frosted.sku,calendarId:''}});
 assert.equal((await notify({...paidGift,data:{...paidGift.data,orderId:true}})).status,409);
 assert((await Promise.all([notify(paidGift),notify(paidGift)])).every(r=>r.status===200));
 assert.equal((await call('wallet','GET',undefined,writer)).data.wraps.wrap_frosted,1);
 const giftEvents=(await analytics()).filter(e=>e.path==='/gift'&&e.name!=='checkout_started');
 assert.deepEqual(giftEvents.map(e=>e.name),['checkout_completed','purchase']);
 for(const e of giftEvents)assert.deepEqual(JSON.parse(e.props),{environment:'test',amount_usd:4.99,plan:frosted.sku,offer_id:frosted.sku,order_id:frosted.id,provider:'waffo'});
 const linked=giftOrders.find(o=>o.sku===gift.sku);
 assert.equal(linked.source,'gift');
 await db.prepare('UPDATE shop_orders SET checkout_expires_at=? WHERE id=?').bind(new Date(Date.now()-1000).toISOString(),linked.id).run();
 const closed=await start(gift);
 assert.equal(closed.status,409);assert.equal(closed.data.canRetry,false);assert(!closed.data.checkoutUrl);
 assert.equal((await call('wallet','GET',undefined,writer)).data.orders.find(o=>o.id===linked.id).status,'expired');
 assert.equal((await notify(expiry(`fixture-wrap-${linked.id}`,null))).status,200);
 assert.equal((await call(`orders/${linked.id}`,'GET',undefined,writer)).data.canRetry,true);
 assert.equal((await analytics()).filter(e=>e.path==='/gift'&&e.name==='checkout_started').length,4);
 analyticsDown=true;
 const restarted=await start(gift);assert.equal(restarted.status,200);assert.notEqual(restarted.data.orderId,linked.id);
 assert.equal((await call(`orders/${linked.id}`,'GET',undefined,writer)).data.canRetry,false);
 const wrapPaid=eventFor(restarted.data.orderId,{chargedAmount:'2.99',listPrice:{total:'2.99'},orderMetadata:{sku:'wrap_gold',calendarId:''}});
 assert.equal((await notify(wrapPaid)).status,200);
 assert.equal((await call('wallet','GET',undefined,writer)).data.wraps.wrap_gold,1);
 const wrapRefund={...wrapPaid,eventId:randomUUID(),eventType:'refund.succeeded',data:{...wrapPaid.data,refundedAmount:'2.99',originalPayment:{total:'2.99'},refundStatus:'succeeded'}};
 assert.equal((await notify(wrapRefund)).status,200);
 assert.equal((await call('wallet','GET',undefined,writer)).data.wraps.wrap_gold,0);
 console.log('PASS: local D1, signed fixtures, expiry with and without a provider order, concurrent retries, late payments, server-only analytics, outage isolation, four gift returns, wallet and calendar checkout. No provider payment was made.');
}finally{
 for(const id of eventIds)await db.prepare('DELETE FROM shipsite_events WHERE id=?').bind(id).run();
 for(const id of orderIds)await db.batch([
  db.prepare('DELETE FROM calendar_entitlements WHERE order_id=?').bind(id),
  db.prepare('DELETE FROM shop_grants WHERE order_id=?').bind(id),
  db.prepare('DELETE FROM shop_events WHERE order_id=?').bind(id),
  db.prepare('DELETE FROM shop_orders WHERE id=?').bind(id)
 ]);
 await db.prepare('DELETE FROM calendars WHERE id IN (?,?)').bind(calendarId,otherCalendar).run();
 await proxy.dispose();
}
