// Pages serves public/404.html for any path with no file behind it. That is correct for broken
// links, but the calendar page, the /c/ invite short links and pricing are rendered client-side
// out of index.html — they have no file of their own. A _redirects rewrite does not survive the
// 404 asset resolution reliably, so the app routes are resolved here instead: fetch index.html
// and hand it back with a 200. Everything else keeps falling through to the static 404 page.
const APP_ROUTE = /^\/(calendar\/[A-Za-z0-9-]+\/?|c\/[A-Za-z0-9-]+\/?|pricing\/?)$/;

async function appShell(context, url) {
  if (!context.env.ASSETS) return null;
  const asset = await context.env.ASSETS.fetch(new URL('/index.html', url));
  if (!asset.ok) return null;
  return new Response(asset.body, {
    status: 200,
    headers: new Headers(asset.headers)
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const shell = APP_ROUTE.test(url.pathname) ? await appShell(context, url) : null;
  const response = shell || (await context.next());
  if (!response.headers.get('content-type')?.includes('text/html')) return response;

  const pricing = /^\/pricing\/?$/.test(url.pathname);
  if (url.pathname !== '/' && !url.pathname.startsWith('/calendar/') && !url.pathname.startsWith('/c/') && !pricing) return response;

  let title = pricing ? 'Pricing — Advent Friends' : 'Free Advent Calendar With Friends | Advent Friends';
  const match = url.pathname.match(/^\/(?:calendar|c)\/([a-zA-Z0-9-]+)\/?$/);
  if (match && context.env.DB) {
    const calendar = await context.env.DB.prepare('SELECT owner_name FROM calendars WHERE id = ?').bind(match[1]).first();
    if (calendar) title = `${calendar.owner_name}’s Advent Calendar — Advent Friends`;
  }
  const identity = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'WebSite', name: 'Advent Friends', alternateName: 'Friends Advent Calendar', url: `${url.origin}/`,
    publisher: { '@type': 'Organization', name: 'Advent Friends', logo: { '@type': 'ImageObject', url: `${url.origin}/favicon-512.png?v=20261203-gift1`, width: 512, height: 512 } }
  }).replace(/</g, '\\u003c');
  const headers = new Headers(response.headers);
  if (match) headers.set('cache-control', 'no-store');
  // A calendar page is private by nature: notes stay sealed until their day, and the owner's
  // name in the title is personal. Crawlers only ever see an empty shell, and an indexed
  // calendar would also surface that name in search results, so keep every one of them out.
  if (match) headers.set('x-robots-tag', 'noindex, nofollow');
  const html = new Response(response.body, {status: response.status, headers});
  return new HTMLRewriter()
    .on('title', {element(el) {el.setInnerContent(title);}})
    .on('meta[property="og:title"]', {element(el) {el.setAttribute('content', title);}})
    .on('meta[name="description"], meta[property="og:description"]', {element(el) { if (pricing) el.setAttribute('content', 'A free 24-gift Christmas calendar with private notes, shared adventures and keepsakes. Explore what is included and preview optional Velvet & Gold styling.'); }})
    .on('meta[property="og:image"]', {element(el) {el.setAttribute('content', `${url.origin}/share-card.jpg?v=20261203-brand3`);}})
    .on('head', {element(el) {el.append(`<meta property="og:url" content="${url.origin}${match ? '/calendar/' + match[1] : pricing ? '/pricing' : '/'}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`, {html: true});}})
    // One canonical per public page, derived from the path rather than hard-coded, so the value
    // follows the hostname: the pages.dev preview and adventwithfriends.giving each self-canonicalise
    // instead of the preview pointing search engines at production. Calendar pages are noindex, so
    // they get no canonical at all — a canonical on a private page only invites a crawl.
    .on('head', {element(el) { if (!match) el.append(`<link rel="canonical" href="${url.origin}${pricing ? '/pricing' : '/'}">`, {html: true}); }})
    .on('head', {element(el) { if (url.pathname === '/') el.append(`<script type="application/ld+json">${identity}</script>`, {html: true}); }})
    .transform(html);
}
