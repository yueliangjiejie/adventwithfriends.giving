import {readFileSync} from 'node:fs';
const config=readFileSync('wrangler.toml','utf8');
if(config.includes('00000000-0000-0000-0000-000000000000')) {
 console.error('Production D1 is not configured. Create the isolated database, update wrangler.toml, and apply remote migrations before deploying.');
 process.exit(1);
}
