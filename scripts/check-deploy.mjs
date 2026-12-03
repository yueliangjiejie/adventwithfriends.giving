import {existsSync, readFileSync} from 'node:fs';
if (existsSync('public/_seed.html')) {
 console.error('Refusing to deploy public/_seed.html: owner bootstrap pages must never be published.');
 process.exit(1);
}
const config=readFileSync('wrangler.toml','utf8');
if(config.includes('00000000-0000-0000-0000-000000000000')) {
 console.error('Production D1 is not configured. Create the isolated database, update wrangler.toml, and apply remote migrations before deploying.');
 process.exit(1);
}
