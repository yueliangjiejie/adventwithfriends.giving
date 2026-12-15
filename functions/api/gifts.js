import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { playlistLink } from '../../public/playlist-link.js';
import { validateWav } from '../_lib/surprises.js';
import { deluxeScenes, shopEnvironment, shopItems, walletHash } from '../_lib/wrapping.js';

const maxBytes = 1_300_000; // A 30-second WAV in base64, plus the note and music link.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hash = value => createHash('sha256').update(value).digest('hex');
const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' }
});
const fail = (error, status = 400) => reply({ error }, status);
const missing = () => fail('This gift is unavailable or has been withdrawn.', 404);

const paid = `g.active=1 AND o.status='paid' AND o.refunded_cents=0
  AND o.actor_hash=g.actor_hash AND o.environment=g.environment AND o.sku=g.sku`;
const available = `FROM shop_grants g JOIN shop_orders o ON o.id=g.order_id
  WHERE g.actor_hash=? AND g.environment=? AND g.sku=? AND ${paid}
  AND g.units>COALESCE((SELECT SUM(s.units) FROM shop_spends s WHERE s.order_id=g.order_id),0)
  ORDER BY g.rowid LIMIT 1`;

function findGift(db, key, environment) {
  return db.prepare(`SELECT d.content,d.content_hash,d.voice_key,g.actor_hash,(${paid}) AS active
    FROM direct_gifts d JOIN shop_grants g ON g.order_id=d.order_id JOIN shop_orders o ON o.id=g.order_id
    WHERE d.id_hash=? AND g.environment=?`).bind(key, environment).first();
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); return undefined; }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { return null; }
}

function decodeVoice(voice) {
  if (voice.type !== 'audio/wav' || typeof voice.data !== 'string') return null;
  const bytes = Buffer.from(voice.data, 'base64');
  if (bytes.toString('base64') !== voice.data) return null;
  const wav = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return validateWav(wav) ? wav : null;
}

async function send(request, env, actor, environment) {
  const data = await readBody(request);
  if (data === undefined) return fail('This gift is too large.', 413);
  if (typeof data?.id !== 'string' || !uuid.test(data.id)) return fail('Please start a new gift.');
  const { id, sku, voice } = data;
  const text = value => typeof value === 'string' ? value.trim() : '';
  const to = text(data.to), from = text(data.from), body = text(data.body);
  if (!to || !from || [...to].length > 40 || [...from].length > 40) return fail('Add two names of up to 40 characters each.');
  if (!body || [...body].length > 200) return fail('Your note must be 1–200 characters.');
  const playlistUrl = playlistLink(data.playlistUrl);
  if (playlistUrl === false) return fail('Use a Spotify or Apple Music playlist, a BeatMaker share link or a VoiceToSong gift link.');
  if (!shopItems.some(item => item.scope === 'one_note' && item.id === sku)) return fail('Choose a wrapping style for one gift.');
  const scene = data.scene === '' ? null : data.scene ?? null;
  if (sku === 'wrap_deluxe' ? !deluxeScenes.includes(scene) : scene !== null) return fail('Choose a valid scene for this wrapping style.');
  const wav = voice == null ? null : decodeVoice(voice);
  if (voice != null && !wav) return fail('Use the voice recorder for up to 30 seconds.');

  const db = env.DB, key = hash(`${environment}:${id}`);
  const content = JSON.stringify({ to, from, body, playlistUrl, sku, scene });
  const fingerprint = hash(content + (voice?.data ?? ''));
  const replay = row => {
    if (!row) return fail('You need one unused credit for this wrapping style.', 409);
    if (row.actor_hash !== actor || row.content_hash !== fingerprint) return fail('This gift link has already been used. Start a new gift.', 409);
    return reply({ id });
  };
  const existing = await findGift(db, key, environment);
  if (existing) return replay(existing);

  // Never overwrite a winning request's audio. Only upload after a credit check,
  // then recheck the grant atomically as part of the INSERT below.
  const voiceKey = wav ? `direct/${crypto.randomUUID()}.wav` : null;
  if (wav) {
    if (!env.VOICE) return fail('Voice gifts are temporarily unavailable.', 503);
    if (!await db.prepare(`SELECT 1 ${available}`).bind(actor, environment, sku).first()) {
      return replay(await findGift(db, key, environment));
    }
  }
  let failure;
  try {
    if (wav) await env.VOICE.put(voiceKey, wav, { httpMetadata: { contentType: 'audio/wav' } });
    const saved = await db.prepare(`INSERT INTO direct_gifts(id_hash,order_id,content,content_hash,voice_key)
      SELECT ?,g.order_id,?,?,? ${available} ON CONFLICT(id_hash) DO NOTHING RETURNING id_hash`)
      .bind(key, content, fingerprint, voiceKey, actor, environment, sku).first();
    if (saved) return reply({ id });
  } catch (error) { failure = error; }

  // A concurrent retry or a lost D1 response may mean the gift already exists.
  const winner = await findGift(db, key, environment);
  if (voiceKey && winner?.voice_key !== voiceKey) await env.VOICE.delete(voiceKey);
  if (!winner && failure && !String(failure).includes('insufficient_wrapping_credit')) throw failure;
  return replay(winner);
}

export async function onRequest({ request, env }) {
  try {
    const { method, headers } = request;
    if (!['GET', 'POST', 'DELETE'].includes(method)) return fail('Method not allowed.', 405);
    if ((method !== 'GET' || headers.has('origin')) && headers.get('origin') !== new URL(request.url).origin) {
      return fail('Open this gift on the original website.', 403);
    }
    if (!['test', 'prod', 'live'].includes(env.WAFFO_ENVIRONMENT)) return fail('Gifts are temporarily unavailable.', 503);
    const environment = shopEnvironment(env);
    const actor = method === 'GET' ? null : await walletHash(request);
    if (method !== 'GET' && !actor) return fail('Open your saved wallet in this browser.', 403);
    if (method === 'POST') return await send(request, env, actor, environment);

    const id = headers.get('x-gift-id');
    if (!uuid.test(id)) return missing();
    const key = hash(`${environment}:${id}`);
    const row = await findGift(env.DB, key, environment);
    if (!row) return missing();
    if (method === 'DELETE') {
      if (row.actor_hash !== actor) return fail('Only the sender can withdraw this gift.', 403);
      // Revoke the link first. Retain the private object key until R2 confirms
      // deletion so a retry can finish cleanup after a storage outage.
      await env.DB.prepare('UPDATE direct_gifts SET content=NULL,content_hash=NULL WHERE id_hash=?').bind(key).run();
      if (row.voice_key) {
        await env.VOICE.delete(row.voice_key);
        await env.DB.prepare('UPDATE direct_gifts SET voice_key=NULL WHERE id_hash=?').bind(key).run();
      }
      return reply({ deleted: true });
    }
    if (!row.content) return missing();
    const gift = JSON.parse(row.content);
    if (!row.active) { gift.sku = null; gift.scene = null; }
    if (row.voice_key) {
      const audio = await env.VOICE.get(row.voice_key);
      const wav = await audio.arrayBuffer();
      gift.voice = { data: Buffer.from(wav).toString('base64'), type: 'audio/wav', seconds: validateWav(wav) };
    }
    return reply({ id, ...gift });
  } catch {
    return fail('We could not finish this request. Please try again.', 503);
  }
}
