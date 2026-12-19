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
  if (/^\/advent-calendar-for-group-chat\/?$/.test(url.pathname)) {
    url.pathname = '/group-advent-calendar';
    return Response.redirect(url.href, 301);
  }
  // Gift links hold a private fragment. Keep third-party analytics off this page.
  if (/^\/(?:gift|countdown)(?:\.html|\/)?$/.test(url.pathname)) return context.next();
  const shell = APP_ROUTE.test(url.pathname) ? await appShell(context, url) : null;
  const response = shell || (await context.next());
  if (/^\/christmas-tree(?:\/index\.html|\/)?$/.test(url.pathname)) {
    // A 304 has no content type but still updates the cached page's camera and WASM policies.
    const headers = new Headers(response.headers);
    headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    return new Response(response.body, {status: response.status, headers});
  }
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const match = url.pathname.match(/^\/(?:calendar|c)\/([a-zA-Z0-9-]+)\/?$/);
  const playground = /^\/(play|wallet)\/?$/.test(url.pathname);
  // Public HTML loads analytics-config.js and analytics.js once in the page.
  // Injecting vendor scripts here as well would double-count editorial visits.
  if (!match && !playground) return response;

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
