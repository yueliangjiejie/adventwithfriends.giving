// Read-only example calendar API, mounted under the claimed /api/demo namespace.
// Isolation note: `env` is intentionally not destructured — this router has no
// database path at all, so no demo action can ever touch D1. Every response is
// marked with `x-demo-calendar` and `x-robots-tag: noindex` headers.
import { DEMO_OWNER_TOKEN, demoCalendarView, demoOwnerReview, demoSeasonEnded, demoToday, demoWrite } from '../../_lib/demo-data.js';

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-demo-calendar': 'example-fixture',
      'x-robots-tag': 'noindex',
      ...extraHeaders,
    },
  });
}

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const segments = url.pathname.replace(/^\/api\/demo\/?/, '').split('/').filter(Boolean);
  const clockParam = Number(url.searchParams.get('demoClock'));
  const context = {
    owner: (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') === DEMO_OWNER_TOKEN,
    writerToken: request.headers.get('x-writer-token') || '',
    clock: Number.isInteger(clockParam) && clockParam >= 1 && clockParam <= 28 ? clockParam : null,
  };
  // Public example reads may cache briefly; any role-specific view is no-store
  // so a cached maker view can never leak into another visitor's browser.
  const cacheControl = request.method === 'GET' && !context.owner && !context.writerToken ? 'public, max-age=300' : 'no-store';
  const headers = { 'cache-control': cacheControl };

  if (request.method === 'GET') {
    const [first, second] = segments;
    if (!first || (first === 'calendar' && !second)) return json(demoCalendarView(context), 200, headers);
    if (first === 'calendar' && second === 'review' && segments.length === 2) {
      if (!context.owner) return json({ error: 'Only the calendar owner can open the review.', demo: true }, 403, headers);
      if (!demoSeasonEnded(demoToday(context.clock))) return json({ error: 'Full review opens after December 24.', demo: true }, 409, headers);
      return json({ demo: true, ...demoOwnerReview() }, 200, headers);
    }
    return json({ error: 'Not found.', demo: true }, 404, headers);
  }

  if (request.method === 'POST') {
    if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ error: 'Please submit from this calendar website.', demo: true }, 403, headers);
    if (Number(request.headers.get('content-length')) > 8192) return json({ error: 'This request is too large.', demo: true }, 413, headers);
    const data = await request.json().catch(() => ({}));
    const [first, second] = segments;
    const action = first === 'calendar' && second && segments.length === 2 ? second : '';
    const result = demoWrite(action, data, context);
    return json(result.body, result.status, headers);
  }

  return json({ error: 'This example endpoint is read-only.', demo: true }, 405, headers);
}
