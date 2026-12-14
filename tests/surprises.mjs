import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const base = process.env.TEST_URL || 'http://localhost:8788';
const local = ['localhost', '127.0.0.1'].includes(new URL(base).hostname);
const key = () => randomBytes(32).toString('hex');
const owner = key(), author = key(), stranger = key(), ids = [];
const now = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map(p => [p.type, Number(p.value)]));
async function call(path, { method = 'GET', data, token, writer, status = 200, bytes } = {}) {
  const headers = { 'content-type': bytes ? 'audio/wav' : 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (writer) headers['x-writer-token'] = writer;
  const response = await fetch(`${base}/api/${path}`, { method, headers, body: bytes || (data ? JSON.stringify(data) : undefined) });
  const result = await response.json(); assert.equal(response.status, status, `${path}: ${JSON.stringify(result)}`); return result;
}
function wav(seconds) {
  const buffer = Buffer.alloc(44 + Math.round(seconds * 32000));
  buffer.write('RIFF'); buffer.writeUInt32LE(buffer.length - 8, 4); buffer.write('WAVEfmt ', 8); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(16000, 24); buffer.writeUInt32LE(32000, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34); buffer.write('data', 36); buffer.writeUInt32LE(buffer.length - 44, 40); return buffer;
}
function sql(command) {
  execFileSync(process.execPath, [process.env.WRANGLER_BIN, 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'pipe', env: { ...process.env, WRANGLER_LOG_PATH: '/private/tmp/advent-test-wrangler.log' } });
}
async function create(mode = 'friends') {
  const made = await call('calendars', { method: 'POST', data: { ownerName: 'Surprise acceptance', theme: 'snowy', year: now.month === 12 && now.day >= 25 ? now.year + 1 : now.year, timezone: 'America/New_York', ownerToken: owner, mode } }); ids.push(made.id); return made.id;
}
try {
  assert((await call('features')).voice, 'R2 binding must be available');
  const id = await create(), c = `calendars/${id}`;
  const makeNote = (door, kindnessId = 'feeding-america') => call(`${c}/notes`, { method: 'POST', data: { door, body: 'A voice and a little good together', authorName: 'A friend', sticker: '🎁', writerToken: author, kindnessId, playlistUrl: 'https://music.apple.com/us/playlist/christmas/pl.12345' } });
  await call(`${c}/notes`, { method: 'POST', data: { door: 4, body: 'test', authorName: 'test', sticker: '🎁', writerToken: author, kindnessId: 'https://evil.example' }, status: 400 });
  const first = await makeNote(1), future = await makeNote(24);
  await call(`notes/${first.id}/voice`, { method: 'PUT', writer: stranger, bytes: wav(1), status: 403 });
  await call(`notes/${first.id}/voice`, { method: 'PUT', writer: author, bytes: Buffer.from('<script>bad</script>'), status: 400 });
  await call(`notes/${first.id}/voice`, { method: 'PUT', writer: author, bytes: wav(31), status: 413 });
  await call(`notes/${first.id}/voice`, { method: 'PUT', writer: author, bytes: wav(30) });
  await call(`notes/${first.id}/voice`, { method: 'PUT', writer: author, bytes: wav(1), status: 409 });
  await call(`notes/${future.id}/voice`, { method: 'PUT', writer: author, bytes: wav(1) });
  const publicView = await call(c); assert(publicView.doors.every(d => d.note === null));
  assert(!JSON.stringify(publicView).includes('feeding-america')); assert(!JSON.stringify(publicView).includes('music.apple'));
  await call(`notes/${future.id}/voice-access`, { method: 'POST', token: owner, status: 403 });
  await call(`notes/${first.id}/voice-access`, { method: 'POST', writer: stranger, status: 403 });
  const ownAccess = await call(`notes/${future.id}/voice-access`, { method: 'POST', writer: author });
  assert((await fetch(new URL(ownAccess.url, base))).ok);
  await call(`${c}/kindness`, { method: 'POST', token: owner, data: { noteId: first.id }, status: 403 });
  await call(`${c}/open`, { method: 'POST', token: owner, data: { door: 1 } });
  const access = await call(`notes/${first.id}/voice-access`, { method: 'POST', token: owner });
  const audio = await fetch(new URL(access.url, base)); assert.equal(audio.headers.get('content-type'), 'audio/wav'); assert(audio.headers.get('cache-control').includes('no-store')); assert.equal((await audio.arrayBuffer()).byteLength, wav(30).length);
  assert.equal((await call(`notes/${first.id}`, { writer: author })).voice, true);
  await call(`${c}/kindness`, { method: 'POST', token: owner, data: { noteId: first.id } });
  assert((await call(c, { writer: author })).doors[0].note.kindnessDone);
  await call('notes/report', { method: 'POST', token: owner, data: { noteId: first.id, reporterToken: stranger, reason: 'unkind' } });
  await call(`notes/${first.id}/voice`, { method: 'DELETE', writer: stranger, status: 403 });
  await call(`notes/${first.id}/voice`, { method: 'DELETE', token: owner });
  assert.equal((await fetch(new URL(access.url, base))).status, 403, 'deletion must revoke old tickets');
  await call(`${c}/sweaters`, { method: 'POST', data: { revealDoor: 24 }, status: 403 });
  await call(`${c}/sweaters`, { method: 'POST', token: owner, data: { revealDoor: 24 } });
  assert.equal((await call(`${c}/sweaters`)).results, null);
  await call(`${c}/sweaters`, { method: 'POST', writer: author, data: { choice: 'reindeer' } });
  await call(`${c}/sweaters`, { method: 'POST', writer: author, data: { choice: 'tree' } });
  assert.equal((await call(`${c}/sweaters`, { writer: author })).mine, 'tree');
  assert.equal((await call(`${c}/sweaters`, { writer: stranger })).mine, null);
  const sid = await create('story'), sc = `calendars/${sid}`;
  await call(`${sc}/notes`, { method: 'POST', data: { door: 1 }, status: 409 });
  const chapters = (await call(`${sc}/story`, { writer: author })).chapters;
  assert.equal(chapters.length, 24); assert(chapters[0].body); assert.equal(chapters[23].unlocked, false); assert(!('title' in chapters[23]) && !('body' in chapters[23]));
  await call(`${sc}/story`, { method: 'POST', writer: author, data: { episode: 24, choice: 0 }, status: 400 });
  await call(`${sc}/story`, { method: 'POST', writer: author, data: { episode: 23, choice: 0 }, status: 409 });
  await call(`${sc}/story`, { method: 'POST', writer: author, data: { episode: now.day, choice: 1 } });
  assert.equal((await call(`${sc}/story`, { writer: author })).chapters[now.day - 1].mine, 1);
  if (local && process.env.WRANGLER_BIN) {
    sql(`UPDATE voice_tickets SET expires_at=0; UPDATE calendars SET calendar_year=${now.year - 1} WHERE id IN ('${id}','${sid}')`);
    assert.equal((await fetch(new URL(ownAccess.url, base))).status, 403, 'expired tickets must fail');
    const results = await call(`${c}/sweaters`); assert(results.revealed); assert.equal(results.results.reduce((sum, row) => sum + row.votes, 0), 1, 'changed vote must not add another vote');
    await call(`${c}/sweaters`, { method: 'POST', writer: author, data: { choice: 'gingerbread' }, status: 409 });
    const all = (await call(`${sc}/story`)).chapters; assert(all.every(chapter => chapter.unlocked && chapter.body)); assert.equal(all[now.day].previousPath, 1); assert(all[now.day].lead);
    await call(`${sc}/story`, { method: 'POST', writer: author, data: { episode: now.day, choice: 0 }, status: 409 });
    sql(`UPDATE calendars SET deleting=1 WHERE id='${id}'`);
    await call(c, { status: 409 });
    await call(`notes/${future.id}/voice`, { method: 'PUT', writer: author, bytes: wav(1), status: 409 });
    await call(`notes/${future.id}/voice-access`, { method: 'POST', writer: author, status: 409 });
  }
  console.log('PASS: canonical 30-second audio limit, R2 upload, sealed audio/playlist/kindness, private expiring playback, reports/deletion, one-browser sweater voting with sealed results, 24 story chapters with next-day group choice and closed voting.');
} finally { for (const id of ids) await call(`calendars/${id}`, { method: 'DELETE', token: owner }); }
