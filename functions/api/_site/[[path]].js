// Dedicated ingestion route for the site's own measurement (Shipsite).
// POST /api/_site/events stores one row in the shipsite_events D1 table (binding DB).
// It sits beside — never inside — the catch-all functions/api/[[path]].js, so Pages
// routes /api/_site/* here first and measurement cannot disturb the calendar API.

const EVENT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const MAX_BODY_BYTES = 4096;
const MAX_PROPS_CHARS = 2048;
const RATE_LIMIT_PER_MINUTE = 120;

const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const fail = (message, status = 400) => reply({ error: message }, status);

// Server-generated: 'evt_' + 16 hex characters. The client never supplies an id.
function eventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'evt_' + [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hash(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/_site\/?/, '').split('/').filter(Boolean);
  if (path.length !== 1 || path[0] !== 'events') return fail('Not found.', 404);
  if (request.method !== 'POST') return fail('Use POST to report a site event.', 405);
  if (!env.DB) return fail('The site event database is not configured.', 503);
  if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return fail('Please report events from this website.', 403);
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return fail('This event payload is too large.', 413);

  try {
    // Same first abuse-control layer as the calendar API: per IP, per minute.
    const window = Math.floor(Date.now() / 60000);
    const key = await hash(`${request.headers.get('cf-connecting-ip') || 'local'}:site-event`);
    const usage = await env.DB.prepare('INSERT INTO request_limits (key, window, count) VALUES (?, ?, 1) ON CONFLICT(key, window) DO UPDATE SET count = count + 1 RETURNING count').bind(key, window).first();
    if (usage.count > RATE_LIMIT_PER_MINUTE) return fail('A few too many events from this browser. Please wait a minute and try again.', 429);
    await env.DB.prepare('DELETE FROM request_limits WHERE window < ?').bind(window - 2).run();

    const data = await request.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Please send a JSON object.');
    if (typeof data.name !== 'string' || !EVENT_NAME.test(data.name)) return fail('Please send a valid event name.');
    let pagePath = null;
    if (data.path != null) {
      if (typeof data.path !== 'string' || data.path.length > 512) return fail('Please send a valid page path.');
      pagePath = data.path;
    }
    let props = null;
    if (data.props != null) {
      if (typeof data.props !== 'object' || Array.isArray(data.props)) return fail('Event properties must be a JSON object.');
      props = JSON.stringify(data.props);
      if (props.length > MAX_PROPS_CHARS) return fail('Event properties are too large.', 413);
    }

    const id = eventId();
    await env.DB.prepare('INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, data.name, pagePath, props, new Date().toISOString())
      .run();
    return reply({ ok: true, id });
  } catch (error) {
    console.error('Site event could not be recorded', error);
    return fail('The event could not be recorded right now. Please try again later.', 500);
  }
}
