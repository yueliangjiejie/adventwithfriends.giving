// Shared recording for the shipsite_events D1 table (docs/owner-accounts.md,
// section "Events"). POST /api/_site/events uses recordEvent for
// browser-reported analytics; the Worker's own checkout and webhook code
// reuses it for the four payment events, which only the Worker may write and
// only with an "evs_" id, never "evt_".

export const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const SID = /^[a-f0-9]{16}$/;
// Payment facts come from the provider, not the browser: the intake refuses
// these names and stores nothing, and only paymentEvent:true bypasses it.
const PAYMENT_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);

function hexId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return prefix + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const siteEventId = () => hexId("evt_");
export const shopEventId = () => hexId("evs_");
export const isPaymentEventName = (name) => PAYMENT_EVENT_NAMES.has(name);

// Validate one event payload. Returns null for a body the intake refuses
// (the route answers a safe 4xx and stores nothing), otherwise the normalized
// row: { name, path, propsText, sid }.
export function readSiteEvent(data) {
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
  // sid travels only from a consented "session"-mode visit; any other shape
  // is dropped so the column stays empty rather than guessed.
  const sid = typeof data.sid === "string" && SID.test(data.sid) ? data.sid : "";
  return { name, path, propsText, sid };
}

// Insert one event row and prune the ninety-day history. Resolves
// { recorded: true, id, occurredAt } on success and { recorded: false }
// whenever the write cannot happen — the route turns refusals into 4xx and
// every failure into a quiet 2xx, so analytics can never break the page.
export async function recordEvent(env, event, { paymentEvent = false } = {}) {
  if (!env?.DB || !event || typeof event.name !== "string") return { recorded: false };
  if (!paymentEvent && PAYMENT_EVENT_NAMES.has(event.name)) return { recorded: false, refused: true };
  const occurredAt = new Date().toISOString();
  const id = paymentEvent ? shopEventId() : siteEventId();
  const propsText = typeof event.propsText === "string" ? event.propsText : JSON.stringify(event.props ?? {});
  const prune = () => env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?")
    .bind(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()).run();
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, event.name, event.path, propsText, occurredAt, event.sid || "").run();
    await prune().catch(() => {});
    return { recorded: true, id, occurredAt };
  } catch {
    // Databases that applied the earlier revision of migration 0006 own the
    // table without the sid column; keep recording, just without it.
    try {
      await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
        .bind(id, event.name, event.path, propsText, occurredAt).run();
      await prune().catch(() => {});
      return { recorded: true, id, occurredAt };
    } catch (error) {
      console.error("Site event recording failed", error);
      return { recorded: false };
    }
  }
}
