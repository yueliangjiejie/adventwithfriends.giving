import {existsSync, readFileSync} from 'node:fs';
import {unstable_readConfig} from 'wrangler';
if (existsSync('public/_seed.html')) {
 console.error('Refusing to deploy public/_seed.html: owner bootstrap pages must never be published.');
 process.exit(1);
}
const config=readFileSync('wrangler.toml','utf8');
if(config.includes('00000000-0000-0000-0000-000000000000')) {
 console.error('Production D1 is not configured. Create the isolated database, update wrangler.toml, and apply remote migrations before deploying.');
 process.exit(1);
}
const read = env => unstable_readConfig({config:'wrangler.toml', env});
const live = read('production');
const preview = read('preview');
const db = c => c.d1_databases.find(b => b.binding === 'DB')?.database_id;
const voice = c => c.r2_buckets.find(b => b.binding === 'VOICE')?.bucket_name;
if (!db(live) || !db(preview) || db(live) === db(preview) ||
    !voice(live) || !voice(preview) || voice(live) === voice(preview) ||
    preview.vars.WAFFO_SALES_ENABLED !== 'false' || preview.vars.WAFFO_ENVIRONMENT !== 'test') {
 console.error('Preview must have its own DB and VOICE bindings, with sales disabled in test mode.');
 process.exit(1);
}
