import assert from 'node:assert/strict';
import {generateKeyPairSync,createSign,randomBytes,createHash,randomUUID} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';
import {verifyWebhook} from '@waffo/pancake-ts';
import {handleCommerce} from '../functions/_lib/commerce.js';

const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
const db=proxy.env.DB;
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
const secret=randomBytes(32).toString('hex'),calendarId=randomBytes(8).toString('hex');
const env={DB:db,WAFFO_SALES_ENABLED:'true',WAFFO_ENVIRONMENT:'test',WAFFO_CREDENTIAL_ENVIRONMENT:'test',WAFFO_MERCHANT_ID:'fixture-merchant',WAFFO_PRIVATE_KEY:'fixture-not-real',WAFFO_STORE_ID:'fixture-store',WAFFO_PRODUCT_IDS:'{"calendar_gold":"fixture-product"}',PUBLIC_ORIGIN:'http://localhost:8788'};
const origin=env.PUBLIC_ORIGIN;
let remoteCalls=0,paramsSeen;
const service={
 async create(_env,params,id){remoteCalls++;paramsSeen=params;assert.equal(params.priceSnapshot.amount,'7.99');assert.equal(params.priceSnapshot.taxCategory,'digital_goods');assert.equal(params.priceSnapshot.taxIncluded,true);assert.equal(params.orderMerchantExternalId,id);return {sessionId:`fixture-${id}`,checkoutUrl:`https://pancake.waffo.ai/store/fixture/checkout/${id}`};},
 verify(_env,raw,signature){return verifyWebhook(raw,signature,{publicKey});}
};
async function call(path,method='GET',body,extra={},svc=service,currentEnv=env){
 const req=new Request(`${origin}/api/shop/${path}`,{method,headers:{origin,authorization:`Bearer ${secret}`,...extra},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await handleCommerce(req,currentEnv,svc);return {status:result.status,data:await result.json()};
}
function eventFor(orderId,overrides={}){return {id:'fixture-payment',timestamp:new Date().toISOString(),eventType:'order.completed',eventId:'fixture-payment',storeId:env.WAFFO_STORE_ID,mode:'test',data:{orderMerchantExternalId:orderId,orderId:'fixture-provider-order',currency:'USD',chargedAmount:'7.99',listPrice:{total:'7.99',taxAmount:'0.00'},orderStatus:'completed',paymentStatus:'succeeded',orderMetadata:{sku:'calendar_gold',calendarId},...overrides}};}
async function notify(event,{signature,body}={}){
 const raw=body??JSON.stringify(event),t=String(Date.now());
 const signed=signature??`t=${t},v1=${createSign('RSA-SHA256').update(`${t}.${raw}`).sign(privateKey,'base64')}`;
 const result=await handleCommerce(new Request(`${origin}/api/shop/webhook`,{method:'POST',headers:{'x-waffo-signature':signed},body:raw}),env,service);
 return {status:result.status,data:await result.json()};
}
let orderId;
try{
 await db.prepare('INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,created_at) VALUES(?,?,?,?,?,?,?)').bind(calendarId,'Commerce fixture','gingerbread',2026,'America/New_York',createHash('sha256').update(secret).digest('hex'),new Date().toISOString()).run();
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{},service,{...env,WAFFO_SALES_ENABLED:'false'})).status,503);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{},service,{...env,WAFFO_CREDENTIAL_ENVIRONMENT:'prod'})).status,503);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{origin:'https://untrusted.example'})).status,403);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId},{authorization:'Bearer wrong'})).status,403);
 assert.equal((await call('checkout','POST',{sku:'not-a-product',calendarId})).status,400);
 const checkout=await call('checkout','POST',{sku:'calendar_gold',calendarId,amountCents:1});assert.equal(checkout.status,200);orderId=checkout.data.orderId;assert.equal(remoteCalls,1);assert(paramsSeen.successUrl.includes(`purchase=${orderId}`));
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).data.orderId,orderId);assert.equal(remoteCalls,1);
 const row=()=>db.prepare('SELECT * FROM shop_orders WHERE id=?').bind(orderId).first();
 assert.equal((await row()).status,'checkout');
 assert.equal((await call(`orders/${orderId}`,'GET',undefined,{authorization:'Bearer wrong'})).status,403);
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
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM shop_events WHERE order_id=?').bind(orderId).first()).n,1);
 assert.equal((await db.prepare('SELECT active FROM calendar_entitlements WHERE order_id=?').bind(orderId).first()).active,1);
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).status,409);
 const {chargedAmount,listPrice,...refundData}=event.data;
 const refund={...event,eventId:'fixture-refund',eventType:'refund.succeeded',data:{...refundData,refundedAmount:'7.99',originalPayment:listPrice,originalChargedAmount:chargedAmount,refundStatus:'succeeded'}};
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
 const broken={...service,async create(){throw new Error('simulated lost provider response');}};
 const uncertain=await call('checkout','POST',{sku:'calendar_gold',calendarId},{},broken);assert.equal(uncertain.status,503);assert(uncertain.data.orderId);const uncertainId=uncertain.data.orderId;
 assert.equal((await call('checkout','POST',{sku:'calendar_gold',calendarId})).status,409);
 assert.equal((await db.prepare('SELECT status FROM shop_orders WHERE id=?').bind(uncertainId).first()).status,'unknown');
 const walletEnv={...env,WAFFO_PRODUCT_IDS:JSON.stringify({calendar_gold:'fixture-product',wrap_gold:'fixture-wrap'})};
 const walletService={...service,async create(_env,params,id){assert.equal(params.priceSnapshot.amount,'2.99');return {sessionId:`fixture-wrap-${id}`,checkoutUrl:`https://pancake.waffo.ai/store/fixture/checkout/${id}`};}};
 const keyA=randomUUID(),keyB=randomUUID();
 const staleWalletOrder=await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyA},{'x-writer-token':secret},broken,walletEnv);
 assert.equal(staleWalletOrder.status,503);assert(staleWalletOrder.data.orderId);
 const retryWalletOrder=await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyB},{'x-writer-token':secret},walletService,walletEnv);
 assert.equal(retryWalletOrder.status,200);assert.notEqual(retryWalletOrder.data.orderId,staleWalletOrder.data.orderId);
 assert.equal((await call('checkout','POST',{sku:'wrap_gold',calendarId:'',clientKey:keyB},{'x-writer-token':secret},walletService,walletEnv)).data.orderId,retryWalletOrder.data.orderId);
 assert.equal((await db.prepare('SELECT status FROM shop_orders WHERE id=?').bind(staleWalletOrder.data.orderId).first()).status,'unknown');
 console.log('PASS: actual local D1 orders/transactions; canonical $7.99; owner/origin/product guards; real SDK RSA verification of locally signed fixtures; tamper/store/mode/amount rejection; concurrent/replayed callbacks grant once; refund replay/revocation; late callback protection; uncertain checkout cannot create a second charge for the same client key, while a wallet item with a stale order can start a fresh checkout. Provider checkout response is simulated; this is not a real Waffo sandbox payment.');
}finally{
 await db.prepare('DELETE FROM calendar_entitlements WHERE calendar_id=?').bind(calendarId).run();
 await db.prepare('DELETE FROM shop_events WHERE order_id IN (SELECT id FROM shop_orders WHERE calendar_id=?)').bind(calendarId).run();
 await db.prepare('DELETE FROM shop_orders WHERE calendar_id=?').bind(calendarId).run();
 await db.prepare("DELETE FROM shop_orders WHERE sku='wrap_gold' AND calendar_id=''").run();
 await db.prepare('DELETE FROM calendars WHERE id=?').bind(calendarId).run();
 await proxy.dispose();
}
