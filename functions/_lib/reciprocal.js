import { hashRecoveryPassword } from './password.js';
import { rewardBatch } from './rewards.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const reciprocalFields = `link.id AS consent_id,link.calendar_id AS return_calendar,link.sent,
  gift.door_number AS gift_door,opened.door AS gift_opened,incoming.id AS incoming`;
export const reciprocalJoins = `LEFT JOIN reciprocal_links link ON link.note_id=n.id AND (link.calendar_id IS NOT NULL OR link.sent=1)
  LEFT JOIN notes gift ON gift.id=link.gift_id
  LEFT JOIN opened_doors opened ON opened.calendar_id=gift.calendar_id AND opened.door=gift.door_number
  LEFT JOIN reciprocal_links incoming ON incoming.gift_id=n.id`;

export function writerUpdates(note) {
  return {
    replyUnread: note.reply_version > note.reply_read, replyVersion: note.reply_version,
    ...(note.sent && { returnSent: true }),
    ...(note.return_calendar && !note.anonymous && { reciprocal: {
      consentId: note.consent_id, calendarId: note.return_calendar, door: note.gift_door,
      unread: Boolean(note.gift_door && !note.gift_opened)
    } })
  };
}

async function linkCalendar(request, env, source, note, data, h) {
  const { fail, json, getCalendar, isOwner, ownerCredential, hash, token, seasonEnded, currentDate } = h;
  const db = env.DB, key = ownerCredential(request);
  if (typeof data?.consentId !== 'string' || !uuid.test(data.consentId)) return fail('Choose a calendar first.');
  if (request.method === 'DELETE') {
    await db.prepare('UPDATE reciprocal_links SET calendar_id=NULL,gift_id=NULL WHERE id=? AND note_id=?')
      .bind(data.consentId, note.id).run();
    return json({ unlinked: true });
  }
  if (!key) return fail('Open your own calendar on this device first.', 403);
  if (seasonEnded(source) || data.calendarId === source.id) return fail('Choose another active friends calendar.', 409);
  const create = data.calendarId === undefined;
  const id = create ? crypto.randomUUID().replaceAll('-', '').slice(0, 16) : data.calendarId;
  const statements = [];
  if (create) {
    if (!/^[a-f0-9]{64}$/.test(key) || typeof data.ownerPassword !== 'string' || data.ownerPassword.length < 8 || data.ownerPassword.length > 100) return fail('Please start a new calendar.');
    if (typeof data.timezone !== 'string' || data.timezone.length > 80) return fail('Use a valid time zone.');
    try {
      const now = currentDate(data.timezone);
      const year = now.year + Number(now.month === 12 && now.day >= 25);
      if (year !== source.calendar_year) return fail('Choose a calendar for the same Christmas season.', 409);
    } catch { return fail('Use a valid time zone.'); }
    const salt = token();
    statements.push(db.prepare(`INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,password_salt,password_hash,created_at,length)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id, note.author_name, source.theme, source.calendar_year, data.timezone, await hash(key),
      salt, await hashRecoveryPassword(data.ownerPassword, salt), new Date().toISOString(), source.length));
  } else {
    const target = typeof id === 'string' && await getCalendar(db, id);
    if (!target || !await isOwner(db, target, key)) return fail('Choose a calendar you own on this device.', 403);
    if (target.deleting || target.mode !== 'friends' || target.calendar_year !== source.calendar_year || seasonEnded(target)) return fail('Choose an active friends calendar.', 409);
  }
  statements.push(db.prepare(`INSERT INTO reciprocal_links(id,note_id,calendar_id)
    VALUES (?,(SELECT n.id FROM notes n JOIN calendars c ON c.id=n.calendar_id JOIN calendars t ON t.id=?
      WHERE n.id=? AND n.anonymous=0 AND c.deleting=0 AND t.deleting=0),?)`).bind(data.consentId, id, note.id, id));
  try {
    if (create) await rewardBatch(env, request, statements, 'create', id);
    else await db.batch(statements);
  } catch (error) {
    if (!String(error).includes('constraint')) throw error;
    // The calendar and link commit together. Only the same owner may recover a lost response.
    const prior = await db.prepare('SELECT c.* FROM reciprocal_links r JOIN calendars c ON c.id=r.calendar_id WHERE r.id=? AND r.note_id=?')
      .bind(data.consentId, note.id).first();
    if (prior && (create || prior.id === id) && await isOwner(db, prior, key)) return json({ calendarId: prior.id, linked: true });
    return fail('This link changed. Reopen your note to check it.', 409);
  }
  return json({ calendarId: id, linked: true });
}

async function returnGift(request, env, source, note, writerHash, data, h) {
  const { fail, json, isOwner, ownerCredential, isUnlocked, seasonEnded, currentDate, stickers } = h;
  const db = env.DB;
  if (!writerHash || writerHash === note.writer_token_hash || !await isOwner(db, source, ownerCredential(request))
    || !isUnlocked(source, note.door_number) || !await db.prepare('SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?').bind(source.id, note.door_number).first()) {
    return fail('Only the maker can send a gift back after opening this note.', 403);
  }
  const target = await db.prepare(`SELECT c.*,r.id AS consent_id,r.sent,r.gift_id FROM reciprocal_links r JOIN calendars c ON c.id=r.calendar_id
    WHERE r.note_id=? AND c.deleting=0 AND c.mode='friends'`).bind(note.id).first();
  const reading = request.method === 'GET';
  if (!target || (!reading && data?.consentId !== target.consent_id)) {
    return reading ? json({ available: false }) : fail('This invitation is no longer available.', 409);
  }
  if (reading && target.sent) return json({ sent: true });
  if (seasonEnded(source) || seasonEnded(target)) return reading ? json({ available: false }) : fail('This season has ended.', 409);
  if (reading) {
    const existing = (await db.prepare('SELECT door_number,writer_token_hash FROM notes WHERE calendar_id=?').bind(target.id).all()).results;
    const free = Array.from({ length: target.length }, (_, i) => i + 1).filter(door => !existing.some(n => n.door_number === door));
    const now = currentDate(target.timezone);
    free.sort((a,b) => Number(isUnlocked(target,a,now)) - Number(isUnlocked(target,b,now)));
    if (!free.length || existing.filter(n => n.writer_token_hash === writerHash).length >= 3) return json({ available: false });
    return json({ available: true, consentId: target.consent_id, doors: free, length: target.length });
  }
  const { door, sticker } = data;
  const author = typeof data.authorName === 'string' && data.authorName.trim();
  const body = typeof data.body === 'string' && data.body.trim();
  if (data.anonymous || !author || author.length > 40 || !body || [...body].length > 200 || !stickers.has(sticker)
    || !Number.isInteger(door) || door < 1 || door > target.length) return fail('Choose a door and add a signed note of up to 200 characters.');
  const replay = async () => {
    const match = await db.prepare(`SELECT 1 FROM reciprocal_links r JOIN notes n ON n.id=r.gift_id WHERE r.id=? AND n.writer_token_hash=?
      AND n.door_number=? AND n.author_name=? AND n.sticker=? AND n.body=?`).bind(target.consent_id, writerHash, door, author, sticker, body).first();
    return match ? json({ sent: true }) : fail('This invitation or door has changed. Reopen the note to check it.', 409);
  };
  if (target.sent) return replay();

  // A revoked or concurrently used consent makes the required calendar_id NULL,
  // aborting the whole batch, including the unopened state and reward.
  const id = crypto.randomUUID();
  const insert = db.prepare(`INSERT INTO notes(id,calendar_id,door_number,sticker,body,author_name,writer_token_hash,created_at)
    VALUES (?,(SELECT r.calendar_id FROM reciprocal_links r JOIN calendars t ON t.id=r.calendar_id
      JOIN notes n ON n.id=r.note_id JOIN calendars c ON c.id=n.calendar_id
      JOIN opened_doors o ON o.calendar_id=c.id AND o.door=n.door_number
      WHERE r.id=? AND r.note_id=? AND r.sent=0 AND c.deleting=0 AND t.deleting=0),?,?,?,?,?,?)`)
    .bind(id, target.consent_id, note.id, door, sticker, body, author, writerHash, new Date().toISOString());
  try {
    const { reward } = await rewardBatch(env, request, [
      insert, db.prepare('UPDATE reciprocal_links SET sent=1,gift_id=? WHERE id=?').bind(id, target.consent_id),
      db.prepare('DELETE FROM opened_doors WHERE calendar_id=? AND door=?').bind(target.id, door)
    ], 'note', target.id, door, writerHash);
    return json({ sent: true, ...(reward ? { reward } : {}) });
  } catch (error) {
    if (String(error).includes('writer_note_limit') || String(error).includes('constraint')) return replay();
    throw error;
  }
}

export async function reciprocal(request, env, path, h) {
  const { fail, json, hash, getCalendar } = h;
  const db = env.DB, action = path[2];
  if (!(action === 'return' ? ['GET','POST'] : action === 'reciprocal' ? ['POST','DELETE'] : ['POST']).includes(request.method)) return fail('Method not allowed.', 405);
  const note = await db.prepare('SELECT id,calendar_id,door_number,author_name,anonymous,writer_token_hash FROM notes WHERE id=?').bind(path[1]).first();
  const writer = request.headers.get('x-writer-token');
  const writerHash = writer && await hash(writer);
  if (!note || !writerHash || (action !== 'return' && note.writer_token_hash !== writerHash)) return fail('You cannot access this note.', 403);
  const data = request.method === 'GET' ? null : await request.json().catch(() => null);
  if (action === 'read') {
    if (!Number.isInteger(data?.version) || data.version < 1) return fail('Check this reply again.');
    const result = await db.prepare('UPDATE notes SET reply_read=reply_version WHERE id=? AND reply_version=? AND reply_read<reply_version')
      .bind(note.id, data.version).run();
    return json({ read: Boolean(result.meta.changes) });
  }
  if (note.anonymous || writer.length < 32) return fail('Only signed notes can receive return gifts.', 403);
  const source = await getCalendar(db, note.calendar_id);
  if (!source || source.deleting || source.mode !== 'friends') return fail('This calendar is no longer available.', 409);
  if (action === 'return') return returnGift(request, env, source, note, writerHash, data, h);
  return linkCalendar(request, env, source, note, data, h);
}
