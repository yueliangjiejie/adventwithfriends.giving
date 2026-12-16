import { getPlatformProxy } from 'wrangler';
import { WaffoPancake, TaxCategory } from '@waffo/pancake-ts';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
const env=proxy.env, ids=JSON.parse(readFileSync('config/waffo-products.json','utf8'));
const catalog=JSON.parse(readFileSync('public/shop-catalog.json','utf8'));
const client=new WaffoPancake({merchantId:env.WAFFO_MERCHANT_ID,privateKey:env.WAFFO_PRIVATE_KEY.replace(/\\n/g,'\n')});
const results=[];
mkdirSync('test-results/waffo-checkout',{recursive:true});
try {
  if(env.WAFFO_CREDENTIAL_ENVIRONMENT!=='test'||!Object.keys(ids.test).length)throw new Error('A verified test API key and test-only product mapping are required. No checkout session was created.');
  for(const item of [...catalog.snowflakePacks,...catalog.noteStyles,...catalog.calendarGifts,...catalog.keepsakes]) {
    let session;
    try {
      session=await client.checkout.createSession({productId:ids.test[item.id],currency:'USD',priceSnapshot:{amount:(item.amountCents/100).toFixed(2),taxCategory:TaxCategory.DigitalGoods,taxIncluded:true},successUrl:'https://adventwithfriends.giving/wallet',expiresInSeconds:600,checkoutVersion:'v2'},{idempotencyKey:`advent-validation-${item.id}-${Date.now()}`});
      const url=new URL(session.checkoutUrl);if(url.protocol!=='https:'||!url.hostname.endsWith('waffo.ai'))throw new Error('Unexpected checkout host');
      const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
      await page.goto(url.href,{waitUntil:'networkidle'});
      const text=await page.locator('body').innerText();
      const nameVisible=text.includes(item.name),amountVisible=text.includes((item.amountCents/100).toFixed(2)),testVisible=/test|测试/i.test(text);
      await page.screenshot({path:`test-results/waffo-checkout/${item.id}.png`,fullPage:true});
      results.push({sku:item.id,nameVisible,amountVisible,testVisible});
      console.log(JSON.stringify(results.at(-1)));
      if(!nameVisible||!amountVisible||!testVisible)throw new Error(`Checkout display mismatch for ${item.id}`);
      await page.close();
    } finally { if(session)try{await client.checkout.expireSession({checkoutSessionId:session.sessionId});}catch(error){console.log(JSON.stringify({sku:item.id,expiry:error.message}));} }
  }
  writeFileSync('test-results/waffo-checkout/results.json',JSON.stringify(results,null,2));
  console.log('PASS: all configured Waffo test checkout sessions display the correct product, amount and test environment. Sessions expired. No card or payment was submitted.');
} finally {await browser.close();await proxy.dispose();}
