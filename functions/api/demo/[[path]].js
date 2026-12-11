import { demoRoute } from '../../_lib/demo-data.js';

// /api/demo and /api/demo/* — the public demo calendar endpoint. The fixture,
// its simulated in-memory writes and the /api/demo-calendar contract alias all
// live in _lib/demo-data.js; this handler never touches env or D1.
export async function onRequest({ request }) {
  return demoRoute(request);
}
