import catalog from '../../public/shop-catalog.json' with { type: 'json' };

export const deluxeScenes = ['snow_globe', 'gingerbread_house', 'royal_gift', 'flying_reindeer', 'hot_cocoa', 'candle_wreath'];
export const shopItems = [...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts];
export const shopEnvironment = env => env.WAFFO_ENVIRONMENT === 'test' ? 'test' : 'prod';
export async function walletHash(request) {
  const token = request.headers.get('x-writer-token') || '';
  if (!/^[a-f0-9]{64}$/.test(token)) return '';
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function walletGrants(db, actor, environment) {
  return (await db.prepare(`SELECT NULL AS order_id,'snowflakes_reward' AS sku,remaining,0 AS priority
    FROM reward_balances WHERE actor_hash=? AND environment=?
    UNION ALL
    SELECT g.order_id,g.sku,g.units-COALESCE(SUM(s.units),0),g.rowid
    FROM shop_grants g LEFT JOIN shop_spends s ON s.order_id=g.order_id
    WHERE g.actor_hash=? AND g.environment=? AND g.active=1 GROUP BY g.order_id ORDER BY priority`)
    .bind(actor,environment,actor,environment).all()).results;
}
export async function wrapStatements(db, noteId, actor, environment, selection, postSend = false) {
  if (!selection || selection.sku === 'free') return [];
  const item = catalog.noteStyles.find(item => item.id === selection.sku);
  if (!item || !['snowflakes', 'credit'].includes(selection.payment)) throw new Error('invalid_wrapping_selection');
  if (item.id === 'wrap_deluxe' && !deluxeScenes.includes(selection.scene)) throw new Error('invalid_wrapping_selection');
  if (selection.payment === 'snowflakes' && !item.snowflakeCost) throw new Error('invalid_wrapping_selection');
  const grants = (await walletGrants(db, actor, environment)).filter(grant => selection.payment === 'snowflakes' ? grant.sku.startsWith('snowflakes_') : grant.sku === item.id);
  let needed = selection.payment === 'snowflakes' ? item.snowflakeCost : 1;
  const insert = postSend ? 'INSERT INTO note_wraps(note_id,sku,scene,environment,post_send) VALUES (?,?,?,?,1)'
    : 'INSERT INTO note_wraps(note_id,sku,scene,environment) VALUES (?,?,?,?)';
  const statements = [db.prepare(insert).bind(noteId, item.id, item.id === 'wrap_deluxe' ? selection.scene : null, environment)];
  for (const grant of grants) {
    const units = Math.min(needed, grant.remaining);
    if (units <= 0) continue;
    statements.push(grant.sku === 'snowflakes_reward'
      ? db.prepare('INSERT INTO snowflake_spends(note_id,actor_hash,environment,units) VALUES (?,?,?,?)').bind(noteId,actor,environment,units)
      : db.prepare('INSERT INTO shop_spends(id,note_id,order_id,units) VALUES (?,?,?,?)').bind(`${noteId}:${grant.order_id}`, noteId, grant.order_id, units));
    needed -= units;
    if (!needed) break;
  }
  if (needed) throw new Error('insufficient_wrapping_credit');
  return statements;
}
// At least one allocation is required. A refunded funding grant removes only the decoration,
// never the text, voice, playlist or the date lock. Deleting a note never restores spent units.
export const activeWrapJoin = `LEFT JOIN note_wraps w ON w.note_id=n.id AND w.environment=?
  AND (EXISTS(SELECT 1 FROM snowflake_spends r WHERE r.note_id=n.id) OR EXISTS(SELECT 1 FROM shop_spends s WHERE s.note_id=n.id))
  AND NOT EXISTS(SELECT 1 FROM shop_spends s JOIN shop_grants g ON g.order_id=s.order_id WHERE s.note_id=n.id AND g.active=0)`;
export function noteWrapping(note) { return note.wrap_sku ? { sku: note.wrap_sku, scene: note.wrap_scene } : null; }
