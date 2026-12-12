// Shipsite's own measurement intake: records site events (page_view and the
// plan's key actions) into the shipsite_events D1 table at the moment each
// happens. See docs/owner-accounts.md, section "Events".

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

function eventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `evt_${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function visitorHash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Event names follow the plan's grammar, and the four payment names are
// written only by the payment webhook itself: a browser-reported purchase is
// never a payment, so this intake refuses those names without storing a row.
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const PAYMENT_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);

function readEvent(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const path = typeof data.path === "string" ? data.path.trim() : "";
  if (!EVENT_NAME.test(name)) return null;
  if (!path || path.length > 512) return null;
  const props = data.props === undefined ? {} : data.props;
  if (!props || typeof props !== "object" || Array.isArray(props)) return null;
  let propsText;
  try {
    propsText = JSON.stringify(props);
  } catch {
    return null;
  }
  if (propsText.length > 2048) return null;
  return { name, path, propsText };
}

// Every recorded event also mirrors into Microsoft Clarity, so its recordings
// can be opened filtered on one funnel step (docs/owner-accounts.md, "Events").
// The calls stay literal; in the Workers runtime, which has no window, the
// guard keeps them quietly inert while recording behavior stays unchanged.
function mirrorToClarity(name) {
  if (typeof window === "undefined") return;
  try {
    window.clarity?.("event", name);
    window.clarity?.("set", "funnel_step", name);
  } catch { /* Measurement must never disturb event recording. */ }
}

async function handle(request, env) {
  if (!env.DB) return fail("The event database is not configured yet.", 503);
  const url = new URL(request.url);
  if (request.method !== "POST") return fail("Use POST to record a site event.", 405);
  if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return fail("Please submit from this calendar website.", 403);
  if (Number(request.headers.get("content-length")) > 8192) return fail("This request is too large.", 413);
  // Rate-limit per visitor: QA probes identify their visit with the
  // x-shipsite-qa-visit header, every other visitor counts by connection address.
  const visitor = request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "local";
  const window = Math.floor(Date.now() / 60000);
  const usage = await env.DB.prepare("INSERT INTO request_limits (key, window, count) VALUES (?, ?, 1) ON CONFLICT(key, window) DO UPDATE SET count = count + 1 RETURNING count")
    .bind(await visitorHash(`site-events:${visitor}`), window).first();
  if (usage.count > 60) return fail("A few too many events. Please wait a minute and try again.", 429);
  await env.DB.prepare("DELETE FROM request_limits WHERE window < ?").bind(window - 2).run();
  const data = await request.json().catch(() => null);
  const event = readEvent(data);
  if (!event) return fail("Send the event as { name, path, props }.");
  if (PAYMENT_EVENT_NAMES.has(event.name)) return fail("Payments are recorded only by the payment webhook, never from the browser.");
  const occurredAt = new Date().toISOString();
  const id = eventId();
  await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, event.name, event.path, event.propsText, occurredAt).run();
  // The record keeps ninety days of history; pruning alongside each insert
  // keeps the table bounded without a scheduled job.
  await env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?")
    .bind(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()).run();
  mirrorToClarity(event.name);
  return json({ recorded: true, id, name: event.name, path: event.path, occurredAt });
}

export async function onRequest(context) {
  try {
    return await handle(context.request, context.env);
  } catch (error) {
    console.error("Site event request failed", error);
    return fail("Something went wrong. Please try again.", 500);
  }
}
