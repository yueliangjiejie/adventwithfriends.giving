import { demoRoute } from '../../_lib/demo-data.js';

// /api/demo — same read-only contract as /api/demo/calendar; the fixture and
// its isolation guarantees live in _lib/demo-data.js (memory only, never D1).
export async function onRequest({ request }) {
  return demoRoute(request);
}
