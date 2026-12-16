import siteConfig from "../lib/site-config.json";

// Public editorial routes have static HTML files so crawlers can read their content before
// JavaScript runs. Calendar and invite routes still use the app shell and remain noindex.
const PUBLIC_PAGE_ASSETS = new Map([
  ["/pricing", "/pricing.html"],
  ["/how-it-works", "/how-it-works.html"],
  ["/faq", "/faq.html"],
  ["/about", "/about.html"],
  ["/privacy", "/privacy.html"],
]);
const APP_ROUTE = /^\/(calendar\/[A-Za-z0-9-]+\/?|c\/[A-Za-z0-9-]+\/?|code\/?|play\/?|wallet\/?|pricing\/?|how-it-works\/?|faq\/?|about\/?|privacy\/?)$/;

// Shipsite keeps lib/site-config.json current with the owner's measurement settings, so every
// analytics id is read from its analyticsTags; changing an id later needs no code change here.
const ANALYTICS_TAGS = siteConfig?.analyticsTags;

const escapeAttribute = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Builds the production measurement tags — GA4, Clarity, GTM, the Cloudflare Web Analytics
// beacon and Plausible — each only when its key exists in analyticsTags. The vendor hosts
// written below are the only remote addresses in the injected code; Plausible's script URL
// is never hardcoded, it is read from the config.
function analyticsScript(tags) {
  if (!tags || typeof tags !== 'object') return '';
  const scripts = [];
  // GA4, Clarity and GTM bootstrap in the same-origin /analytics-boot.js: the
  // production CSP (public/_headers) sets script-src without 'unsafe-inline',
  // so inline bootstrap would be blocked by the browser. The measurement ids
  // travel as data attributes the boot file reads, so they still come only
  // from the config import, and previews (which inject nothing) are unaffected.
  if (tags.ga4 || tags.clarity || tags.gtm) {
    const bootData = [
      tags.ga4 ? ` data-ga4="${escapeAttribute(tags.ga4)}"` : '',
      tags.clarity ? ` data-clarity="${escapeAttribute(tags.clarity)}"` : '',
      tags.gtm ? ` data-gtm="${escapeAttribute(tags.gtm)}"` : '',
    ].join('');
    scripts.push(`<script src="/analytics-boot.js"${bootData}></script>`);
  }
  if (tags.ga4) {
    scripts.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}"></script>`);
  }
  if (tags.clarity) {
    scripts.push(`<script async src="https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}"></script>`);
  }
  if (tags.gtm) {
    scripts.push(`<script async src="https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}"></script>`);
  }
  if (tags.cloudflare) {
    scripts.push(`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: tags.cloudflare })}'></script>`);
  }
  if (tags.plausible?.src) {
    const domain = tags.plausible.domain ? ` data-domain="${escapeAttribute(tags.plausible.domain)}"` : '';
    scripts.push(`<script defer${domain} src="${escapeAttribute(tags.plausible.src)}"></script>`);
  }
  return scripts.join('');
}

// Measurement runs on the production deployment only: preview deployments (*.pages.dev) and
// local dev serve HTML without any of these tags.
function isProductionDeployment(env, url) {
  if (!env.PUBLIC_ORIGIN) return false;
  try {
    return url.host === new URL(env.PUBLIC_ORIGIN).host;
  } catch {
    return false;
  }
}

async function appShell(context, url) {
  if (!context.env.ASSETS) return null;
  const route = url.pathname.replace(/\/+$/, "") || "/";
  const assetPath = PUBLIC_PAGE_ASSETS.get(route) || "/index.html";
  const asset = await context.env.ASSETS.fetch(new URL(assetPath, url));
  if (!asset.ok) return null;
  return new Response(asset.body, {
    status: 200,
    headers: new Headers(asset.headers)
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  // Gift links hold a private fragment. Keep third-party analytics off this page.
  if (/^\/(?:gift|countdown)(?:\.html|\/)?$/.test(url.pathname)) return context.next();
  const shell = APP_ROUTE.test(url.pathname) ? await appShell(context, url) : null;
  const response = shell || (await context.next());
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const match = url.pathname.match(/^\/(?:calendar|c)\/([a-zA-Z0-9-]+)\/?$/);
  const playground = /^\/(play|wallet)\/?$/.test(url.pathname);
  // The app shell already loads analytics.js asynchronously. Injecting a second
  // set puts external deferred scripts ahead of the calendar's startup code.
  const hasLoader = url.pathname === '/' || APP_ROUTE.test(url.pathname);
  const analytics = !hasLoader && isProductionDeployment(context.env, url) ? analyticsScript(ANALYTICS_TAGS) : '';
  if (!match && !playground) {
    if (!analytics) return response;
    return new HTMLRewriter()
      .on('head', {element(el) {el.append(analytics, {html: true});}})
      .transform(response);
  }

  let title = /^\/wallet\/?$/.test(url.pathname) ? 'Snowflake Wallet | Advent With Friends' : playground ? 'Christmas Playground | Advent With Friends' : 'Advent Calendar — Advent With Friends';
  if (match && context.env.DB) {
    const calendar = await context.env.DB.prepare('SELECT owner_name FROM calendars WHERE id = ?').bind(match[1]).first();
    if (calendar) title = `${calendar.owner_name}’s Advent Calendar — Advent With Friends`;
  }
  const headers = new Headers(response.headers);
  if (match) headers.set('cache-control', 'no-store');
  // A calendar page is private by nature: notes stay sealed until their day, and the owner's
  // name in the title is personal. Crawlers only ever see an empty shell, and an indexed
  // calendar would also surface that name in search results, so keep every one of them out.
  headers.set('x-robots-tag', 'noindex, nofollow');
  const html = new Response(response.body, {status: response.status, headers});
  const rewriter = new HTMLRewriter();
  if (analytics) rewriter.on('head', {element(el) {el.append(analytics, {html: true});}});
  return rewriter
    .on('section.seo-fallback', {element(el) {el.replace(`<section class="loading-state" role="status"><div class="loading-snow">✦</div><p>${playground ? 'Getting the Christmas games ready…' : 'Unwrapping your calendar…'}</p></section>`, {html: true});}})
    .on('title', {element(el) {el.setInnerContent(title);}})
    .on('meta[property="og:title"]', {element(el) {el.setAttribute('content', title);}})
    .on('meta[name="twitter:title"]', {element(el) {el.setAttribute('content', title);}})
    .on('meta[name="description"], meta[property="og:description"]', {element(el) {el.setAttribute('content', 'A private Christmas calendar shared by link. Notes stay hidden until their door opens.');}})
    .on('meta[name="twitter:description"]', {element(el) {el.setAttribute('content', 'A private Christmas calendar shared by link. Notes stay hidden until their door opens.');}})
    .on('meta[property="og:image"]', {element(el) {el.setAttribute('content', `${url.origin}/share-card.jpg?v=20261203-brand3`);}})
    .on('meta[property="og:url"]', {element(el) {el.setAttribute('content', `${url.origin}${url.pathname}`);}})
    .on('meta[name="twitter:url"]', {element(el) {el.setAttribute('content', `${url.origin}${url.pathname}`);}})
    .on('link[rel="canonical"]', {element(el) {el.remove();}})
    .transform(html);
}
