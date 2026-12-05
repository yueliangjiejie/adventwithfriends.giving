// Shipsite's own event record: page_view and the site's key actions, one D1 row each
// (binding DB, table shipsite_events), written at the moment each event happens.
// Analytics must never break the visitor's experience, so every failure inside this
// module resolves to null or a safe response instead of surfacing.

const MAX_NAME_CHARS = 64;
const MAX_PATH_CHARS = 256;
const MAX_PROPS_CHARS = 2048;
const MAX_BODY_BYTES = 4096;

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function newEventId() {
  return "evt_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
}

async function readBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("body_limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

// Returns {name, path, props} with props serialized as JSON text, or null for anything
// that should not reach the database.
export function normalizeEvent(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  if (!name || name.length > MAX_NAME_CHARS) return null;
  const path = typeof payload.path === "string" ? payload.path : "";
  if (!path.startsWith("/") || path.length > MAX_PATH_CHARS || /[\r\n]/.test(path)) return null;
  let props = null;
  if (payload.props != null) {
    if (typeof payload.props !== "object" || Array.isArray(payload.props)) return null;
    try {
      props = JSON.stringify(payload.props);
    } catch {
      return null;
    }
    if (!props || props.length > MAX_PROPS_CHARS) return null;
  }
  return { name, path, props };
}

// Insert one event row: evt_ + 16 hex id, server-side occurred_at. Resolves to the id,
// or null when the row could not be kept — never throws into a route or page.
export async function recordEvent(db, event) {
  const normalized = normalizeEvent(event);
  if (!db || !normalized) return null;
  try {
    const id = newEventId();
    await db
      .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, normalized.name, normalized.path, normalized.props, new Date().toISOString())
      .run();
    return id;
  } catch (error) {
    console.error(JSON.stringify({ event: "site_event_insert_failed", name: error?.name || "Error" }));
    return null;
  }
}

// POST /api/_site/events: valid payloads persist a row and answer 2xx, invalid ones
// answer a safe 4xx, and anything unexpected is swallowed so analytics never breaks UX.
export async function handleSiteEvent(request, db) {
  if (request.method !== "POST") return reply({ error: "Use POST to record a site event." }, 405);
  try {
    let payload = null;
    try {
      payload = JSON.parse(await readBody(request, MAX_BODY_BYTES));
    } catch {
      return reply({ error: "Please send valid event data." }, 400);
    }
    if (!normalizeEvent(payload)) return reply({ error: "Please send an event name and its page path." }, 400);
    await recordEvent(db, payload);
    return reply({ ok: true });
  } catch (error) {
    console.error(JSON.stringify({ event: "site_event_request_failed", name: error?.name || "Error" }));
    return reply({ ok: true });
  }
}
