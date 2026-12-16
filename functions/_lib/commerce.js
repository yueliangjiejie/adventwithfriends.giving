import { WaffoPancake, verifyWebhook, TaxCategory } from '@waffo/pancake-ts';
import catalog from '../../public/shop-catalog.json' with {type:'json'};
import productIds from '../../config/waffo-products.json' with {type:'json'};
import { deluxeScenes, shopItems, walletHash, walletGrants, shopEnvironment, wrapStatements } from './wrapping.js';
import { recordEvent } from './site-events.js';

import { enabledKeepsake, keepsakeAccess } from './keepsakes.js';
const items = [...shopItems, ...catalog.keepsakes];
const GOLD = catalog.calendarGifts.find(item => item.id === 'calendar_gold');
const CHECKOUT_SECONDS = 1800;
const reply = (data, status = 200) => Response.json(data, {status, headers:{'cache-control':'no-store'}});
const failure = (message, status = 400) => reply({error:message}, status);

// A historical order must not offer another retry after a replacement exists.
const orderDetails=`SELECT o.*,CASE WHEN o.expired_without_order=1 THEN EXISTS(
  SELECT 1 FROM shop_orders newer WHERE newer.rowid>o.rowid AND newer.environment=o.environment
  AND newer.sku=o.sku AND CASE WHEN o.sku='calendar_gold' THEN newer.calendar_id=o.calendar_id
  ELSE newer.actor_hash=o.actor_hash END
) END AS replaced FROM shop_orders o`;

function orderState(order) {
  const end=Math.min(Date.parse(order.created_at)+CHECKOUT_SECONDS*1000,order.checkout_expires_at?Date.parse(order.checkout_expires_at):Infinity);
  const expired=order.status==='checkout' && (order.expired_without_order || !(end>Date.now()));
  const postSend=order.post_note_id?{noteId:order.post_note_id,wrapSku:order.post_wrap_sku,scene:order.post_scene}:undefined;
  return {status:expired?'expired':order.status,canRetry:Boolean(expired&&order.expired_without_order&&!order.replaced),source:order.checkout_source,postSend,...(order.replaced?{replaced:true}:{})};
}

async function checkSentNote(db, actor, calendarId, noteId, wholeCalendar=false) {
  if(!actor||typeof noteId!=='string'||typeof calendarId!=='string')return failure('Open your own sent note to continue.',403);
  const note=await db.prepare(`SELECT c.timezone,c.calendar_year,d.door,w.note_id FROM notes n
    JOIN calendars c ON c.id=n.calendar_id AND c.mode='friends' AND c.deleting=0
    LEFT JOIN opened_doors d ON d.calendar_id=n.calendar_id AND d.door=n.door_number
    LEFT JOIN note_wraps w ON w.note_id=n.id
    WHERE n.id=? AND n.calendar_id=? AND n.writer_token_hash=?`).bind(noteId,calendarId,actor).first();
  if(!note)return failure('Open your own sent note to continue.',403);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:note.timezone}).format(new Date());
  if(note.door||today>=note.calendar_year+'-12-25')return failure('This note can no longer be wrapped. Your wallet is unchanged.',409);
  if(!wholeCalendar&&note.note_id)return failure('This note already had a special wrap. Your wallet is unchanged.',409);
}

function paymentEvent(env,name,sku,amountCents,source,calendarId,orderId) {
  const path=source==='gift'?'/gift':calendarId?'/calendar':'/wallet';
  const props={environment:shopEnvironment(env),amount_usd:amountCents/100,provider:'waffo',order_id:orderId,offer_id:sku,
    ...(name==='checkout_started'?{plan_id:sku}:{plan:sku})};
  return recordEvent(env,{name,path,props},{paymentEvent:true}).catch(()=>{});
}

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
    && items.some(item => products(env)[item.id] && enabledKeepsake(env,item.id));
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
  if (request.method==='GET' && path[0]==='status') return reply({salesOpen:shopReady(env),environment:shopEnvironment(env),availableSkus:shopReady(env)?items.filter(item=>products(env)[item.id] && enabledKeepsake(env,item.id)).map(item=>item.id):[],supportedSkus:shopItems.map(item=>item.id)});
  if (!env.DB) return failure('The shop database is not configured.',503);
  if (request.method==='GET' && path[0]==='keepsake') {
    const access=await keepsakeAccess(env,request,owner,url.searchParams.get('calendar'));
    if(!access) return failure('Open your own calendar after December 24.',403);
    return reply({...access,available:Boolean(shopReady(env) && products(env).calendar_book && enabledKeepsake(env,'calendar_book'))});
  }
  if (request.method==='GET' && path[0]==='wallet') {
    const actor=await walletHash(request);
    if(!actor)return failure('Open your saved snowflake wallet in this browser.',403);
    const grants=await walletGrants(env.DB,actor,shopEnvironment(env));
    const rows=(await env.DB.prepare(`${orderDetails} WHERE actor_hash=? AND environment=? ORDER BY created_at DESC LIMIT 30`).bind(actor,shopEnvironment(env)).all()).results;
    const orders=rows.map(order=>({id:order.id,sku:order.sku,amountCents:order.amount_cents,calendarId:order.calendar_id,...orderState(order)}));
    return reply({snowflakes:grants.filter(g=>g.sku.startsWith('snowflakes_')).reduce((sum,g)=>sum+g.remaining,0),wraps:Object.fromEntries(catalog.noteStyles.map(item=>[item.id,grants.filter(g=>g.sku===item.id).reduce((sum,g)=>sum+g.remaining,0)])),orders,exists:orders.length>0||grants.some(g=>g.sku==='snowflakes_reward'),environment:shopEnvironment(env)});
  }
  if (request.method==='POST' && path[0]==='webhook') return receiveEvent(request,env,service);
  if (request.method==='POST' && request.headers.get('origin')!==url.origin) return failure('Please open checkout from this calendar website.',403);
  if (request.method==='POST' && path[0]==='wrap-note') {
    let data;
    try {data=JSON.parse(await readBody(request,2048));} catch {return failure('Please send valid wrapping details.');}
    const actor=await walletHash(request);
    const denied=await checkSentNote(env.DB,actor,data?.calendarId,data?.noteId);
    if(denied)return denied;
    try {
      const statements=await wrapStatements(env.DB,data.noteId,actor,shopEnvironment(env),data.wrapping,true);
      if(!statements.length)return failure('Choose a special wrap for your note.');
      await env.DB.batch(statements);
      return reply({wrapped:true});
    } catch(error) {
      if(String(error).includes('invalid_wrapping_selection'))return failure('Choose an available wrap and payment method.');
      if(String(error).includes('insufficient_wrapping_credit'))return failure('Check your wallet for enough snowflakes or a matching wrap.',409);
      if(/note_unavailable|UNIQUE|FOREIGN KEY/.test(String(error)))return failure('This note changed or was opened. No additional credit was spent.',409);
      throw error;
    }
  }
  if (request.method==='POST' && path[0]==='checkout') {
    if (!shopReady(env)) return failure('Online purchases are not open yet.',503);
    if (url.origin!==new URL(env.PUBLIC_ORIGIN).origin) return failure('Checkout is not enabled on this website address.',403);
    let data;
    try {data=JSON.parse(await readBody(request,2048));} catch {return failure('Please send valid checkout details.');}
    const item=items.find(item=>item.id===data?.sku),productId=item&&products(env)[item.id];
    if(!item||!productId||!enabledKeepsake(env,item.id))return failure('That product is not available for purchase yet.');
    const calendarId=typeof data.calendarId==='string'?data.calendarId:'';
    const source=data.source??'';
    if(source!=='' && (source!=='gift'||(data.calendarId??'')!==''||!catalog.noteStyles.some(style=>style.id===item.id)))return failure('Choose a single gift wrap for this checkout.');
    const actor=await walletHash(request);
    const noteId=data.noteId??null;
    let wrapSku=null, scene=null;
    if (item.id==='calendar_book') {
      if (!actor || noteId!==null) return failure('Open the original calendar first.',403);
      const access=await keepsakeAccess(env,request,owner,calendarId);
      if (!access) return failure('Open your own calendar after December 24.',403);
      if (access.paid) return failure('This calendar already has a printable booklet.',409);
    } else if(noteId!==null) {
      if(source)return failure('Choose a calendar note for this purchase.');
      const denied=await checkSentNote(env.DB,actor,calendarId,noteId,item.id===GOLD.id);
      if(denied)return denied;
      if(item.id!==GOLD.id) {
        const pack=item.id.startsWith('snowflakes_');
        const style=catalog.noteStyles.find(style=>style.id===(pack?data.wrapSku:item.id));
        if(!style||(pack&&!style.snowflakeCost))return failure('Choose a matching wrapping style.');
        wrapSku=style.id;
        if(wrapSku==='wrap_deluxe') {
          if(!deluxeScenes.includes(data.scene))return failure('Choose a Deluxe scene.');
          scene=data.scene;
        }
      }
    } else if(item.id===GOLD.id) {
      if (!(await owner(env.DB,request,calendarId))) return failure('Open your calendar as its maker before upgrading it.',403);
      const calendar=await env.DB.prepare('SELECT mode,deleting FROM calendars WHERE id=?').bind(calendarId).first();
      if(calendar.mode==='story'||calendar.deleting)return failure('This decoration belongs on a friends’ notes calendar.');
    } else if(!actor)return failure('Your saved wallet identity is needed for this purchase.',403);
    const clientKey=typeof data.clientKey==='string'&&/^[a-f0-9-]{36}$/.test(data.clientKey)?data.clientKey:null;
    if((item.id!==GOLD.id||noteId)&&!clientKey)return failure('Please refresh the purchase button and try again.');
    // A new client key cannot bypass a payment awaiting confirmation.
    const existing = item.id===GOLD.id
      ? await env.DB.prepare("SELECT * FROM shop_orders WHERE calendar_id=? AND sku=? AND environment=? AND status!='refunded' AND (expired_without_order=0 OR status='review') ORDER BY status='review' DESC,created_at DESC LIMIT 1").bind(calendarId,item.id,shopEnvironment(env)).first()
      : await env.DB.prepare("SELECT * FROM shop_orders WHERE actor_hash=? AND environment=? AND (expired_without_order=0 OR status='review') AND (client_key=? OR (sku=? AND status IN ('creating','checkout','unknown','review'))) ORDER BY status='review' DESC,created_at DESC LIMIT 1").bind(actor,shopEnvironment(env),clientKey,item.id).first();
    if (existing) {
      if(item.id===GOLD.id && (noteId||existing.post_note_id) && (!existing.post_note_id||!noteId||existing.actor_hash!==actor))
        return failure('This calendar already has a gold upgrade or a payment in progress.',409);
      const state=orderState(existing);
      if(state.status==='checkout'&&existing.sku===item.id&&existing.calendar_id===calendarId&&existing.checkout_source===source&&existing.post_note_id===noteId&&existing.post_wrap_sku===wrapSku&&existing.post_scene===scene)return reply({orderId:existing.id,checkoutUrl:existing.checkout_url,status:state.status});
      const error=state.status==='expired'?'This checkout link has expired. Check your payment status or contact support with this order reference before paying again.':state.status==='paid'?'This order has already been paid.':'Check your existing order before trying another payment.';
      return reply({error,orderId:existing.id,...state},409);
    }
    if(noteId && wrapSku===item.id && (await walletGrants(env.DB,actor,shopEnvironment(env))).some(g=>g.sku===wrapSku && g.remaining>0)) return failure('You already have this wrap. Open your sent note to apply it.',409);
    const window=Math.floor(Date.now()/60000);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`shop:${request.headers.get('cf-connecting-ip')||'local'}`));
    const rateKey=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    const rate=await env.DB.prepare('INSERT INTO request_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING count').bind(rateKey,window).first();
    if(rate.count>10)return failure('Please wait a minute before starting another checkout.',429);
    const id=crypto.randomUUID(), now=new Date().toISOString();
    try {
      const inserted=await env.DB.prepare(`INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash,client_key,product_id,checkout_source,post_note_id,post_wrap_sku,post_scene)
        SELECT ?,?,?,?,?,'creating',?,?,?,?,?,?,?,? WHERE NOT EXISTS (
          SELECT 1 FROM shop_orders WHERE actor_hash=? AND sku=? AND environment=? AND sku!='calendar_gold'
          AND (expired_without_order=0 OR status='review') AND status IN ('creating','checkout','unknown','review')
        )`).bind(id,calendarId,item.id,shopEnvironment(env),item.amountCents,now,actor||null,clientKey,productId,source,noteId,wrapSku,scene,actor||null,item.id,shopEnvironment(env)).run();
      if(!inserted.meta.changes)return failure('A checkout is already being prepared. Check your wallet for its status.',409);
    } catch {return failure('A checkout is already being prepared. Check your purchase status.',409);}
    try {
      const session = await service.create(env,{
        productId,currency:'USD',
        priceSnapshot:{amount:(item.amountCents/100).toFixed(2),taxCategory:TaxCategory.DigitalGoods,taxIncluded:true},
        orderMerchantExternalId:id,metadata:{holidayOrderId:id,sku:item.id,calendarId},
        successUrl:`${url.origin}/${calendarId?'calendar/'+encodeURIComponent(calendarId):source||'wallet'}?purchase=${id}`,
        expiresInSeconds:CHECKOUT_SECONDS,allowPromotionCodes:false
      },id);
      const checkout = new URL(session.checkoutUrl);
      if(checkout.protocol!=='https:' || !(checkout.hostname==='pancake.waffo.ai'||checkout.hostname.endsWith('.waffo.ai')))throw new Error('unexpected_checkout');
      const current=await env.DB.prepare("UPDATE shop_orders SET session_id=?,checkout_url=?,checkout_expires_at=?,status=CASE WHEN status='creating' THEN 'checkout' ELSE status END WHERE id=? RETURNING *").bind(session.sessionId,session.checkoutUrl,session.expiresAt||null,id).first();
      await paymentEvent(env,'checkout_started',item.id,item.amountCents,source,calendarId,id);
      const state=orderState(current);
      if(state.status!=='checkout')return reply({orderId:id,...state,error:'Check the status of this purchase before paying again.'},409);
      return reply({orderId:id,checkoutUrl:session.checkoutUrl,status:'checkout'});
    } catch (error) {
      console.error(JSON.stringify({event:'waffo_checkout_failed',name:error?.name||'Error',status:error?.status}));
      // A lost response can still mean a remote session exists. Do not create another order blindly.
      await env.DB.prepare("UPDATE shop_orders SET status='unknown' WHERE id=? AND status='creating'").bind(id).run();
      return reply({error:'We could not confirm checkout creation. Check your order or contact support before paying again.',orderId:id,status:'unknown',canRetry:false},503);
    }
  }
  if (request.method==='GET' && path[0]==='orders' && path[1]) {
    const order=await env.DB.prepare(`${orderDetails} WHERE id=?`).bind(path[1]).first();
    const actor=await walletHash(request);
    if(!order || order.environment!==shopEnvironment(env) || !(order.actor_hash&&actor===order.actor_hash||order.sku===GOLD.id&&!order.post_note_id&&await owner(env.DB,request,order.calendar_id)))return failure('This order is not available in this browser.',403);
    return reply({id:order.id,calendarId:order.calendar_id,sku:order.sku,...orderState(order),amountCents:order.amount_cents,currency:'USD',environment:order.environment});
  }
  return failure('Shop endpoint not found.',404);
}

async function receiveEvent(request,env,service) {
  if(!['test','prod','live'].includes(env.WAFFO_ENVIRONMENT)||!env.WAFFO_STORE_ID)return failure('Webhook is not configured.',503);
  let event;
  try {event=service.verify(env,await readBody(request,65536),request.headers.get('x-waffo-signature'));}
  catch {return failure('Invalid payment notification.',401);}
  if(event.storeId!==env.WAFFO_STORE_ID || !['test','prod','live'].includes(event.mode) || storageName(event.mode)!==shopEnvironment(env))return failure('Payment environment or store does not match.',403);
  if(!['order.completed','refund.succeeded','checkout.expired'].includes(event.eventType))return reply({received:true,ignored:true});
  const data=event.data;
  const expiry=event.eventType==='checkout.expired';
  const reference=expiry?data?.sessionId:data?.orderMerchantExternalId;
  if(typeof reference!=='string'||!reference||!event.eventId)return failure('Payment order reference is missing.');
  const hasProviderOrder=typeof data.orderId==='string'&&data.orderId.trim().length>0;
  if(expiry&&(event.eventId!==reference||data.status!=='expired'||(data.orderId!==null&&!hasProviderOrder)))return failure('Checkout expiry details are missing.');
  const order=await env.DB.prepare(expiry?'SELECT * FROM shop_orders WHERE session_id=? AND environment=?':'SELECT * FROM shop_orders WHERE id=? AND environment=?').bind(reference,shopEnvironment(env)).first();
  const item=order&&items.find(item=>item.id===order.sku);
  if(!item)return failure('Payment order was not found.',404);
  const duplicate=await env.DB.prepare('SELECT 1 FROM shop_events WHERE store_id=? AND environment=? AND event_type=? AND event_id=?').bind(event.storeId,shopEnvironment(env),event.eventType,event.eventId).first();
  if(duplicate)return reply({received:true,duplicate:true});
  const now=new Date().toISOString();
  const record=env.DB.prepare('INSERT OR IGNORE INTO shop_events(store_id,environment,event_type,event_id,order_id,created_at) VALUES(?,?,?,?,?,?)').bind(event.storeId,shopEnvironment(env),event.eventType,event.eventId,order.id,now);
  if(expiry) {
    // A session may expire with a payment still in flight. Only an explicit null
    // orderId releases the unique indexes. Preserve the original order and URL.
    await env.DB.batch([
      record,
      env.DB.prepare("UPDATE shop_orders SET checkout_expires_at=?,expired_without_order=?,provider_order_id=? WHERE id=? AND changes()=1 AND status='checkout' AND provider_order_id IS NULL").bind(now,data.orderId===null?1:0,data.orderId,order.id)
    ]);
  } else if(event.eventType==='order.completed') {
    const paid=cents(data.chargedAmount);
    const expected=cents(data.listPrice?.total);
    if(data.currency!=='USD'||paid!==order.amount_cents||expected!==order.amount_cents||data.orderStatus!=='completed'||data.paymentStatus!=='succeeded'||data.orderMetadata?.sku!==order.sku||data.orderMetadata?.calendarId!==order.calendar_id||!hasProviderOrder)return failure('Payment details do not match this purchase.',409);
    if(order.provider_order_id && order.provider_order_id!==data.orderId)return failure('Payment order does not match.',409);
    if(order.status==='refunded'||order.refunded_cents>0)return reply({received:true,ignored:true});
    if(order.status==='paid'||order.status==='review')return reply({received:true,duplicate:true});
    const [,payment,decoration,credit]=await env.DB.batch([
      record,
      env.DB.prepare("UPDATE shop_orders SET status=CASE WHEN expired_without_order=1 THEN 'review' ELSE 'paid' END,provider_order_id=? WHERE id=? AND changes()=1 AND status IN ('creating','checkout','unknown') AND refunded_cents=0 AND (provider_order_id IS NULL OR provider_order_id=?)").bind(data.orderId,order.id,data.orderId),
      env.DB.prepare("INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id,active) SELECT calendar_id,sku,environment,id,1 FROM shop_orders WHERE id=? AND sku IN ('calendar_gold','calendar_book') AND status='paid' AND EXISTS(SELECT 1 FROM calendars WHERE calendars.id=shop_orders.calendar_id AND calendars.deleting=0) ON CONFLICT(calendar_id,sku,environment) DO UPDATE SET active=1,order_id=excluded.order_id").bind(order.id),
      env.DB.prepare("INSERT OR IGNORE INTO shop_grants(order_id,actor_hash,environment,sku,units) SELECT id,actor_hash,environment,sku,? FROM shop_orders WHERE id=? AND status='paid' AND actor_hash IS NOT NULL AND sku NOT IN ('calendar_gold','calendar_book')").bind(item.quantity||1,order.id)
    ]);
    if(payment.meta.changes) {
      await paymentEvent(env,'checkout_completed',order.sku,paid,order.checkout_source,order.calendar_id,order.id);
      if(decoration.meta.changes||credit.meta.changes)await paymentEvent(env,'purchase',order.sku,paid,order.checkout_source,order.calendar_id,order.id);
    }
  } else {
    const refund=cents(data.refundedAmount);
    const original=cents(data.originalPayment?.total);
    if(!hasProviderOrder||!['paid','review','refunded'].includes(order.status)||data.currency!=='USD'||data.orderId!==order.provider_order_id||data.refundStatus!=='succeeded'||original!==order.amount_cents||(data.originalChargedAmount!==undefined&&cents(data.originalChargedAmount)!==order.amount_cents)||!refund||refund>original)return failure('Refund does not match the recorded payment.',409);
    if(order.status==='refunded')return reply({received:true,duplicate:true});
    if(order.refunded_cents+refund>original)return failure('Refund exceeds the remaining payment.',409);
    // An event-ledger aggregate makes replayed/parallel deliveries count each refund only once.
    const [,applied]=await env.DB.batch([
      record,
      env.DB.prepare("UPDATE shop_orders SET refunded_cents=refunded_cents+? WHERE id=? AND changes()=1 AND refunded_cents+?<=amount_cents").bind(refund,order.id,refund),
      env.DB.prepare("UPDATE shop_orders SET status=CASE WHEN refunded_cents>=amount_cents THEN 'refunded' ELSE 'review' END WHERE id=?").bind(order.id),
      env.DB.prepare("UPDATE calendar_entitlements SET active=0 WHERE order_id=?").bind(order.id),
      env.DB.prepare('UPDATE shop_grants SET active=0 WHERE order_id=?').bind(order.id)
    ]);
    if(applied.meta.changes)await paymentEvent(env,'refund',order.sku,refund,order.checkout_source,order.calendar_id,order.id);
  }
  return reply({received:true});
}
