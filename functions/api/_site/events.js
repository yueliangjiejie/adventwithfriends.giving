// Shipsite's own measurement intake: records site events (page_view and the
// plan's key actions) into the shipsite_events D1 table at the moment each
// happens. Validation, id generation and the insert live in
// functions/_lib/site-events.js (recordEvent) so Worker-owned code can reuse
// them. The intake never throws into the visitor's page: a refused body
// answers a safe 4xx and any unexpected failure answers a quiet 2xx.
import { isPaymentEventName, readSiteEvent, recordEvent } from "../../_lib/site-events.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

async function visitorHash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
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
  const event = readSiteEvent(data);
  if (!event) return fail("Send the event as { name, path, props }.");
  // The four payment names are written only by the payment webhook itself: a
  // browser-reported purchase is never a payment, so refuse and store nothing.
  if (isPaymentEventName(event.name)) return fail("Payments are recorded only by the payment webhook, never from the browser.");
  if (data.props?.probe === 1 || data.props?.test_mode === true) {
    return json({ recorded: false, excluded: true });
  }
  const result = await recordEvent(env, event);
  if (!result.recorded) return json({ recorded: false }, 202);
  return json({ recorded: true, id: result.id, name: event.name, path: event.path, occurredAt: result.occurredAt });
}

export async function onRequest(context) {
  try {
    return await handle(context.request, context.env);
  } catch (error) {
    // Measurement must never disturb the visitor: swallow and answer 2xx.
    console.error("Site event request failed", error);
    return json({ recorded: false }, 202);
  }
}
