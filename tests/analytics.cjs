// QA guard for the shared production analytics loader (change: 统计装到正式站 — gtm).
// Asserts, per the analytics-gtm change:
//   1. every served HTML page includes the shared /analytics.js loader (route check);
//   2. the loader reads analyticsTags, mirrors lib/site-config.json exactly and
//      hardcodes no vendor id anywhere else (and reads none from the environment);
//   3. every URL named in the loader belongs to the five analytics vendors;
//   4. the production CSP in public/_headers allows the vendor hosts.
// Run: node tests/analytics.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const publicDir = path.join(repoRoot, 'public');

const read = (file) => fs.readFileSync(path.join(repoRoot, file), 'utf8');
const count = (haystack, needle) => haystack.split(needle).length - 1;

function listHtmlFiles(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...listHtmlFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.html') && !entry.name.startsWith('_')) {
      // Underscore files are owner bootstrap fixtures blocked from deploy (tests/release-guard.mjs).
      found.push(full);
    }
  }
  return found;
}

// lib/site-config.json is the single source of truth for every tag value.
const config = JSON.parse(read('lib/site-config.json'));
const tags = config.analyticsTags;
assert.ok(tags, 'lib/site-config.json must define analyticsTags');

const loader = read('public/analytics.js');

// 1. Route check: every HTML page under public/ loads the shared loader.
const htmlFiles = listHtmlFiles(publicDir);
assert.ok(htmlFiles.length > 0, 'expected HTML pages under public/');
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const label = path.relative(publicDir, file);
  assert.match(
    html,
    /<script[^>]*\ssrc=["']\/analytics\.js/,
    `${label} must load the shared /analytics.js loader`
  );
}
const home = read('public/index.html');
assert.equal(count(home, 'src="/analytics.js"'), 1, 'the home route must load /analytics.js exactly once');

// 2. The loader reads analyticsTags and hardcodes no id anywhere else.
assert.match(loader, /analyticsTags/, 'loader must read analyticsTags');
assert.doesNotMatch(loader, /process\.env/, 'analytics ids must never be read from environment variables');
assert.match(loader, /location\.hostname\s*!==\s*PRODUCTION_HOSTNAME/, 'loader must stay idle off the production hostname, so previews never fire tags');

const mirrorValue = (field) => {
  const hit = loader.match(new RegExp(`${field}:\\s*'([^']+)'`));
  assert.ok(hit, `loader analyticsTags mirror must define ${field}`);
  return hit[1];
};

if (tags.ga4) {
  assert.equal(mirrorValue('ga4'), tags.ga4, 'ga4 must mirror lib/site-config.json');
  assert.equal(count(loader, tags.ga4), 1, 'ga4 id must appear only inside the analyticsTags mirror');
  assert.doesNotMatch(loader, /gtag\/js\?id=G-/, 'ga4 id must not be hardcoded into a script URL');
  assert.match(loader, /gtag\('config',\s*analyticsTags\.ga4\)/, 'GA4 config must use the analyticsTags value');
}
if (tags.clarity) {
  assert.equal(mirrorValue('clarity'), tags.clarity, 'clarity must mirror lib/site-config.json');
  assert.equal(count(loader, tags.clarity), 1, 'clarity id must appear only inside the analyticsTags mirror');
  assert.doesNotMatch(loader, /clarity\.ms\/tag\/[A-Za-z0-9]/, 'clarity id must not be hardcoded into a script URL');
}
if (tags.gtm) {
  assert.equal(mirrorValue('gtm'), tags.gtm, 'gtm must mirror lib/site-config.json');
  assert.equal(count(loader, tags.gtm), 1, 'gtm id must appear only inside the analyticsTags mirror');
  assert.doesNotMatch(loader, /gtm\.js\?id=GTM-/, 'gtm id must not be hardcoded into a script URL');
  assert.match(loader, /'gtm\.start':\s*Date\.now\(\),\s*event:\s*'gtm\.js'/, 'GTM bootstrap must push gtm.start before the script');
}
if (tags.cloudflare) {
  assert.equal(mirrorValue('cloudflare'), tags.cloudflare, 'cloudflare must mirror lib/site-config.json');
  assert.equal(count(loader, tags.cloudflare), 1, 'cloudflare token must appear only inside the analyticsTags mirror');
  assert.doesNotMatch(loader, /\{"token":/, 'cloudflare token must not be hardcoded into a beacon attribute');
  assert.match(loader, /JSON\.stringify\(\{\s*token:\s*analyticsTags\.cloudflare\s*\}\)/, 'cloudflare token must be built from analyticsTags');
}
if (tags.plausible && tags.plausible.src) {
  assert.equal(mirrorValue('src'), tags.plausible.src, 'plausible.src must mirror lib/site-config.json');
  assert.equal(count(loader, tags.plausible.src), 1, 'plausible src must appear only inside the analyticsTags mirror');
  assert.match(loader, /plausibleScript\.src\s*=\s*analyticsTags\.plausible\.src/, 'plausible src must come from analyticsTags');
  if (tags.plausible.domain) {
    assert.equal(mirrorValue('domain'), tags.plausible.domain, 'plausible.domain must mirror lib/site-config.json');
    assert.match(loader, /setAttribute\('data-domain',\s*analyticsTags\.plausible\.domain\)/, 'plausible domain must come from analyticsTags');
  }
}

// 3. Every URL named in the loader belongs to the five analytics vendors.
const plausibleHost = tags.plausible && tags.plausible.src ? new URL(tags.plausible.src).host : null;
const vendorHosts = ['googletagmanager.com', 'google-analytics.com', 'clarity.ms', 'cloudflareinsights.com'];
if (plausibleHost) vendorHosts.push(plausibleHost);
const urls = loader.match(/https?:\/\/[^\s'"`<>)]+/g) || [];
assert.ok(urls.length >= 4, 'expected the vendor scripts to be named in the loader');
for (const raw of urls) {
  const host = new URL(raw).host;
  assert.ok(
    vendorHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`)),
    `loader URL must belong to the analytics vendors: ${raw}`
  );
}

// 4. Production CSP allows the vendor hosts.
const headers = read('public/_headers');
const cspMatch = headers.match(/^  Content-Security-Policy: (.+)$/m);
assert.ok(cspMatch, 'public/_headers must set Content-Security-Policy');
const scriptSrc = cspMatch[1].match(/script-src ([^;]+);/);
const connectSrc = cspMatch[1].match(/connect-src ([^;]+);/);
assert.ok(scriptSrc, 'CSP must define script-src');
assert.ok(connectSrc, 'CSP must define connect-src');
const scriptTokens = scriptSrc[1].trim().split(/\s+/);
const connectTokens = connectSrc[1].trim().split(/\s+/);
for (const token of ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.clarity.ms', 'https://static.cloudflareinsights.com']) {
  assert.ok(scriptTokens.includes(token), `CSP script-src must allow ${token}`);
}
if (plausibleHost) {
  assert.ok(scriptTokens.includes(`https://${plausibleHost}`), `CSP script-src must allow ${plausibleHost}`);
  assert.ok(connectTokens.includes(`https://${plausibleHost}`), `CSP connect-src must allow ${plausibleHost}`);
}
for (const token of ['https://cloudflareinsights.com', 'https://www.googletagmanager.com', 'https://*.clarity.ms', 'https://*.google-analytics.com']) {
  assert.ok(connectTokens.includes(token), `CSP connect-src must allow ${token}`);
}

console.log(`PASS: analytics QA - ${htmlFiles.length} HTML page(s) load /analytics.js; tag ids mirror lib/site-config.json analyticsTags; ${urls.length} loader URL(s) vendor-allowlisted; CSP script-src/connect-src allow the vendor hosts.`);
