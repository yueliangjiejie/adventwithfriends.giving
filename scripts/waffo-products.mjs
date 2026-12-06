import { getPlatformProxy } from 'wrangler';
import { WaffoPancake, TaxCategory } from '@waffo/pancake-ts';
import { readFileSync, writeFileSync } from 'node:fs';

const action = process.argv[2] || 'list';
if (!['list', 'create-test'].includes(action)) throw new Error('Use list or create-test. This script does not open live sales.');
const proxy = await getPlatformProxy({ configPath: 'wrangler.toml', persist: true, remoteBindings: false });
try {
  const env = proxy.env;
  if (!env.WAFFO_MERCHANT_ID || !env.WAFFO_PRIVATE_KEY) throw new Error('Waffo credentials are not configured locally.');
  const client = new WaffoPancake({ merchantId: env.WAFFO_MERCHANT_ID, privateKey: env.WAFFO_PRIVATE_KEY.replace(/\\n/g, '\n') });
  const result = await client.graphql.query({ query: 'query($storeId:String!){store(id:$storeId){id name status} onetimeProducts(storeId:$storeId){id name status prices{currency priceInfo{amount taxCategory}} hasProdVersion}}', variables: { storeId: env.WAFFO_STORE_ID } });
  if (result.errors?.length) throw new Error(result.errors.map(error => error.message).join('; '));
  const products = result.data?.onetimeProducts || [];
  console.log(JSON.stringify(result.data));
  if (action === 'create-test') {
    if(env.WAFFO_CREDENTIAL_ENVIRONMENT!=='test')throw new Error('Confirm the API key’s environment before creating test products. The SDK environment option does not select an API key environment.');
    const catalog = JSON.parse(readFileSync('public/shop-catalog.json', 'utf8'));
    const ids=JSON.parse(readFileSync('config/waffo-products.json','utf8'));
    for (const item of [...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts]) {
      const existing=products.find(product=>product.name===item.name);
      if(existing){ids.test[item.id]=existing.id;continue;}
      const { product } = await client.onetimeProducts.create({ storeId: env.WAFFO_STORE_ID, name: item.name, description: item.description || `${item.name}: a one-time digital Christmas decoration for Advent With Friends.`, prices: { USD: { amount: (item.amountCents / 100).toFixed(2), taxCategory: TaxCategory.DigitalGoods } }, metadata: { sku: item.id, website: 'adventwithfriends.giving' } }, { idempotencyKey: `advent-shop-${item.id}-v1` });
      console.log(JSON.stringify({ sku: item.id, id: product.id, name: product.name, status: product.status }));
      ids.test[item.id]=product.id;
      writeFileSync('config/waffo-products.json',JSON.stringify(ids,null,2)+'\n');
    }
    writeFileSync('config/waffo-products.json',JSON.stringify(ids,null,2)+'\n');
  }
} catch (error) {
  console.error(JSON.stringify({ name: error.name, message: error.message, status: error.status }));
  process.exitCode = 1;
} finally { await proxy.dispose(); }
