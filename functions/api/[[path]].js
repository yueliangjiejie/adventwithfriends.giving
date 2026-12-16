import { playlistLink } from '../../public/playlist-link.js';
import { hashRecoveryPassword, verifyRecoveryPassword } from "../_lib/password.js";
import { surprises } from "../_lib/surprises.js";
import { kindnessOptions } from "../_lib/christmas-story.js";
import { activeWrapJoin, noteWrapping, wrapStatements, shopEnvironment } from '../_lib/wrapping.js';
import { rewardBatch } from '../_lib/rewards.js';
import { reciprocal, reciprocalFields, reciprocalJoins, writerUpdates } from '../_lib/reciprocal.js';

const themes = new Set(["gingerbread", "snowy", "candy"]);
const stickers = new Set(["🎁", "🍪", "☕", "⭐", "❤️", "🧦"]);
const enc = new TextEncoder();
const countdownKey = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const countdownBytes = 65536; // 24 × 200 characters, including JSON-escaped emoji.

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function currentDate(timezone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day) };
}

// A calendar spans 12 or 24 December days. Anything else stored — including
// rows read before migration 0012 lands — behaves as a full 24-door calendar.
function calendarLength(calendar) {
  return calendar.length === 12 ? 12 : 24;
}

function isUnlocked(calendar, door, now = currentDate(calendar.timezone)) {
  if (door < 1 || door > calendarLength(calendar)) return false;
  if (now.year > calendar.calendar_year) return true;
  return now.year === calendar.calendar_year && now.month === 12 && now.day >= 24 - calendarLength(calendar) + door;
}

function seasonEnded(calendar, now = currentDate(calendar.timezone)) {
  return now.year > calendar.calendar_year || (now.year === calendar.calendar_year && now.month === 12 && now.day >= 25);
}

async function getCalendar(db, id) {
  return db.prepare("SELECT * FROM calendars WHERE id = ?").bind(id).first();
}

async function isOwner(db, calendar, suppliedToken) {
  if (!suppliedToken) return false;
  const tokenHash = await hash(suppliedToken);
  if (tokenHash === calendar.owner_token_hash) return true;
  return Boolean(await db.prepare("SELECT 1 FROM owner_sessions WHERE calendar_id = ? AND token_hash = ?").bind(calendar.id, tokenHash).first());
}

function ownerCredential(request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
}

async function readCountdown(request, db, environment) {
  const key = request.headers.get('x-countdown-key');
  const missing = () => fail('This countdown is unavailable or has been withdrawn.', 404);
  if (!countdownKey.test(key)) return missing();
  const row = await db.prepare(`SELECT c.owner_name,c.timezone,c.calendar_year,c.length,p.content,e.active
    FROM personal_countdowns p JOIN calendars c ON c.id=p.calendar_id
    LEFT JOIN calendar_entitlements e ON e.calendar_id=c.id AND e.environment=p.environment AND e.sku='calendar_gold'
    WHERE p.key_hash=? AND p.environment=? AND p.content IS NOT NULL AND c.deleting=0`)
    .bind(await hash(key), environment).first();
  if (!row) return missing();
  const { to, notes } = JSON.parse(row.content);
  const now = currentDate(row.timezone);
  return json({ from: row.owner_name, to, year: row.calendar_year, timezone: row.timezone, gold: row.active === 1,
    notes: notes.map((note, index) => isUnlocked(row, index + 1, now) ? note : null) });
}

async function writeCountdown(request, db, environment, calendar) {
  if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail('Owner access required.', 403);
  if (request.method === 'DELETE') {
    await db.prepare('UPDATE personal_countdowns SET content=NULL WHERE calendar_id=? AND environment=? AND content IS NOT NULL')
      .bind(calendar.id, environment).run();
    return json({ deleted: true });
  }
  // Check streamed bodies too, since Content-Length may be absent.
  const bytes = new Uint8Array(countdownBytes);
  let size = 0;
  for await (const chunk of request.body || []) {
    if (size + chunk.byteLength > countdownBytes) return fail('This request is too large.', 413);
    bytes.set(chunk, size);
    size += chunk.byteLength;
  }
  if (calendar.mode !== 'friends' || seasonEnded(calendar)) return fail('Choose an active friends calendar.', 409);
  let data;
  try { data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size))); }
  catch { return fail('Please check your countdown.'); }
  if (typeof data?.key !== 'string' || !countdownKey.test(data.key)) return fail('Please start a new countdown.');
  const to = typeof data.to === 'string' ? data.to.trim() : '';
  if (!to || [...to].length > 40) return fail('Add a recipient name up to 40 characters.');
  if (!Array.isArray(data.notes) || data.notes.length !== calendarLength(calendar)) return fail('Write one note for every door.');
  const notes = data.notes.map(note => typeof note === 'string' ? note.trim() : '');
  if (notes.some(note => !note || [...note].length > 200)) return fail('Each note must be 1–200 characters.');

  const keyHash = await hash(data.key), content = JSON.stringify({ to, notes });
  // Recheck the paid entitlement and calendar atomically with the insert.
  const eligible = `FROM calendars c JOIN calendar_entitlements e ON e.calendar_id=c.id
    WHERE c.id=? AND c.deleting=0 AND c.mode='friends' AND e.environment=? AND e.sku='calendar_gold' AND e.active=1`;
  const saved = await db.prepare(`INSERT INTO personal_countdowns(key_hash,calendar_id,environment,content)
    SELECT ?,c.id,e.environment,? ${eligible} ON CONFLICT DO NOTHING`).bind(keyHash, content, calendar.id, environment).run();
  if (!saved.meta.changes) {
    const retry = await db.prepare(`SELECT EXISTS(SELECT 1 FROM personal_countdowns
      WHERE key_hash=? AND calendar_id=c.id AND environment=e.environment AND content=?) AS same ${eligible}`)
      .bind(keyHash, content, calendar.id, environment).first();
    if (!retry) return fail('This calendar does not have Velvet & Gold.', 403);
    if (!retry.same) return fail('This calendar or gift link has already been used.', 409);
  }
  return json({ saved: true });
}

function publicCalendar(calendar, notes, owner, writerHash = "") {
  const counts = notes.results;
  const now = currentDate(calendar.timezone);
  const today = now.day - (24 - calendarLength(calendar));
  const doors = Array.from({ length: calendarLength(calendar) }, (_, index) => {
    const number = index + 1;
    const note = counts.find((item) => item.door_number === number);
    const unlocked = isUnlocked(calendar, number, now);
    const mine = Boolean(note && writerHash && note.writer_token_hash === writerHash);
    return {
      number,
      filled: Boolean(note),
      ...(owner && note?.incoming && { returnGift: true }),
      unlocked,
      author: note ? (note.anonymous ? "A friend" : note.author_name) : "",
      sticker: note?.sticker || "",
      mine,
      wrapping: note ? ((owner&&unlocked)||mine?noteWrapping(note):note.wrap_sku?{sku:note.wrap_sku,scene:null}:null) : null,
      note: note && ((owner && unlocked) || mine)
        ? { ...(mine && writerUpdates(note)), ...(owner && note.report_id ? { report: { id:note.report_id, status:note.reviewed_at ? 'reviewed' : 'pending' } } : {}),
            id: note.id, body: note.body, author: note.anonymous ? "A friend" : note.author_name, anonymous: Boolean(note.anonymous), sticker: note.sticker, promise: note.promise, playlistUrl: note.playlist_url, ownerReply: note.owner_reply, kindnessId: note.kindness_id, kindnessDone: Boolean(note.kindness_done), voice: Boolean(note.voice), voiceSeconds: note.voice_seconds, wrapping: noteWrapping(note), door: number, reaction: note.reaction, ownerConfirmed: Boolean(note.owner_confirmed), writerConfirmed: Boolean(note.writer_confirmed) }
        : null,
    };
  });
  return {
    id: calendar.id,
    ownerName: calendar.owner_name,
    theme: calendar.theme,
    mode: calendar.mode,
    year: calendar.calendar_year,
    timezone: calendar.timezone,
    owner,
    recoveryAvailable: owner && Boolean(calendar.password_hash),
    length: calendarLength(calendar),
    todayDoor: now.year === calendar.calendar_year && now.month === 12 && today > 0 && now.day <= 24 ? today : null,
    review: seasonEnded(calendar, now),
    doors,
    filledCount: counts.length,
    // Distinct people, not doors. "3 of 8 friends joined" style denominators are banned on
    // purpose: 8 friends leaving one note each fills 8 doors and would read as "done".
    friendCount: new Set(counts.map((item) => item.writer_token_hash)).size,
  };
}

async function collection(db, calendarId, actor) {
  if (!actor) return { medals: 0, gold: false };
  const condition = actor === 'owner' ? '' : ' AND writer_token_hash = ?';
  const args = actor === 'owner' ? [calendarId] : [calendarId, actor];
  const count = await db.prepare(`SELECT COUNT(*) AS medals FROM notes WHERE calendar_id = ? AND promise IS NOT NULL AND owner_confirmed = 1 AND writer_confirmed = 1${condition}`).bind(...args).first();
  const badge = await db.prepare("SELECT 1 FROM crafted_badges WHERE calendar_id = ? AND actor_key = ?").bind(calendarId, actor).first();
  return { medals: count.medals, gold: Boolean(badge) };
}

async function handle(request, env) {
  if (!env.DB) return fail("The calendar database is not configured yet.", 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const db = env.DB;
  const readingCountdown = path.length === 1 && path[0] === 'countdown' && request.method === 'GET';
  const editingCountdown = path.length === 3 && path[0] === 'calendars' && path[2] === 'countdown' && ['POST','DELETE'].includes(request.method);
  if ((readingCountdown || editingCountdown) && !['test','prod','live'].includes(env.WAFFO_ENVIRONMENT)) return fail('Countdowns are temporarily unavailable.', 503);
  if (readingCountdown) return readCountdown(request, db, shopEnvironment(env));
  if (request.method !== "GET") {
    if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return fail("Please submit from this calendar website.", 403);
    const audioUpload = path[0] === 'notes' && path[2] === 'voice' && request.method === 'PUT';
    const maxBytes = audioUpload ? 960044 : editingCountdown && request.method === 'POST' ? countdownBytes : 8192;
    if (Number(request.headers.get("content-length")) > maxBytes) return fail("This request is too large.", 413);
    const group = path[2] === "owner-session" ? "recovery" : path.length === 1 ? "create" : "write";
    const window = Math.floor(Date.now() / 60000);
    const key = await hash(`${request.headers.get("cf-connecting-ip") || "local"}:${group}`);
    const usage = await db.prepare("INSERT INTO request_limits (key, window, count) VALUES (?, ?, 1) ON CONFLICT(key, window) DO UPDATE SET count = count + 1 RETURNING count").bind(key, window).first();
    if (usage.count > (group === "write" ? 60 : 10)) return fail("A few too many tries. Please wait a minute and try again.", 429);
    await db.prepare("DELETE FROM request_limits WHERE window < ?").bind(window - 2).run();
  }

  if (path[0] === 'notes' && path.length === 3 && ['reciprocal','return','read'].includes(path[2])) {
    return reciprocal(request, env, path, { json, fail, hash, token, isOwner, ownerCredential, isUnlocked, seasonEnded, currentDate, getCalendar, stickers });
  }
  const surprise = await surprises(request, env, path, { json, fail, hash, token, isOwner, ownerCredential, isUnlocked, seasonEnded, getCalendar });
  if (surprise) return surprise;

  if (path.length === 1 && path[0] === "calendars" && request.method === "POST") {
    const data = await request.json().catch(() => null);
    if (!data || typeof data.ownerName !== "string" || !data.ownerName.trim() || data.ownerName.trim().length > 40) return fail("Please enter a name up to 40 characters.");
    if (!themes.has(data.theme)) return fail("Choose one of the available Christmas themes.");
    if (data.mode && !['friends', 'story'].includes(data.mode)) return fail('Choose a friends or story calendar.');
    const length = data.length === undefined || data.length === null ? 24 : data.length;
    if (length !== 12 && length !== 24) return fail('Choose a 12-day or 24-day calendar.');
    if (data.mode === 'story' && length !== 24) return fail('The story calendar has 24 chapters.');
    if (typeof data.timezone !== "string" || data.timezone.length > 80) return fail("Your time zone could not be read.");
    try { currentDate(data.timezone); } catch { return fail("Please use a valid time zone."); }
    const year = Number(data.year);
    const today = currentDate(data.timezone);
    const currentYear = today.month === 12 && today.day >= 25 ? today.year + 1 : today.year;
    if (!Number.isInteger(year) || year !== currentYear) return fail("That Christmas year is not available.");
    if (typeof data.ownerToken !== "string" || data.ownerToken.length < 32) return fail("Please refresh and try again.");
    let salt = null;
    let passHash = null;
    if (data.ownerPassword) {
      if (typeof data.ownerPassword !== "string" || data.ownerPassword.length < 8 || data.ownerPassword.length > 100) return fail("Your recovery password must be 8–100 characters.");
      salt = token();
      passHash = await hashRecoveryPassword(data.ownerPassword, salt);
    }
    const id = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
    const insert = db.prepare("INSERT INTO calendars (id, owner_name, theme, calendar_year, timezone, owner_token_hash, password_salt, password_hash, created_at, mode, length) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, data.ownerName.trim(), data.theme, year, data.timezone, await hash(data.ownerToken), salt, passHash, new Date().toISOString(), data.mode || 'friends', length);
    await rewardBatch(env, request, [insert], 'create', id);
    return json({ id, ownerToken: data.ownerToken });
  }

  if (path.length >= 2 && path[0] === "calendars") {
    const id = path[1];
    const calendar = await getCalendar(db, id);
    if (!calendar) return fail("This calendar could not be found. It may have been deleted.", 404);
    if (calendar.deleting && request.method !== 'DELETE') return fail('This calendar is being deleted. Please try again shortly.', 409);
    if (editingCountdown) return writeCountdown(request, db, shopEnvironment(env), calendar);

    if (path.length === 2 && request.method === "GET") {
      const supplied = ownerCredential(request);
      const owner = await isOwner(db, calendar, supplied);
      const writerToken = request.headers.get("x-writer-token") || "";
      const writerHash = writerToken ? await hash(writerToken) : "";
      const notes = await db.prepare(`SELECT n.*, ${reciprocalFields}, r.id AS report_id, r.reviewed_at, a.ready AS voice, a.seconds AS voice_seconds, w.sku AS wrap_sku,w.scene AS wrap_scene FROM notes n LEFT JOIN note_audio a ON a.note_id=n.id ${activeWrapJoin} ${reciprocalJoins} LEFT JOIN reports r ON r.note_id=n.id AND r.reporter_hash='owner' WHERE n.calendar_id = ? ORDER BY n.door_number`).bind(shopEnvironment(env),id).all();
      const opened = await db.prepare("SELECT door FROM opened_doors WHERE calendar_id = ?").bind(id).all();
      const appearance = await db.prepare("SELECT village_scene FROM calendar_entitlements WHERE calendar_id=? AND sku='calendar_gold' AND environment=? AND active=1").bind(id, env.WAFFO_ENVIRONMENT === 'test' ? 'test' : 'prod').first();
      return json({ ...publicCalendar(calendar, notes, owner, writerHash), appearance:{goldCalendar:Boolean(appearance), scene:appearance?.village_scene || 'classic'}, opened: opened.results.map(row => row.door),
        ...(owner && { hasCountdown: Boolean(await db.prepare('SELECT 1 FROM personal_countdowns WHERE calendar_id=? AND environment=? AND content IS NOT NULL').bind(id, shopEnvironment(env)).first()) }),
        collection: await collection(db, id, owner ? 'owner' : writerHash),
        fortunes: owner ? (await db.prepare("SELECT door, fortune_index AS fortuneIndex FROM fortune_draws WHERE calendar_id = ?").bind(id).all()).results : [] });
    }

    if (path[2] === "scene" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Owner access required.", 403);
      const data = await request.json().catch(() => null);
      if (!["classic","snow","aurora","rose","lantern","candy","midnight"].includes(data?.scene)) return fail("Choose a village scene.");
      const result = await db.prepare("UPDATE calendar_entitlements SET village_scene=? WHERE calendar_id=? AND environment=? AND sku='calendar_gold' AND active=1")
        .bind(data.scene, id, shopEnvironment(env)).run();
      if (!result.meta.changes) return fail("This calendar does not have Velvet & Gold.", 403);
      return json({ scene: data.scene });
    }

    if (path[2] === "open" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Owner access required.", 403);
      const data = await request.json().catch(() => null);
      if (!data) return fail("Please send valid form data.");
      if (!Number.isInteger(data.door) || data.door < 1 || data.door > calendarLength(calendar) || !isUnlocked(calendar, data.door)) return fail("This door is still locked.", 409);
      if (data.noteId != null && typeof data.noteId !== 'string') return fail("Invalid gift reference.");
      const insert = db.prepare(`INSERT OR IGNORE INTO opened_doors(calendar_id, door)
        SELECT ?, ? WHERE ? = 0 OR (SELECT id FROM notes WHERE calendar_id=? AND door_number=?) IS ?`)
        .bind(id, data.door, Number('noteId' in data), id, data.door, data.noteId ?? null);
      const { result, reward } = await rewardBatch(env, request, [insert], 'open', id, data.door);
      if (!result.meta.changes) {
        const opened = await db.prepare("SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?").bind(id,data.door).first();
        if (!opened) return fail("This gift changed. Refresh your calendar and try again.", 409);
      }
      return json({ opened: true, ...(reward ? { reward } : {}) });
    }
    if (path[2] === "reaction" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Owner access required.", 403);
      const data = await request.json().catch(() => null);
      if (!data) return fail("Please send valid form data.");
      if (!["❤️", "😂", null].includes(data.reaction)) return fail("Choose a reaction.");
      const note = await db.prepare("SELECT door_number FROM notes WHERE calendar_id = ? AND id = ?").bind(id, data.noteId).first();
      const opened = note && await db.prepare("SELECT 1 FROM opened_doors WHERE calendar_id = ? AND door = ?").bind(id, note.door_number).first();
      if (!note || !opened || !isUnlocked(calendar, note.door_number)) return fail("Open this note first.", 403);
      await db.prepare("UPDATE notes SET reaction = ? WHERE id = ? AND calendar_id = ?").bind(data.reaction, data.noteId, id).run();
      return json({ reaction: data.reaction });
    }

    if (path[2] === "reply" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Only the calendar maker can reply.", 403);
      const data = await request.json().catch(() => null);
      if (!data || typeof data.noteId !== "string" || typeof data.reply !== "string") return fail("Write a reply to this note.");
      const reply = data.reply.trim();
      if (!reply || [...reply].length > 120) return fail("Your reply must be 1–120 characters.");
      const note = await db.prepare("SELECT door_number FROM notes WHERE calendar_id = ? AND id = ?").bind(id, data.noteId).first();
      const opened = note && await db.prepare("SELECT 1 FROM opened_doors WHERE calendar_id = ? AND door = ?").bind(id, note.door_number).first();
      if (!note || !opened || !isUnlocked(calendar, note.door_number)) return fail("Open this note before replying.", 403);
      await db.prepare("UPDATE notes SET reply_version = reply_version + (owner_reply IS NOT ?), owner_reply = ? WHERE calendar_id = ? AND id = ?").bind(reply, reply, id, data.noteId).run();
      return json({ ownerReply: reply });
    }

    if (path[2] === "promise-confirm" && path.length === 3 && request.method === "POST") {
      const data = await request.json().catch(() => null);
      if (!data || !["owner", "writer"].includes(data.role) || typeof data.noteId !== "string") return fail("Choose your side of this promise.");
      const owner = await isOwner(db, calendar, ownerCredential(request));
      const writer = request.headers.get("x-writer-token") || "";
      const note = await db.prepare("SELECT * FROM notes WHERE calendar_id = ? AND id = ?").bind(id, data.noteId).first();
      if (!note || !note.promise || !isUnlocked(calendar, note.door_number)) return fail("This promise is not ready yet.", 409);
      if (data.role === "owner" ? !owner : (owner || !writer || await hash(writer) !== note.writer_token_hash)) return fail("Only the two people in this promise can confirm their own side.", 403);
      const opened = await db.prepare("SELECT 1 FROM opened_doors WHERE calendar_id = ? AND door = ?").bind(id, note.door_number).first();
      if (!opened) return fail("The calendar maker needs to open this door first.", 409);
      const column = data.role === "owner" ? "owner_confirmed" : "writer_confirmed";
      await db.prepare(`UPDATE notes SET ${column} = 1 WHERE id = ? AND calendar_id = ?`).bind(note.id, id).run();
      const updated = await db.prepare("SELECT owner_confirmed, writer_confirmed FROM notes WHERE id = ?").bind(note.id).first();
      return json({ ownerConfirmed: Boolean(updated.owner_confirmed), writerConfirmed: Boolean(updated.writer_confirmed), collection: await collection(db, id, owner ? 'owner' : await hash(writer)) });
    }
    if (path[2] === "craft-badge" && path.length === 3 && request.method === "POST") {
      const owner = await isOwner(db, calendar, ownerCredential(request));
      const writer = request.headers.get("x-writer-token") || "";
      const actor = owner ? 'owner' : writer ? await hash(writer) : '';
      if (!actor) return fail("Open your calendar or your own note to collect a badge.", 403);
      const progress = await collection(db, id, actor);
      if (progress.medals < 3) return fail("Complete three shared promises to craft your gold badge.", 409);
      await db.prepare("INSERT OR IGNORE INTO crafted_badges(calendar_id, actor_key, created_at) VALUES (?, ?, ?)").bind(id, actor, new Date().toISOString()).run();
      return json(await collection(db, id, actor));
    }
    if (path[2] === "fortune" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Only the maker can draw this calendar's Christmas wishes.", 403);
      const data = await request.json().catch(() => null);
      if (!data || !Number.isInteger(data.door) || !isUnlocked(calendar, data.door) || data.door < 1 || data.door > calendarLength(calendar)) return fail("This Christmas wish is still waiting for its day.", 409);
      const opened = await db.prepare("SELECT 1 FROM opened_doors WHERE calendar_id = ? AND door = ?").bind(id, data.door).first();
      if (!opened) return fail("Open this door before drawing its Christmas wish.", 409);
      const index = crypto.getRandomValues(new Uint32Array(1))[0] % 24;
      await db.prepare("INSERT OR IGNORE INTO fortune_draws(calendar_id, door, fortune_index) VALUES (?, ?, ?)").bind(id, data.door, index).run();
      return json(await db.prepare("SELECT door, fortune_index AS fortuneIndex FROM fortune_draws WHERE calendar_id = ? AND door = ?").bind(id, data.door).first());
    }

    if (path[2] === "notes" && path.length === 4 && request.method === "DELETE") {
      const note = await db.prepare("SELECT writer_token_hash, door_number FROM notes WHERE id=? AND calendar_id=?").bind(path[3], id).first();
      if (!note) return fail("This note is no longer here.", 404);
      const owner = await isOwner(db, calendar, ownerCredential(request));
      const writer = request.headers.get("x-writer-token");
      if (owner) {
        if (!isUnlocked(calendar, note.door_number)) return fail("Open this gift first.", 403);
      } else {
        if (!writer || await hash(writer) !== note.writer_token_hash) return fail("Only the writer or maker can remove this note.", 403);
        if (seasonEnded(calendar)) return fail("The season has ended.", 409);
      }
      // Check the opening state in the same transaction as removal. A replacement
      // gift gets a different ID, so an old confirmation cannot remove it.
      const [audio, removed] = await db.batch([
        db.prepare("SELECT object_key FROM note_audio WHERE note_id=?").bind(path[3]),
        db.prepare(`DELETE FROM notes WHERE id=? AND calendar_id=?
          AND (EXISTS(SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?))=?
          AND NOT EXISTS(SELECT 1 FROM note_audio WHERE note_id=? AND ready=0)`)
          .bind(path[3], id, id, note.door_number, owner ? 1 : 0, path[3])
      ]);
      if (!removed.meta.changes) return fail("The gift has changed. Refresh your calendar and try again.", 409);
      if (audio.results.length) await env.VOICE.delete(audio.results[0].object_key);
      return json({ removed: true });
    }

    if (path[2] === 'song' && path.length === 3 && request.method === 'POST') {
      const writer = request.headers.get('x-writer-token') || '';
      if (writer.length < 32 || calendar.mode !== 'friends' || seasonEnded(calendar)) return fail('Open your own unopened note.', 403);
      const data = await request.json().catch(() => null);
      const link = playlistLink(data?.url);
      if (typeof data?.noteId !== 'string' || typeof link !== 'string' ||
          !link.startsWith('https://voicetosong.org/music-gift/#open=')) return fail('Paste the finished Music Gift share link.');
      const saved = await db.prepare(`UPDATE notes SET playlist_url=? WHERE id=? AND calendar_id=? AND writer_token_hash=?
        AND (playlist_url IS NULL OR playlist_url=?)
        AND NOT EXISTS(SELECT 1 FROM opened_doors WHERE calendar_id=notes.calendar_id AND door=notes.door_number)`)
        .bind(link, data.noteId, id, await hash(writer), link).run();
      return saved.meta.changes ? json({ attached:true }) : fail('This note is unavailable, open or already has music.', 409);
    }

    if (path[2] === "notes" && path.length === 3 && request.method === "POST") {
      if (calendar.mode === 'story') return fail('Friends choose the story’s path here. Leave personal notes in a separate friends calendar.', 409);
      if (seasonEnded(calendar)) return fail("This calendar is now in review mode and no longer accepts notes.", 409);
      // The maker cannot fill their own doors: 24 doors arriving pre-filled would destroy the
      // daily-unwrap ritual the whole product is built on. The maker's browser keeps an owner
      // token, so this has to be enforced here, not only in the UI.
      if (await isOwner(db, calendar, ownerCredential(request))) return fail("This is your own calendar. Notes come from friends — share your link so they can fill the doors.", 403);
      const data = await request.json().catch(() => null);
      if (!data || !Number.isInteger(Number(data.door)) || Number(data.door) < 1 || Number(data.door) > calendarLength(calendar)) return fail("Choose a valid door.");
      const door = Number(data.door);
      if (typeof data.body !== "string" || !data.body.trim() || [...data.body.trim()].length > 200) return fail("Your note must be 1–200 characters.");
      if (!stickers.has(data.sticker)) return fail("Choose a sticker for your note.");
      if (typeof data.writerToken !== "string" || data.writerToken.length < 32) return fail("Refresh the page and try again.");
      const anonymous = Boolean(data.anonymous);
      const author = anonymous ? null : (typeof data.authorName === "string" ? data.authorName.trim() : "");
      if (!anonymous && (!author || author.length > 40)) return fail("Add a name up to 40 characters, or choose anonymous.");
      const promise = typeof data.promise === "string" ? data.promise.trim() : "";
      if (promise.length > 100) return fail("Your little promise must be 100 characters or less.");
      const playlistUrl = playlistLink(data.playlistUrl);
      if (playlistUrl === false) return fail("Paste a Spotify or Apple Music playlist, a BeatMaker share link or a VoiceToSong gift link.");
      const kindnessId = data.kindnessId || null;
      if (kindnessId && !kindnessOptions.some(option => option.id === kindnessId)) return fail('Choose one of the available kindness invitations.');
      const writerHash = await hash(data.writerToken);
      const existingCount = await db.prepare("SELECT COUNT(*) AS count FROM notes WHERE calendar_id = ? AND writer_token_hash = ?").bind(id, writerHash).first();
      if (existingCount.count >= 3) return fail("You have already filled three doors on this calendar.", 409);
      const occupied = await db.prepare("SELECT id FROM notes WHERE calendar_id = ? AND door_number = ?").bind(id, door).first();
      if (occupied) return fail("Someone just filled that door. Please choose another one.", 409);
      const noteId = crypto.randomUUID();
      let reward;
      try {
        const insert=db.prepare("INSERT INTO notes (id, calendar_id, door_number, sticker, body, author_name, anonymous, promise, playlist_url, writer_token_hash, created_at, kindness_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(noteId, id, door, data.sticker, data.body.trim(), author, anonymous ? 1 : 0, promise || null, playlistUrl, writerHash, new Date().toISOString(), kindnessId);
        const wrapping=await wrapStatements(db,noteId,writerHash,shopEnvironment(env),data.wrapping);
        // A wish drawn on an empty date must not count as opening a later gift.
        ({ reward } = await rewardBatch(env, request, [insert, ...wrapping, db.prepare("DELETE FROM opened_doors WHERE calendar_id=? AND door=?").bind(id, door)], 'note', id, door, writerHash));
      } catch (error) {
        if(String(error).includes('insufficient_wrapping_credit'))return fail('Not enough snowflakes or wrapping credits. Your gift has not been sent or charged.',409);
        if(String(error).includes('invalid_wrapping_selection'))return fail('Choose an available wrapping style and payment option.');
        if (String(error).includes("UNIQUE")) return fail("Someone just filled that door. Please choose another one.", 409);
        if (String(error).includes("writer_note_limit")) return fail("You have already filled three doors on this calendar.", 409);
        throw error;
      }
      return json({ id: noteId, door, ...(reward ? { reward } : {}) });
    }

    if (path[2] === "owner-session" && path.length === 3 && request.method === "POST") {
      const data = await request.json().catch(() => null);
      if (!data || typeof data.password !== "string") return fail("Enter your recovery password.");
      if (!calendar.password_hash || !calendar.password_salt) return fail("This calendar has no recovery password set.", 403);
      if (!await verifyRecoveryPassword(data.password, calendar.password_salt, calendar.password_hash)) return fail("That password did not match.", 403);
      const sessionToken = token();
      await db.prepare("INSERT INTO owner_sessions (token_hash, calendar_id, created_at) VALUES (?, ?, ?)")
        .bind(await hash(sessionToken), id, new Date().toISOString()).run();
      return json({ ownerToken: sessionToken });
    }

    if (path[2] === "recovery-password" && path.length === 3 && request.method === "POST") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Owner access required.", 403);
      const data = await request.json().catch(() => null);
      if (!data || typeof data.password !== "string" || data.password.length < 8 || data.password.length > 100) return fail("Your recovery password must be 8–100 characters.");
      const salt = token();
      await db.prepare("UPDATE calendars SET password_salt = ?, password_hash = ? WHERE id = ?")
        .bind(salt, await hashRecoveryPassword(data.password, salt), id).run();
      return json({ saved: true });
    }

    if (path[2] === "review" && path.length === 3 && request.method === "GET") {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Only the calendar owner can open the review.", 403);
      if (!seasonEnded(calendar)) return fail("Full review opens on December 25.", 409);
      const notes = await db.prepare(`SELECT n.id, n.door_number AS door, n.sticker, n.body, n.author_name, n.anonymous, n.promise, n.playlist_url, n.owner_reply, n.kindness_id, n.kindness_done, a.ready AS voice, a.seconds AS voiceSeconds,w.sku AS wrap_sku,w.scene AS wrap_scene FROM notes n LEFT JOIN note_audio a ON a.note_id=n.id ${activeWrapJoin} WHERE n.calendar_id = ? ORDER BY n.door_number`).bind(shopEnvironment(env),id).all();
      return json({ notes: notes.results.map(({ playlist_url, owner_reply, kindness_id, kindness_done, wrap_sku, wrap_scene, ...note }) => ({ ...note, wrapping:noteWrapping({wrap_sku,wrap_scene}), voice: Boolean(note.voice), kindnessId: kindness_id, kindnessDone: Boolean(kindness_done), playlistUrl: playlist_url, ownerReply: owner_reply, author: note.anonymous ? "A friend" : note.author_name, anonymous: Boolean(note.anonymous) })) });
    }

    if (request.method === "DELETE" && path.length === 2) {
      if (!(await isOwner(db, calendar, ownerCredential(request)))) return fail("Only the calendar owner can delete this calendar.", 403);
      await db.prepare('UPDATE calendars SET deleting=1 WHERE id=?').bind(id).run();
      const audio = await db.prepare('SELECT a.object_key FROM note_audio a JOIN notes n ON n.id=a.note_id WHERE n.calendar_id=?').bind(id).all();
      if (audio.results.length && env.VOICE) await env.VOICE.delete(audio.results.map(row => row.object_key));
      await db.prepare("DELETE FROM calendars WHERE id = ?").bind(id).run();
      return json({ deleted: true });
    }
  }

  if (path.length === 2 && path[0] === "notes" && request.method === "GET") {
    const writerToken = request.headers.get("x-writer-token") || "";
    if (!writerToken) return fail("Your saved author identity is needed to reread this note.", 403);
    const note = await db.prepare(`SELECT n.*, ${reciprocalFields}, n.door_number AS door, a.ready AS voice, a.seconds AS voiceSeconds,w.sku AS wrap_sku,w.scene AS wrap_scene FROM notes n LEFT JOIN note_audio a ON a.note_id=n.id ${activeWrapJoin} ${reciprocalJoins} WHERE n.id = ?`).bind(shopEnvironment(env),path[1]).first();
    if (!note || (await hash(writerToken)) !== note.writer_token_hash) return fail("This note is not linked to this browser.", 403);
    return json({ ...writerUpdates(note), id: note.id, door: note.door, sticker: note.sticker, body: note.body, author: note.anonymous ? "A friend" : note.author_name, anonymous: Boolean(note.anonymous), promise: note.promise, playlistUrl: note.playlist_url, ownerReply: note.owner_reply, kindnessId: note.kindness_id, kindnessDone: Boolean(note.kindness_done), voice: Boolean(note.voice), voiceSeconds: note.voiceSeconds, wrapping:noteWrapping(note), reaction: note.reaction, ownerConfirmed: Boolean(note.owner_confirmed), writerConfirmed: Boolean(note.writer_confirmed) });
  }

  if (path.length === 2 && path[0] === "notes" && path[1] === "report" && request.method === "POST") {
    const data = await request.json().catch(() => null);
    if (!data || typeof data.noteId !== "string" || !["unkind", "spam", "other"].includes(data.reason)) return fail("Choose a reason for your report.");
    const target = await db.prepare(`SELECT c.* FROM calendars c JOIN notes n ON c.id=n.calendar_id
      JOIN opened_doors d ON d.calendar_id=c.id AND d.door=n.door_number WHERE n.id=?`).bind(data.noteId).first();
    if (!target || !(await isOwner(db,target,ownerCredential(request)))) return fail("Only the maker can report an opened note.",403);
    const reportId = crypto.randomUUID();
    try {
      await db.prepare("INSERT INTO reports (id, note_id, reporter_hash, reason, created_at) VALUES (?, ?, 'owner', ?, ?)")
        .bind(reportId, data.noteId, data.reason, new Date().toISOString()).run();
    } catch (error) {
      if (String(error).includes("UNIQUE")) return fail("You have already reported this note.", 409);
      throw error;
    }
    return json({ reported: true, id:reportId, status:'pending' });
  }

  return fail("Not found.", 404);
}

export async function onRequest(context) {
  try {
    return await handle(context.request, context.env);
  } catch (error) {
    if (!/\/(countdown|reciprocal|return|read)\/*$/.test(new URL(context.request.url).pathname)) console.error("API request failed", error);
    return fail("Something went wrong. Please try again.", 500);
  }
}
