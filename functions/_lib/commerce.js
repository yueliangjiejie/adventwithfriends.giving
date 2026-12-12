import { WaffoPancake, verifyWebhook, TaxCategory } from '@waffo/pancake-ts';
import catalog from '../../public/shop-catalog.json' with {type:'json'};
import productIds from '../../config/waffo-products.json' with {type:'json'};
import { shopItems, walletHash, walletGrants, shopEnvironment } from './wrapping.js';

const GOLD = catalog.calendarGifts.find(item => item.id === 'calendar_gold');
const reply = (data, status = 200) => Response.json(data, {status, headers:{'cache-control':'no-store'}});
const failure = (message, status = 400) => reply({error:message}, status);

function products(env) {
  let configured = {};
  try { configured = JSON.parse(env.WAFFO_PRODUCT_IDS || '{}'); } catch { /* Invalid mappings cannot open a product. */ }
  return { ...productIds[shopEnvironment(env)], ...configured };
}

// The live release ships WAFFO_ENVIRONMENT='live' for production sales. Storage, the approved
// product catalog and grants keep 'prod' as the production value, so configuration guards accept
// either production name while every D1 write and webhook comparison normalizes through
// shopEnvironment(); the test environment stays strict.
const productionName = value => value === 'prod' || value === 'live';
const storageName = value => value === 'test' ? 'test' : 'prod';

export function shopReady(env) {
  if (!env.PUBLIC_ORIGIN) return false;
  const production = shopEnvironment(env)==='prod';
  try { if (production && new URL(env.PUBLIC_ORIGIN).protocol!=='https:') return false; } catch { return false; }
  return env.WAFFO_SALES_ENABLED === 'true' && ['test','prod','live'].includes(env.WAFFO_ENVIRONMENT)
    && (env.WAFFO_CREDENTIAL_ENVIRONMENT === env.WAFFO_ENVIRONMENT || (productionName(env.WAFFO_ENVIRONMENT) && productionName(env.WAFFO_CREDENTIAL_ENVIRONMENT)))
    && Boolean(env.WAFFO_MERCHANT_ID && env.WAFFO_PRIVATE_KEY && env.WAFFO_STORE_ID && env.PUBLIC_ORIGIN)
    && shopItems.some(item => products(env)[item.id]);
}

async function owner(db, request, calendarId) {
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i,'') || '';
  if (supplied.length < 32 || supplied.length > 256) return false;
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(supplied));
  const hash = [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return Boolean(await db.prepare('SELECT id FROM calendars WHERE id=? AND (owner_token_hash=? OR EXISTS(SELECT 1 FROM owner_sessions WHERE calendar_id=calendars.id AND token_hash=?))').bind(calendarId,hash,hash).first());
}

const provider = {
  create(env, params, orderId) {
    const client = new WaffoPancake({merchantId:env.WAFFO_MERCHANT_ID,privateKey:env.WAFFO_PRIVATE_KEY.replace(/\\n/g,'\n')});
    return client.checkout.createSession(params,{idempotencyKey:orderId});
  },
  verify(env, raw, signature) { return verifyWebhook(raw,signature,{environment:shopEnvironment(env)}); }
};

// Strict display-amount parsing; never use browser-provided prices.
function cents(value) {
  if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction=''] = value.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}

async function readBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  let size=0; const chunks=[];
  while (true) {
    const {done,value}=await reader.read(); if(done)break;
    size+=value.byteLength;
    if(size>limit){await reader.cancel();throw new Error('body_limit');}
    chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return new TextDecoder().decode(bytes);
}

export async function handleCommerce(request, env, service = provider) {
  try { return await route(request,env,service); }
  catch (error) { console.error(JSON.stringify({event:'commerce_request_failed',name:error?.name||'Error'})); return failure('The shop could not complete this request. Please try again later.',503); }
}

async function route(request, env, service) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api\/shop\/?/,'').split('/').filter(Boolean);
  if (request.method==='GET' && path[0]==='status') return reply({salesOpen:shopReady(env),environment:shopEnvironment(env),availableSkus:shopReady(env)?shopItems.filter(item=>products(env)[item.id]).map(item=>item.id):[],supportedSkus:shopItems.map(item=>item.id)});
  if (!env.DB) return failure('The shop database is not configured.',503);
  if (request.method==='GET' && path[0]==='wallet') {
    const actor=await walletHash(request);
    if(!actor)return failure('Open your saved snowflake wallet in this browser.',403);
    const grants=await walletGrants(env.DB,actor,shopEnvironment(env));
    const orders=(await env.DB.prepare('SELECT id,sku,status,amount_cents AS amountCents,calendar_id AS calendarId FROM shop_orders WHERE actor_hash=? AND environment=? ORDER BY created_at DESC LIMIT 30').bind(actor,shopEnvironment(env)).all()).results;
    return reply({snowflakes:grants.filter(g=>g.sku.startsWith('snowflakes_')).reduce((sum,g)=>sum+g.remaining,0),wraps:Object.fromEntries(catalog.noteStyles.map(item=>[item.id,grants.filter(g=>g.sku===item.id).reduce((sum,g)=>sum+g.remaining,0)])),orders,exists:orders.length>0,environment:shopEnvironment(env)});
  }
  if (request.method==='POST' && path[0]==='webhook') return receiveEvent(request,env,service);
  if (request.method==='POST' && request.headers.get('origin')!==url.origin) return failure('Please open checkout from this calendar website.',403);
  if (request.method==='POST' && path[0]==='checkout') {
    if (!shopReady(env)) return failure('Online purchases are not open yet.',503);
    if (url.origin!==new URL(env.PUBLIC_ORIGIN).origin) return failure('Checkout is not enabled on this website address.',403);
    let data;
    try {data=JSON.parse(await readBody(request,2048));} catch {return failure('Please send valid checkout details.');}
    const item=shopItems.find(item=>item.id===data?.sku),productId=item&&products(env)[item.id];
    if(!item||!productId)return failure('That product is not available for purchase yet.');
    const calendarId=typeof data.calendarId==='string'?data.calendarId:'';
    const actor=await walletHash(request);
    if(item.id===GOLD.id) {
      if (!(await owner(env.DB,request,calendarId))) return failure('Open your calendar as its maker before upgrading it.',403);
      const calendar=await env.DB.prepare('SELECT mode,deleting FROM calendars WHERE id=?').bind(calendarId).first();
      if(calendar.mode==='story'||calendar.deleting)return failure('This decoration belongs on a friends’ notes calendar.');
    } else if(!actor)return failure('Your saved wallet identity is needed for this purchase.',403);
    const clientKey=typeof data.clientKey==='string'&&/^[a-f0-9-]{36}$/.test(data.clientKey)?data.clientKey:null;
    if(item.id!==GOLD.id&&!clientKey)return failure('Please refresh the purchase button and try again.');
    const existing = item.id===GOLD.id
      ? await env.DB.prepare("SELECT id,status,checkout_url FROM shop_orders WHERE calendar_id=? AND sku=? AND environment=? AND status NOT IN ('refunded') ORDER BY created_at DESC LIMIT 1").bind(calendarId,item.id,shopEnvironment(env)).first()
      // A stuck order from a lost provider response must not block a fresh checkout with a new
      // client key. The user explicitly starts that new order from the status dialog, and the
      // original order stays in the ledger for reconciliation.
      : await env.DB.prepare("SELECT id,status,checkout_url FROM shop_orders WHERE actor_hash=? AND environment=? AND client_key=? ORDER BY created_at DESC LIMIT 1").bind(actor,shopEnvironment(env),clientKey).first();
    if (existing) {
      if(existing.status==='checkout')return reply({orderId:existing.id,checkoutUrl:existing.checkout_url,status:existing.status});
      return failure(existing.status==='paid'?'This calendar already owns this decoration.':'This purchase is awaiting confirmation. Please check the order before trying again.',409);
    }
    const window=Math.floor(Date.now()/60000);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`shop:${request.headers.get('cf-connecting-ip')||'local'}`));
    const rateKey=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    const rate=await env.DB.prepare('INSERT INTO request_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING count').bind(rateKey,window).first();
    if(rate.count>10)return failure('Please wait a minute before starting another checkout.',429);
    const id=crypto.randomUUID(), now=new Date().toISOString();
    try {await env.DB.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash,client_key,product_id) VALUES(?,?,?,?,?,'creating',?,?,?,?)").bind(id,calendarId,item.id,shopEnvironment(env),item.amountCents,now,actor||null,clientKey,productId).run();}
    catch {return failure('A checkout is already being prepared for this calendar.',409);}
    try {
      const session = await service.create(env,{
        productId,currency:'USD',
        priceSnapshot:{amount:(item.amountCents/100).toFixed(2),taxCategory:TaxCategory.DigitalGoods,taxIncluded:true},
        orderMerchantExternalId:id,metadata:{holidayOrderId:id,sku:item.id,calendarId},
        successUrl:calendarId?`${new URL(env.PUBLIC_ORIGIN).origin}/calendar/${encodeURIComponent(calendarId)}?purchase=${id}`:`${new URL(env.PUBLIC_ORIGIN).origin}/wallet?purchase=${id}`,
        expiresInSeconds:1800,allowPromotionCodes:false
      },id);
      const checkout = new URL(session.checkoutUrl);
      if(checkout.protocol!=='https:' || !(checkout.hostname==='pancake.waffo.ai'||checkout.hostname.endsWith('.waffo.ai')))throw new Error('unexpected_checkout');
      await env.DB.prepare("UPDATE shop_orders SET session_id=?,checkout_url=?,status=CASE WHEN status='creating' THEN 'checkout' ELSE status END WHERE id=?").bind(session.sessionId,session.checkoutUrl,id).run();
      return reply({orderId:id,checkoutUrl:session.checkoutUrl,status:'checkout'});
    } catch (error) {
      console.error(JSON.stringify({event:'waffo_checkout_failed',name:error?.name||'Error',message:String(error?.message||'').slice(0,300),status:error?.status}));
      // A lost response can still mean a remote session exists. Do not create another order blindly.
      await env.DB.prepare("UPDATE shop_orders SET status='unknown' WHERE id=? AND status='creating'").bind(id).run();
      return reply({error:'We could not confirm checkout creation. This order is saved. Check its status before trying another payment.',orderId:id},503);
    }
  }
  if (request.method==='GET' && path[0]==='orders' && path[1]) {
    const order=await env.DB.prepare('SELECT id,calendar_id,sku,environment,status,amount_cents,actor_hash FROM shop_orders WHERE id=?').bind(path[1]).first();
    const actor=await walletHash(request);
    if(!order || order.environment!==shopEnvironment(env) || !(order.actor_hash&&actor===order.actor_hash||order.sku===GOLD.id&&await owner(env.DB,request,order.calendar_id)))return failure('This order is not available in this browser.',403);
    return reply({id:order.id,calendarId:order.calendar_id,sku:order.sku,status:order.status,amountCents:order.amount_cents,currency:'USD',environment:order.environment});
  }
  return failure('Shop endpoint not found.',404);
}

async function receiveEvent(request,env,service) {
  if(!['test','prod','live'].includes(env.WAFFO_ENVIRONMENT)||!env.WAFFO_STORE_ID)return failure('Webhook is not configured.',503);
  let event;
  try {event=service.verify(env,await readBody(request,65536),request.headers.get('x-waffo-signature'));}
  catch {return failure('Invalid payment notification.',401);}
  if(event.storeId!==env.WAFFO_STORE_ID || storageName(event.mode)!==shopEnvironment(env))return failure('Payment environment or store does not match.',403);
  if(!['order.completed','refund.succeeded'].includes(event.eventType))return reply({received:true,ignored:true});
  const data=event.data;
  const reference=data?.orderMerchantExternalId;
  if(typeof reference!=='string'||!event.eventId)return failure('Payment order reference is missing.');
  const order=await env.DB.prepare('SELECT * FROM shop_orders WHERE id=? AND environment=?').bind(reference,shopEnvironment(env)).first();
  const item=order&&shopItems.find(item=>item.id===order.sku);
  if(!item)return failure('Payment order was not found.',404);
  const duplicate=await env.DB.prepare('SELECT 1 FROM shop_events WHERE store_id=? AND environment=? AND event_type=? AND event_id=?').bind(event.storeId,event.mode,event.eventType,event.eventId).first();
  if(duplicate)return reply({received:true,duplicate:true});
  const now=new Date().toISOString();
  const record=env.DB.prepare('INSERT OR IGNORE INTO shop_events(store_id,environment,event_type,event_id,order_id,created_at) VALUES(?,?,?,?,?,?)').bind(event.storeId,shopEnvironment(env),event.eventType,event.eventId,order.id,now);
  if(event.eventType==='order.completed') {
    const paid=cents(data.chargedAmount);
    const expected=cents(data.listPrice?.total);
    if(data.currency!=='USD'||paid!==order.amount_cents||expected!==order.amount_cents||data.orderStatus!=='completed'||data.paymentStatus!=='succeeded'||data.orderMetadata?.sku!==order.sku||data.orderMetadata?.calendarId!==order.calendar_id||!data.orderId)return failure('Payment details do not match this purchase.',409);
    if(order.provider_order_id && order.provider_order_id!==data.orderId)return failure('Payment order does not match.',409);
    if(order.status==='refunded'||order.refunded_cents>0)return reply({received:true,ignored:true});
    await env.DB.batch([
      record,
      env.DB.prepare("UPDATE shop_orders SET status='paid',provider_order_id=? WHERE id=? AND status!='refunded'").bind(data.orderId,order.id),
      env.DB.prepare("INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id,active) SELECT calendar_id,sku,environment,id,1 FROM shop_orders WHERE id=? AND sku='calendar_gold' AND status='paid' AND EXISTS(SELECT 1 FROM calendars WHERE calendars.id=shop_orders.calendar_id AND calendars.deleting=0) ON CONFLICT(calendar_id,sku,environment) DO UPDATE SET active=1,order_id=excluded.order_id").bind(order.id),
      env.DB.prepare("INSERT OR IGNORE INTO shop_grants(order_id,actor_hash,environment,sku,units) SELECT id,actor_hash,environment,sku,? FROM shop_orders WHERE id=? AND status='paid' AND actor_hash IS NOT NULL AND sku!='calendar_gold'").bind(item.quantity||1,order.id)
    ]);
  } else {
    const refund=cents(data.refundedAmount);
    const original=cents(data.originalPayment?.total);
    if(data.currency!=='USD'||data.orderId!==order.provider_order_id||data.refundStatus!=='succeeded'||original!==order.amount_cents||(data.originalChargedAmount!==undefined&&cents(data.originalChargedAmount)!==order.amount_cents)||!refund||refund>original)return failure('Refund does not match the recorded payment.',409);
    // An event-ledger aggregate makes replayed/parallel deliveries count each refund only once.
    await env.DB.batch([
      record,
      env.DB.prepare("UPDATE shop_orders SET refunded_cents=CASE WHEN changes()=1 THEN refunded_cents+? ELSE refunded_cents END WHERE id=?").bind(refund,order.id),
      env.DB.prepare("UPDATE shop_orders SET status=CASE WHEN refunded_cents>=amount_cents THEN 'refunded' ELSE 'review' END WHERE id=?").bind(order.id),
      env.DB.prepare("UPDATE calendar_entitlements SET active=0 WHERE order_id=?").bind(order.id),
      env.DB.prepare('UPDATE shop_grants SET active=0 WHERE order_id=?').bind(order.id)
    ]);
  }
  return reply({received:true});
}
