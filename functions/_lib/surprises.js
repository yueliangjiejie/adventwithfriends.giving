import { story, kindnessOptions } from './christmas-story.js';

export function validateWav(buffer) {
  if (buffer.byteLength < 46 || buffer.byteLength > 960044) return false;
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  const text = (at, length) => String.fromCharCode(...bytes.slice(at, at + length));
  // Only canonical, mono 16 kHz PCM produced by our recorder. Duration is derived from bytes,
  // never from a client-supplied duration or the MIME type.
  if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE' || text(12, 4) !== 'fmt ' || text(36, 4) !== 'data') return false;
  if (view.getUint32(4, true) !== buffer.byteLength - 8 || view.getUint32(16, true) !== 16 || view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== 16000 || view.getUint32(28, true) !== 32000 || view.getUint16(32, true) !== 2 || view.getUint16(34, true) !== 16 || view.getUint32(40, true) !== buffer.byteLength - 44 || (buffer.byteLength - 44) % 2) return false;
  return (buffer.byteLength - 44) / 32000;
}

async function limitedBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 960044) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes.buffer;
}

export async function surprises(request, env, path, h) {
  const { json, fail, hash, token, isOwner, ownerCredential, isUnlocked, seasonEnded, getCalendar } = h;
  const db = env.DB;
  if (path[0] === 'features' && path.length === 1 && request.method === 'GET') return json({ voice: Boolean(env.VOICE), kindness: kindnessOptions, storyPreview: { day: 1, unlocked: true, title: story[0][0], body: story[0][1], choices: story[0][2], choiceOpen: true } });

  if (path[0] === 'notes' && path.length === 3 && ['voice', 'voice-access'].includes(path[2])) {
    const note = await db.prepare('SELECT n.*, a.object_key, a.ready FROM notes n LEFT JOIN note_audio a ON a.note_id=n.id WHERE n.id=?').bind(path[1]).first();
    if (!note) return fail('This voice note could not be found.', 404);
    const calendar = await getCalendar(db, note.calendar_id);
    if (calendar.deleting) return fail('This calendar is being deleted.', 409);
    const writer = request.headers.get('x-writer-token');
    const author = Boolean(writer && await hash(writer) === note.writer_token_hash);
    const owner = await isOwner(db, calendar, ownerCredential(request));
    const opened = owner && isUnlocked(calendar, note.door_number) && await db.prepare('SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?').bind(calendar.id, note.door_number).first();

    if (path[2] === 'voice' && request.method === 'PUT') {
      if (!author) return fail('Only this note’s writer can attach a voice recording.', 403);
      if (!env.VOICE) return fail('Voice gifts are not available right now. Your text note is safe.', 503);
      if (seasonEnded(calendar) || Date.now() - Date.parse(note.created_at) > 10 * 60 * 1000 || await db.prepare('SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?').bind(calendar.id, note.door_number).first()) return fail('Voice can only be attached just after writing, before the maker opens this door.', 409);
      const buffer = await limitedBody(request);
      const seconds = buffer && validateWav(buffer);
      if (!seconds) return fail('Record up to 30 seconds using the voice recorder.', 400);
      const key = `${calendar.id}/${note.id}.wav`;
      const reserved = await db.prepare('INSERT OR IGNORE INTO note_audio(note_id,object_key,seconds,created_at) SELECT ?,?,?,? FROM calendars WHERE id=? AND deleting=0').bind(note.id, key, seconds, new Date().toISOString(), calendar.id).run();
      if (!reserved.meta.changes) return fail('A voice recording is already attached to this note.', 409);
      try {
        await env.VOICE.put(key, buffer, { httpMetadata: { contentType: 'audio/wav' } });
        const saved = await db.prepare('UPDATE note_audio SET ready=1 WHERE note_id=? AND object_key=? AND EXISTS(SELECT 1 FROM calendars WHERE id=? AND deleting=0)').bind(note.id, key, calendar.id).run();
        if (!saved.meta.changes) { await env.VOICE.delete(key); return fail('This note was removed while uploading.', 409); }
      } catch (error) {
        await db.prepare('DELETE FROM note_audio WHERE note_id=?').bind(note.id).run();
        await env.VOICE.delete(key);
        throw error;
      }
      return json({ voice: true, seconds });
    }
    if (path[2] === 'voice' && request.method === 'DELETE') {
      if (!author && !owner) return fail('Only the writer or calendar maker can remove this recording.', 403);
      if (note.object_key && env.VOICE) await env.VOICE.delete(note.object_key);
      await db.prepare('DELETE FROM note_audio WHERE note_id=?').bind(note.id).run();
      return json({ deleted: true });
    }
    if (path[2] === 'voice-access' && request.method === 'POST') {
      if (!author && !opened) return fail('This voice gift is still sealed, or belongs to another friend.', 403);
      if (!note.ready || !env.VOICE) return fail('This recording is no longer available.', 404);
      await db.prepare('DELETE FROM voice_tickets WHERE expires_at<?').bind(Date.now()).run();
      const access = token(), expiresAt = Date.now() + 5 * 60 * 1000;
      await db.prepare('INSERT INTO voice_tickets(token_hash,note_id,expires_at) VALUES (?,?,?)').bind(await hash(access), note.id, expiresAt).run();
      return json({ url: `/api/voice/${access}`, expiresAt });
    }
    return fail('Not found.', 404);
  }

  if (path[0] === 'voice' && path.length === 2 && request.method === 'GET') {
    const ticket = await db.prepare('SELECT a.object_key FROM voice_tickets t JOIN note_audio a ON a.note_id=t.note_id JOIN notes n ON n.id=a.note_id JOIN calendars c ON c.id=n.calendar_id WHERE t.token_hash=? AND t.expires_at>? AND a.ready=1 AND c.deleting=0').bind(await hash(path[1]), Date.now()).first();
    if (!ticket || !env.VOICE) return fail('This listening link expired. Open the note to listen again.', 403);
    const object = await env.VOICE.get(ticket.object_key);
    if (!object) return fail('This recording is no longer available.', 404);
    return new Response(object.body, { headers: { 'content-type': 'audio/wav', 'content-length': String(object.size), 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' } });
  }

  if (path[0] !== 'calendars' || path.length !== 3 || !['sweaters', 'story', 'kindness'].includes(path[2])) return null;
  const calendar = await getCalendar(db, path[1]);
  if (!calendar) return fail('This calendar could not be found.', 404);
  if (calendar.deleting) return fail('This calendar is being deleted.', 409);
  const owner = await isOwner(db, calendar, ownerCredential(request));
  const writer = request.headers.get('x-writer-token') || '';
  const actor = writer.length >= 32 && writer.length <= 200 ? await hash(`${calendar.id}:${writer}`) : '';

  if (path[2] === 'kindness' && request.method === 'POST') {
    if (!owner) return fail('Only the calendar maker can keep this kindness memory.', 403);
    const data = await request.json().catch(() => null);
    if (!data || typeof data.noteId !== 'string') return fail('Choose a kindness note.');
    const note = await db.prepare('SELECT door_number,kindness_id FROM notes WHERE id=? AND calendar_id=?').bind(data.noteId, calendar.id).first();
    if (!note?.kindness_id || !isUnlocked(calendar, note.door_number) || !await db.prepare('SELECT 1 FROM opened_doors WHERE calendar_id=? AND door=?').bind(calendar.id, note.door_number).first()) return fail('Open this kindness gift first.', 403);
    await db.prepare('UPDATE notes SET kindness_done=1 WHERE id=?').bind(data.noteId).run();
    return json({ kindnessDone: true });
  }

  if (path[2] === 'sweaters') {
    const poll = await db.prepare('SELECT reveal_door FROM sweater_polls WHERE calendar_id=?').bind(calendar.id).first();
    if (request.method === 'POST' && !poll) {
      if (!owner) return fail('Only the maker can start the sweater party.', 403);
      const data = await request.json().catch(() => null);
      if (!Number.isInteger(data?.revealDoor) || data.revealDoor < 1 || data.revealDoor > calendar.length || isUnlocked(calendar, data.revealDoor)) return fail('Choose a future December date for the reveal.');
      await db.prepare('INSERT OR IGNORE INTO sweater_polls(calendar_id,reveal_door) VALUES (?,?)').bind(calendar.id, data.revealDoor).run();
      return json({ enabled: true });
    }
    if (!poll) return request.method === 'GET' ? json({ enabled: false }) : fail('This sweater party has not started.', 409);
    const revealed = isUnlocked(calendar, poll.reveal_door);
    if (request.method === 'POST') {
      if (revealed) return fail('Voting is over. The sweaters have their winner!', 409);
      if (!actor) return fail('Your browser identity is needed to vote.', 403);
      const data = await request.json().catch(() => null);
      if (!['gingerbread', 'reindeer', 'tree'].includes(data?.choice)) return fail('Choose one of the three sweaters.');
      await db.prepare('INSERT INTO sweater_votes(calendar_id,actor_hash,choice) VALUES (?,?,?) ON CONFLICT(calendar_id,actor_hash) DO UPDATE SET choice=excluded.choice').bind(calendar.id, actor, data.choice).run();
    } else if (request.method !== 'GET') return fail('Not found.', 404);
    const mine = actor && await db.prepare('SELECT choice FROM sweater_votes WHERE calendar_id=? AND actor_hash=?').bind(calendar.id, actor).first();
    const rows = revealed ? (await db.prepare('SELECT choice,COUNT(*) AS votes FROM sweater_votes WHERE calendar_id=? GROUP BY choice').bind(calendar.id).all()).results : null;
    return json({ enabled: true, revealDoor: poll.reveal_door, revealed, mine: mine?.choice || null, results: rows });
  }

  if (path[2] === 'story') {
    if (calendar.mode !== 'story') return fail('This is a friends’ notes calendar. Start a separate story calendar.', 409);
    if (request.method === 'POST') {
      const data = await request.json().catch(() => null);
      if (!actor) return fail('Your browser identity is needed to choose.', 403);
      if (!Number.isInteger(data?.episode) || data.episode < 1 || data.episode > 23 || ![0, 1].includes(data.choice)) return fail('Choose a path in this chapter.');
      if (!isUnlocked(calendar, data.episode) || isUnlocked(calendar, data.episode + 1)) return fail('This chapter’s choice is closed or not yet open.', 409);
      await db.prepare('INSERT INTO story_votes(calendar_id,episode,actor_hash,choice) VALUES (?,?,?,?) ON CONFLICT(calendar_id,episode,actor_hash) DO UPDATE SET choice=excluded.choice').bind(calendar.id, data.episode, actor, data.choice).run();
    } else if (request.method !== 'GET') return fail('Not found.', 404);
    const tallies = (await db.prepare('SELECT episode,choice,COUNT(*) AS votes FROM story_votes WHERE calendar_id=? GROUP BY episode,choice').bind(calendar.id).all()).results;
    const votes = actor ? (await db.prepare('SELECT episode,choice FROM story_votes WHERE calendar_id=? AND actor_hash=?').bind(calendar.id, actor).all()).results : [];
    return json({ title: 'The Star We Made', chapters: story.map((chapter, i) => {
      if (!isUnlocked(calendar, i + 1)) return { day: i + 1, unlocked: false };
      const previous = i ? tallies.filter(row => row.episode === i) : [];
      const winner = (previous.find(row => row.choice === 1)?.votes || 0) > (previous.find(row => row.choice === 0)?.votes || 0) ? 1 : 0;
      return { day: i + 1, unlocked: true, title: chapter[0], body: chapter[1], lead: i ? story[i - 1][3][winner] : '', choices: chapter[2], choiceOpen: i < 23 && !isUnlocked(calendar, i + 2), mine: votes.find(row => row.episode === i + 1)?.choice ?? null, previousPath: i ? winner : null };
    }) });
  }
  return fail('Not found.', 404);
}
