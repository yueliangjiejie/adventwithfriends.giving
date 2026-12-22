// QA guard for the shared production analytics loader (change: 统计装到正式站 — gtm).
// Asserts, per the analytics-gtm change:
//   1. public pages load analytics once, while gift recipients stay private;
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

// 1. Public pages use the shared loader. Private links never load vendor tags.
const htmlFiles = listHtmlFiles(publicDir);
assert.ok(htmlFiles.length > 0, 'expected HTML pages under public/');
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const label = path.relative(publicDir, file);
  const offlineLetter = label === 'christmas-tree/index.html';
  const privateLink = offlineLetter || ['gift.html', 'countdown.html'].includes(label);
  const scripts = [...html.matchAll(/<script[^>]*\ssrc=["']([^"'?]+)/g)].map(m => m[1]);
  for (const src of ['/analytics-config.js', '/analytics.js']) {
    assert.equal(scripts.filter(s => s === src).length, privateLink ? 0 : 1, label + ' ' + src);
  }
  assert(!scripts.some(s => /^https?:|^\/\/|^\/(clarity|analytics-boot)\.js/.test(s)), label+' must not bootstrap vendors separately');
  if (offlineLetter) assert(!scripts.includes('/site-events.js'), label+' keeps private letters offline');
  else if (privateLink) assert(scripts.includes('/site-events.js'),label+' needs the sender-only event helper');
  else assert(scripts.indexOf('/analytics-config.js') < scripts.indexOf('/analytics.js'),label+' must load settings first');
}

// 2. The loader reads analyticsTags and hardcodes no id anywhere else.
assert.match(loader, /analyticsTags/, 'loader must read analyticsTags');
assert.doesNotMatch(loader, /process\.env/, 'analytics ids must never be read from environment variables');
assert.match(loader, /location\.hostname\s*!==\s*PRODUCTION_HOSTNAME/, 'loader must stay idle off the production hostname, so previews never fire tags');

const mirror = read('public/analytics-config.js');
assert.deepEqual(JSON.parse(mirror.match(/window\.analyticsTags\s*=\s*({[\s\S]*?});/)[1]),tags);
assert.match(loader, /window\.analyticsTags/);
for (const value of [tags.ga4, tags.clarity, tags.gtm, tags.cloudflare, tags.plausible?.src].filter(Boolean)) {
  assert.equal(count(loader,value),0,'No vendor ID or script URL literal in the loader');
}
if (tags.ga4) {
  assert.doesNotMatch(loader, /gtag\/js\?id=G-/, 'ga4 id must not be hardcoded into a script URL');
  assert.match(loader, /gtag\('config',\s*analyticsTags\.ga4\)/, 'GA4 config must use the analyticsTags value');
}
if (tags.clarity) {
  assert.doesNotMatch(loader, /clarity\.ms\/tag\/[A-Za-z0-9]/, 'clarity id must not be hardcoded into a script URL');
}
if (tags.gtm) {
  assert.doesNotMatch(loader, /gtm\.js\?id=GTM-/, 'gtm id must not be hardcoded into a script URL');
  assert.match(loader, /'gtm\.start':\s*Date\.now\(\),\s*event:\s*'gtm\.js'/, 'GTM bootstrap must push gtm.start before the script');
}
if (tags.cloudflare) {
  assert.doesNotMatch(loader, /\{"token":/, 'cloudflare token must not be hardcoded into a beacon attribute');
  assert.match(loader, /JSON\.stringify\(\{\s*token:\s*analyticsTags\.cloudflare\s*\}\)/, 'cloudflare token must be built from analyticsTags');
}
if (tags.plausible && tags.plausible.src) {
  assert.match(loader, /plausibleScript\.src\s*=\s*analyticsTags\.plausible\.src/, 'plausible src must come from analyticsTags');
  if (tags.plausible.domain) {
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

console.log(`PASS: analytics QA - ${htmlFiles.length} HTML files checked for single loading and private-link exclusions; tag ids mirror lib/site-config.json analyticsTags; ${urls.length} loader URL(s) vendor-allowlisted; CSP script-src/connect-src allow the vendor hosts.`);
