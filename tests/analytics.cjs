// Deterministic QA check for the analytics / GTM change.
//
// Asserts, from repository text only (no network, no browser):
//   1. public/analytics.js reads analyticsTags (all five keys) and never
//      reads tag ids from env or build-time values.
//   2. public/analytics.js contains only the five allowed vendor URL patterns.
//   2b. Every vendor URL interpolates its id from analyticsTags and no tag id
//       literal exists outside the single inline analyticsTags snapshot.
//   3. Every public/*.html page references /analytics.js (the loader route).
//   4. public/_headers CSP allows the required vendor hosts.
//   5. The loader only loads tags on the production origin, and the GTM
//      gtm.start event is pushed before the gtm.js script.
//
// Run with: npm run test:analytics
'use strict';

const fs = require('fs');
const path = require('path');

const repoRoot = path.join(__dirname, '..');
const readText = relativePath => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const ANALYTICS_TAG_KEYS = ['ga4', 'clarity', 'gtm', 'cloudflare', 'plausible'];
const ALLOWED_VENDOR_URLS = [
  'https://www.googletagmanager.com/gtag/js?id=', // GA4 gtag.js
  'https://www.clarity.ms/tag/', // Microsoft Clarity
  'https://www.googletagmanager.com/gtm.js?id=', // Google Tag Manager
  'https://static.cloudflareinsights.com/beacon.min.js', // Cloudflare Web Analytics
  'https://plausible.shipsolo.io/js/script.js' // Plausible (config snapshot only)
];
const REQUIRED_CSP_HOSTS = [
  'https://www.googletagmanager.com',
  'https://*.google-analytics.com',
  'https://*.clarity.ms',
  'https://static.cloudflareinsights.com',
  'https://cloudflareinsights.com',
  'https://plausible.shipsolo.io'
];

let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok' : 'not ok'} - ${name}${detail ? ` :: ${detail}` : ''}`);
};

const analyticsSource = readText('public/analytics.js');

// 1. The loader reads analyticsTags; tag ids never come from env or build values.
let tagsOk = analyticsSource.includes('analyticsTags');
check('loader references analyticsTags', tagsOk);
for (const key of ANALYTICS_TAG_KEYS) {
  const readsKey = analyticsSource.includes(`analyticsTags.${key}`);
  tagsOk = tagsOk && readsKey;
  check(`loader reads analyticsTags.${key}`, readsKey);
}
const envReadsOk =
  !analyticsSource.includes('process.env') &&
  !analyticsSource.includes('import.meta.env') &&
  !analyticsSource.includes('NEXT_PUBLIC_');
check('loader keeps tag ids out of env and build-time reads', envReadsOk);

// The inline fallback snapshot must mirror lib/site-config.json whenever that
// file exists, so tag ids stay config-driven.
const siteConfigPath = path.join(repoRoot, 'lib', 'site-config.json');
if (fs.existsSync(siteConfigPath)) {
  let configTags = null;
  try {
    const siteConfig = JSON.parse(fs.readFileSync(siteConfigPath, 'utf8'));
    configTags = siteConfig && siteConfig.analyticsTags ? siteConfig.analyticsTags : null;
  } catch (parseError) {
    configTags = null;
  }
  check('lib/site-config.json exposes analyticsTags', Boolean(configTags));
  if (configTags) {
    const fallbackValue = key => {
      const marker = `${key}: '`.split('');
      const markerText = `${key}: '`;
      const start = analyticsSource.indexOf(markerText);
      if (start === -1) return null;
      const valueStart = start + markerText.length;
      const valueEnd = analyticsSource.indexOf("'", valueStart);
      return valueEnd === -1 ? null : analyticsSource.slice(valueStart, valueEnd);
    };
    for (const key of ['ga4', 'clarity', 'gtm', 'cloudflare']) {
      const fallback = fallbackValue(key);
      check(
        `fallback snapshot matches analyticsTags.${key}`,
        Boolean(fallback) && fallback === configTags[key],
        fallback || 'missing'
      );
    }
    const plausibleBlockStart = analyticsSource.indexOf('plausible: {');
    const srcMarker = "src: '";
    const srcStart = plausibleBlockStart === -1 ? -1 : analyticsSource.indexOf(srcMarker, plausibleBlockStart);
    const srcQuoteEnd = srcStart === -1 ? -1 : analyticsSource.indexOf("'", srcStart + srcMarker.length);
    const fallbackPlausibleSrc = srcQuoteEnd === -1 ? null : analyticsSource.slice(srcStart + srcMarker.length, srcQuoteEnd);
    check(
      'fallback snapshot matches analyticsTags.plausible.src',
      Boolean(fallbackPlausibleSrc) && Boolean(configTags.plausible) && fallbackPlausibleSrc === configTags.plausible.src,
      fallbackPlausibleSrc || 'missing'
    );
  }
} else {
  const fallbackOk = ANALYTICS_TAG_KEYS.every(key => analyticsSource.includes(`${key}:`));
  check('inline fallback snapshot carries every analytics tag key', fallbackOk);
}

// 2. Only the five vendor URL patterns may appear in the loader.
const foundUrls = analyticsSource.match(/https?:\/\/[^'"`\s{}$]+/g) || [];
const unknownUrls = foundUrls.filter(url => !ALLOWED_VENDOR_URLS.includes(url));
const vendorUrlsOk = unknownUrls.length === 0;
check(
  'loader contains only the five vendor URL patterns',
  vendorUrlsOk,
  vendorUrlsOk ? `${foundUrls.length} urls, all allowed` : unknownUrls.join(', ')
);
for (const url of ALLOWED_VENDOR_URLS.slice(0, 4)) {
  check(`loader bootstraps ${url}`, foundUrls.includes(url));
}
const plausibleFromConfigOk = analyticsSource.includes('analyticsTags.plausible.src');
check('loader reads the Plausible src from analyticsTags', plausibleFromConfigOk);
const gtmBootstrapOk = analyticsSource.includes("'gtm.start': Date.now(), event: 'gtm.js'");
check('loader pushes the GTM gtm.start event before the gtm.js script', gtmBootstrapOk);

// 2b. No hardcoded ids: every script src interpolates its tag from
// analyticsTags, and the only id-like literals live inside the single inline
// FALLBACK_ANALYTICS_TAGS snapshot, which is compared with
// lib/site-config.json above whenever that file is present.
const templatedIdsOk =
  analyticsSource.includes('googletagmanager.com/gtag/js?id=${analyticsTags.ga4}') &&
  analyticsSource.includes('www.clarity.ms/tag/${analyticsTags.clarity}') &&
  analyticsSource.includes('googletagmanager.com/gtm.js?id=${analyticsTags.gtm}') &&
  analyticsSource.includes('JSON.stringify({ token: analyticsTags.cloudflare })') &&
  analyticsSource.includes("'data-domain': analyticsTags.plausible.domain");
check(
  'loader interpolates every tag id from analyticsTags (no hardcoded ids in script srcs)',
  templatedIdsOk
);
const idLikeLiteral = /'(?:(?:G|GTM)-[A-Za-z0-9]+|[0-9a-f]{32})'/g;
const snapshotStart = analyticsSource.indexOf('const FALLBACK_ANALYTICS_TAGS');
const snapshotEnd = snapshotStart === -1 ? -1 : analyticsSource.indexOf('};', snapshotStart);
const outsideSnapshot =
  snapshotStart === -1 || snapshotEnd === -1
    ? analyticsSource
    : analyticsSource.slice(0, snapshotStart) + analyticsSource.slice(snapshotEnd + 2);
const strayIds = outsideSnapshot.match(idLikeLiteral) || [];
const noStrayIdsOk = strayIds.length === 0;
check('no tag id literals outside the inline analyticsTags snapshot', noStrayIdsOk, strayIds.join(', '));

// 3. Route wiring: every public/*.html page references the loader.
const publicDir = path.join(repoRoot, 'public');
const htmlFiles = fs.readdirSync(publicDir).filter(name => name.endsWith('.html')).sort();
check('public pages found', htmlFiles.length > 0, htmlFiles.join(', '));
let loaderWired = 0;
for (const fileName of htmlFiles) {
  const referenced = readText(path.join('public', fileName)).includes('src="/analytics.js"');
  if (referenced) loaderWired += 1;
  check(`route public/${fileName} references /analytics.js`, referenced);
}
const routeOk = htmlFiles.length > 0 && loaderWired === htmlFiles.length;

// 4. The production CSP allows the required vendor hosts.
const headers = readText('public/_headers');
const cspLine = (headers.match(/^  Content-Security-Policy: (.+)$/m) || [])[1];
check('public/_headers declares a Content-Security-Policy', Boolean(cspLine));
const cspTokens = cspLine ? cspLine.split(/[\s;]+/) : [];
const missingHosts = REQUIRED_CSP_HOSTS.filter(host => !cspTokens.includes(host));
const cspOk = missingHosts.length === 0;
check(
  'CSP allows every required analytics host',
  cspOk,
  cspOk ? 'all 6 hosts present' : `missing ${missingHosts.join(', ')}`
);

// 5. The loader gates on the production origin.
const productionHost = (analyticsSource.match(/PRODUCTION_HOSTNAME = '([^']+)'/) || [])[1];
check('loader defines the production origin', Boolean(productionHost), productionHost || 'missing');
const gateIndex = analyticsSource.indexOf('window.location.hostname === PRODUCTION_HOSTNAME');
check('loader gates on the production origin', gateIndex !== -1);
const invokeIndex = analyticsSource.indexOf('resolveAnalyticsTags().then(loadVendorTags)');
check('tag loading is invoked only inside the production gate', gateIndex !== -1 && invokeIndex > gateIndex);
const canonicalOrigin = (readText('public/index.html').match(/rel="canonical" href="https:\/\/([^/"]+)\//) || [])[1];
const gateOriginOk = Boolean(productionHost) && Boolean(canonicalOrigin) && productionHost === canonicalOrigin;
check(
  'gate origin matches the site canonical origin',
  gateOriginOk,
  `${productionHost || 'missing'} vs ${canonicalOrigin || 'missing'}`
);

// Structured data lines for QA tooling. The first two lines are the
// acceptance-relevant ones: the route check and the analyticsTags read check.
console.log(`data: check=route pagesChecked=${htmlFiles.length} loaderWired=${loaderWired} result=${routeOk ? 'pass' : 'fail'}`);
console.log(`data: check=analyticsTags keysRead=${ANALYTICS_TAG_KEYS.join(',')} result=${tagsOk && envReadsOk ? 'pass' : 'fail'}`);
console.log(`data: vendorUrls found=${foundUrls.length} unknown=${unknownUrls.length} result=${vendorUrlsOk && plausibleFromConfigOk && gtmBootstrapOk ? 'pass' : 'fail'}`);
console.log(`data: csp requiredHosts=${REQUIRED_CSP_HOSTS.length - missingHosts.length}/${REQUIRED_CSP_HOSTS.length} result=${cspOk ? 'pass' : 'fail'}`);
console.log(`data: productionGate origin=${productionHost || 'unknown'} result=${gateOriginOk && gateIndex !== -1 ? 'pass' : 'fail'}`);

if (failures === 0) {
  console.log('analytics qa: pass');
} else {
  console.log(`analytics qa: fail (${failures} failing assertion(s))`);
  process.exitCode = 1;
}
