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
if (!live.d1_databases.some(b => b.binding === 'DB' && b.database_id) ||
    !live.r2_buckets.some(b => b.binding === 'VOICE' && b.bucket_name) ||
    preview.d1_databases.length || preview.r2_buckets.length ||
    preview.vars.WAFFO_SALES_ENABLED !== 'false' || preview.vars.WAFFO_ENVIRONMENT !== 'test') {
 console.error('Bind DB and VOICE only in production. Keep preview sales disabled in test mode.');
 process.exit(1);
}
