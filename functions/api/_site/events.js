// POST /api/_site/events is the site's own event record. Declaring it as an explicit file
// route takes precedence over the /api catch-all, which stays untouched for every other path.
const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

// shipsite_events id format: "evt_" + 16 hex characters.
function eventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "evt_" + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return reply({ error: "The site event database is not configured yet.", }, 503);
  const url = new URL(request.url);
  if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) {
    return reply({ error: "Please report events from this calendar website." }, 403);
  }
  if (Number(request.headers.get("content-length")) > 2048) return reply({ error: "This request is too large." }, 413);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return reply({ error: "Please send valid event data." }, 400);
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (!name || name.length > 64) return reply({ error: "An event name of 1–64 characters is required." }, 400);
  const path = typeof data.path === "string" ? data.path : "";
  if (!path || path.length > 500) return reply({ error: "An event path of 1–500 characters is required." }, 400);
  let props = null;
  if (data.props != null) {
    if (typeof data.props !== "object" || Array.isArray(data.props)) return reply({ error: "Event props must be a JSON object." }, 400);
    props = JSON.stringify(data.props);
  }
  await env.DB
    .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
    .bind(eventId(), name, path, props, new Date().toISOString())
    .run();
  return reply({ ok: true });
}
