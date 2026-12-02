export async function onRequest(context) {
  const response = await context.next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const url = new URL(context.request.url);
  const pricing = /^\/pricing\/?$/.test(url.pathname);
  if (url.pathname !== '/' && !url.pathname.startsWith('/calendar/') && !pricing) return response;
  let title = pricing ? 'Pricing — Advent Friends' : 'Free Advent Calendar With Friends | Advent Friends';
  const match = url.pathname.match(/^\/calendar\/([a-zA-Z0-9-]+)\/?$/);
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
  const html = new Response(response.body, {status: response.status, headers});
  return new HTMLRewriter()
    .on('title', {element(el) {el.setInnerContent(title);}})
    .on('meta[property="og:title"]', {element(el) {el.setAttribute('content', title);}})
    .on('meta[name="description"], meta[property="og:description"]', {element(el) { if (pricing) el.setAttribute('content', 'A free 24-gift Christmas calendar with private notes, shared adventures and keepsakes. Explore what is included and preview optional Velvet & Gold styling.'); }})
    .on('meta[property="og:image"]', {element(el) {el.setAttribute('content', `${url.origin}/share-card.png?v=20261203-brand2`);}})
    .on('head', {element(el) {el.append(`<meta property="og:url" content="${url.origin}${match ? '/calendar/' + match[1] : pricing ? '/pricing' : '/'}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`, {html: true});}})
    .on('head', {element(el) { if (url.pathname === '/') el.append(`<script type="application/ld+json">${identity}</script>`, {html: true}); }})
    .transform(html);
}
