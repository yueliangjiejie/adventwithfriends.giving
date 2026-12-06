import { getPlatformProxy } from 'wrangler';
import { WaffoPancake } from '@waffo/pancake-ts';
import { createPublicKey } from 'node:crypto';
const proxy=await getPlatformProxy({configPath:'wrangler.toml',persist:true,remoteBindings:false});
try {
  const env=proxy.env;
  const client=new WaffoPancake({merchantId:env.WAFFO_MERCHANT_ID,privateKey:env.WAFFO_PRIVATE_KEY.replace(/\\n/g,'\n')});
  const schema=await client.graphql.query({query:'{__type(name:"ApiKey"){fields{name}}}'});
  const fields=schema.data?.__type.fields.map(field=>field.name)||[];
  console.log(JSON.stringify({credentialFields:fields.filter(name=>/public|environment|mode|id|name/i.test(name))}));
  const keyField=fields.find(name=>/public.*key/i.test(name)),environment=fields.find(name=>/^(environment|mode)$/.test(name));
  if(keyField&&environment){
    const records=await client.graphql.query({query:`{apiKeys{${keyField} ${environment}}}`});
    const canonical=key=>createPublicKey(key).export({format:'der',type:'spki'}).toString('base64');
    const local=canonical(env.WAFFO_PRIVATE_KEY.replace(/\\n/g,'\n'));
    const found=records.data?.apiKeys.find(record=>{try{return canonical(record[keyField])===local;}catch{return false;}});
    console.log(JSON.stringify({matchedConfiguredKey:Boolean(found),credentialEnvironment:found?.[environment]||null,errors:records.errors?.map(error=>error.message)}));
  }else if(environment&&fields.includes('merchantId')){
    const records=await client.graphql.query({query:'{apiKeys{id merchantId environment}}'});
    const scoped=records.data?.apiKeys.filter(record=>record.merchantId===env.WAFFO_MERCHANT_ID||record.id===env.WAFFO_MERCHANT_ID)||[];
    console.log(JSON.stringify({scopedKeyCount:scoped.length,environments:[...new Set(scoped.map(record=>record.environment))],errors:records.errors?.map(error=>error.message)}));
  }
}catch(error){console.log(JSON.stringify({name:error.name,message:error.message,status:error.status}));process.exitCode=1;}
finally{await proxy.dispose();}
