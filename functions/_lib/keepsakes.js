import { shopEnvironment } from './wrapping.js';

export function enabledKeepsake(env, sku) {
  return sku !== 'calendar_book' || env.BOOK_DELIVERY_VERIFIED === 'true';
}

// A wallet purchase never grants permission to read a calendar.
export async function keepsakeAccess(env, request, owner, calendarId) {
  if (!/^[a-f0-9]{16}$/.test(calendarId) || !await owner(env.DB, request, calendarId)) return null;
  const row = await env.DB.prepare(`SELECT c.timezone, c.calendar_year, o.id AS paid FROM calendars c
    LEFT JOIN calendar_entitlements e ON e.calendar_id=c.id AND e.sku='calendar_book' AND e.environment=?
    LEFT JOIN shop_orders o ON o.id=e.order_id AND o.calendar_id=c.id AND o.sku=e.sku AND o.environment=e.environment
      AND o.status='paid' AND o.refunded_cents=0 AND e.active=1
    WHERE c.id=? AND c.deleting=0 AND c.mode='friends' AND EXISTS(SELECT 1 FROM notes WHERE calendar_id=c.id)`)
    .bind(shopEnvironment(env), calendarId).first();
  if (!row || new Intl.DateTimeFormat('sv-SE', {timeZone:row.timezone}).format(new Date()) < row.calendar_year+'-12-25') return null;
  return { paid:Boolean(row.paid) };
}
