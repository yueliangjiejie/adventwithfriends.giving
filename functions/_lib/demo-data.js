// Fixed fixture backing the public demo calendar (/demo). Isolation contract:
// this module never receives env or D1 — reads serve the fixture and POST
// actions mutate an in-memory clone only, so demo traffic can never create or
// change a real row. Real calendar ids are 16 hex characters derived from
// uuid v4, so the non-hex demo id below can never collide with a real one.
const STICKERS = new Set(['🎁', '🍪', '☕', '⭐', '❤️', '🧦']);
const DEMO_ID = 'demo-advent-example';
// The demo clock is pinned to December 12: doors 1–12 are past days that unlock at
// once (doors 1–8 ship pre-opened; the sample notes at 9 and 12 wait for the maker's
// unwrap step), doors 13–24 stay sealed until their day, and the keepsake review
// ships as a labelled preview so the whole walkthrough stays deterministic all year.
const DEMO_DAY = 12;

function demoYear() {
  try {
    const values = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const year = Number(values.year);
    return values.month === '12' && Number(values.day) >= 25 ? year + 1 : year;
  } catch { return new Date().getUTCFullYear(); }
}

const fixtureNotes = [
  { door: 1, writerToken: 'demo-writer-mia-000000000000000000000000', sticker: '⭐', body: 'The tree lighting last year — my gloves froze and I did not notice until we were walking home laughing.', authorName: 'Mia', anonymous: false, promise: 'Cocoa after the tree lighting', playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV', reaction: '❤️', ownerReply: null, ownerConfirmed: true, writerConfirmed: true },
  { door: 3, writerToken: 'demo-writer-zhou-00000000000000000000000', sticker: '🍪', body: 'You taught me to wrap dumplings at the winter market. Mine still come out crooked, but tastier every year.', authorName: 'Zhou', anonymous: false, promise: 'Dumpling folding rematch', playlistUrl: null, reaction: null, ownerReply: 'Bring your appetite — I will bring the flour!', ownerConfirmed: true, writerConfirmed: false },
  { door: 5, writerToken: 'demo-writer-mia-000000000000000000000000', sticker: '☕', body: 'Someone in your book club still talks about that snowy hike. Bring the thermos back this winter.', authorName: null, anonymous: true, promise: null, playlistUrl: null, reaction: null, ownerReply: null, ownerConfirmed: false, writerConfirmed: false },
  { door: 7, writerToken: 'demo-writer-priya-000000000000000000000', sticker: '☕', body: 'The morning we waited for the late bus and shared one thermos of chai. The warmest wait I can remember.', authorName: 'Priya', anonymous: false, promise: 'Chai from that thermos on the first snowy morning', playlistUrl: null, reaction: null, ownerReply: null, ownerConfirmed: true, writerConfirmed: false },
  { door: 9, writerToken: 'demo-writer-mia-000000000000000000000000', sticker: '🧦', body: 'Our terrible secret sweater exchange. The reindeer with six legs still wins, and it is not close.', authorName: 'Mia', anonymous: false, promise: null, playlistUrl: null, reaction: '😂', ownerReply: null, ownerConfirmed: false, writerConfirmed: false },
  { door: 12, writerToken: 'demo-writer-theo-0000000000000000000000', sticker: '🎁', body: 'You drove everyone home when the storm closed the road. Nobody said a proper thank you, so here it is.', authorName: 'Theo', anonymous: false, promise: 'A thank-you dinner in January', playlistUrl: null, reaction: null, ownerReply: null, ownerConfirmed: false, writerConfirmed: false },
  { door: 17, writerToken: 'demo-writer-zhou-00000000000000000000000', sticker: '🎁', body: 'Saved the funniest story from our trip for the middle of December. Worth the wait, I promise.', authorName: 'Zhou', anonymous: false, promise: null, playlistUrl: null, reaction: null, ownerReply: null, ownerConfirmed: false, writerConfirmed: false },
  { door: 21, writerToken: 'demo-writer-sam-00000000000000000000000', sticker: '❤️', body: 'From someone who is quietly glad you moved to this town. The street is warmer with your lights in it.', authorName: null, anonymous: true, promise: null, playlistUrl: null, reaction: null, ownerReply: null, ownerConfirmed: false, writerConfirmed: false },
];
const fixtureFortunes = [{ door: 1, fortuneIndex: 18 }, { door: 3, fortuneIndex: 4 }];

let memory = null;
const clone = value => JSON.parse(JSON.stringify(value));
const state = () => {
  // Playthrough report (B5 dependency): pre-open only doors 1-8, so the preset notes at
  // doors 9 and 12 stay wrapped for the maker's by-day unwrap step (JUST UNWRAPPED),
  // while doors 1-8 keep readable samples and empty past days for the friend fill step.
  if (!memory) memory = { notes: clone(fixtureNotes), opened: Array.from({ length: 8 }, (_, index) => index + 1), fortunes: clone(fixtureFortunes), gold: false };
  return memory;
};
const unlocked = door => door >= 1 && door <= DEMO_DAY;
const medalCount = s => s.notes.filter(note => note.promise && note.ownerConfirmed && note.writerConfirmed).length;
const demoNoteId = note => `demo-note-${note.door}`;

function publicNote(note) {
  return { id: demoNoteId(note), door: note.door, body: note.body, author: note.anonymous ? 'A friend' : note.authorName, anonymous: Boolean(note.anonymous), sticker: note.sticker, promise: note.promise || null, playlistUrl: note.playlistUrl || null, ownerReply: note.ownerReply || null, reaction: note.reaction || null, kindnessId: null, kindnessDone: false, voice: false, voiceSeconds: null, wrapping: null, ownerConfirmed: Boolean(note.ownerConfirmed), writerConfirmed: Boolean(note.writerConfirmed) };
}

function playlistLink(value) {
  if (!value) return null;
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    const spotify = url.hostname === 'open.spotify.com' && /^\/playlist\/[a-zA-Z0-9]+\/?$/.test(url.pathname);
    const apple = url.hostname === 'music.apple.com' && /^\/[a-z]{2}\/playlist\/[^/]+\/pl\.[a-zA-Z0-9.-]+\/?$/.test(url.pathname);
    return spotify || apple ? `${url.origin}${url.pathname}` : false;
  } catch { return false; }
}

export function demoView(writerToken = '') {
  const s = state();
  const byDoor = new Map(s.notes.map(note => [note.door, note]));
  const doors = Array.from({ length: 24 }, (_, index) => {
    const number = index + 1;
    const note = byDoor.get(number);
    const open = unlocked(number);
    return { number, filled: Boolean(note), unlocked: open, opened: s.opened.includes(number), author: note ? (note.anonymous ? 'A friend' : note.authorName) : '', sticker: note ? note.sticker : '', mine: Boolean(note && writerToken && note.writerToken === writerToken), wrapping: null, note: note && open ? publicNote(note) : null };
  });
  return {
    id: DEMO_ID,
    demo: true,
    ownerName: 'Lin (demo)',
    theme: 'gingerbread',
    mode: 'friends',
    year: demoYear(),
    timezone: 'America/New_York',
    owner: true,
    recoveryAvailable: false,
    appearance: { goldCalendar: false },
    doors,
    filledCount: s.notes.length,
    friendCount: new Set(s.notes.map(note => note.writerToken)).size,
    opened: [...s.opened].sort((a, b) => a - b),
    collection: { medals: medalCount(s), gold: s.gold },
    fortunes: clone(s.fortunes),
    myFilledCount: writerToken ? s.notes.filter(note => note.writerToken === writerToken).length : 0,
    // Unlike the real API's boolean review flag, the demo always ships its
    // keepsake data; open:false preserves the after-December-25 semantics.
    review: { open: false, opensOn: 'December 25', notes: s.notes.slice().sort((a, b) => a.door - b.door).map(publicNote) },
  };
}

// Simulated writes: same validation spirit as the real API, but every mutation
// lands in the in-memory fixture state and nothing is ever persisted.
export function applyDemoAction(path, data) {
  const fail = (error, status = 400) => ({ status, body: { error } });
  if (path.length !== 1) return fail('Not found.', 404);
  const action = path[0];
  if (action === 'reset') { memory = null; return { status: 200, body: { reset: true } }; }
  const s = state();
  const note = data && typeof data.noteId === 'string' ? s.notes.find(item => demoNoteId(item) === data.noteId) : null;
  const openedNote = item => unlocked(item.door) && s.opened.includes(item.door);
  if (action === 'open') {
    if (!data || !Number.isInteger(data.door) || data.door < 1 || data.door > 24) return fail('Choose a valid door.');
    if (!unlocked(data.door)) return fail('This door is still locked. In the demo, days unlock one by one from December 1 to 12.', 409);
    if (!s.opened.includes(data.door)) s.opened.push(data.door);
    return { status: 200, body: { opened: true } };
  }
  if (action === 'notes') {
    if (!data) return fail('Please send valid form data.');
    const door = Number(data.door);
    if (!Number.isInteger(door) || door < 1 || door > 24) return fail('Choose a valid door.');
    if (typeof data.body !== 'string' || !data.body.trim() || [...data.body.trim()].length > 200) return fail('Your note must be 1–200 characters.');
    if (!STICKERS.has(data.sticker)) return fail('Choose a sticker for your note.');
    if (typeof data.writerToken !== 'string' || data.writerToken.length < 32) return fail('Refresh the page and try again.');
    const anonymous = Boolean(data.anonymous);
    const author = anonymous ? null : (typeof data.authorName === 'string' ? data.authorName.trim() : '');
    if (!anonymous && (!author || author.length > 40)) return fail('Add a name up to 40 characters, or choose anonymous.');
    const promise = typeof data.promise === 'string' ? data.promise.trim() : '';
    if (promise.length > 100) return fail('Your little promise must be 100 characters or less.');
    const playlistUrl = playlistLink(data.playlistUrl);
    if (playlistUrl === false) return fail('Paste a Spotify or Apple Music playlist link.');
    if (s.notes.filter(item => item.writerToken === data.writerToken).length >= 3) return fail('You have already filled three doors on this calendar.', 409);
    if (s.notes.some(item => item.door === door)) return fail('Someone just filled that door. Please choose another one.', 409);
    s.notes.push({ door, writerToken: data.writerToken, sticker: data.sticker, body: data.body.trim(), authorName: author, anonymous, promise: promise || null, playlistUrl: playlistUrl || null, reaction: null, ownerReply: null, ownerConfirmed: false, writerConfirmed: false });
    return { status: 200, body: { id: demoNoteId({ door }), door } };
  }
  if (action === 'reaction') {
    if (!note || !openedNote(note)) return fail('Open this note first.', 403);
    if (!['❤️', '😂', null].includes(data.reaction)) return fail('Choose a reaction.');
    note.reaction = data.reaction;
    return { status: 200, body: { reaction: data.reaction } };
  }
  if (action === 'reply') {
    if (!note || !openedNote(note)) return fail('Open this note before replying.', 403);
    if (typeof data.reply !== 'string') return fail('Write a reply to this note.');
    const reply = data.reply.trim();
    if (!reply || [...reply].length > 120) return fail('Your reply must be 1–120 characters.');
    note.ownerReply = reply;
    return { status: 200, body: { ownerReply: reply } };
  }
  if (action === 'promise-confirm') {
    if (!note || !note.promise || !unlocked(note.door)) return fail('This promise is not ready yet.', 409);
    if (!s.opened.includes(note.door)) return fail('The calendar maker needs to open this door first.', 409);
    if (!['owner', 'writer'].includes(data.role)) return fail('Choose your side of this promise.');
    if (data.role === 'owner') note.ownerConfirmed = true; else note.writerConfirmed = true;
    return { status: 200, body: { ownerConfirmed: Boolean(note.ownerConfirmed), writerConfirmed: Boolean(note.writerConfirmed), collection: { medals: medalCount(s), gold: s.gold } } };
  }
  if (action === 'craft-badge') {
    const medals = medalCount(s);
    if (medals < 3) return fail('Complete three shared promises to craft your gold badge.', 409);
    s.gold = true;
    return { status: 200, body: { medals, gold: true } };
  }
  if (action === 'fortune') {
    const door = data && data.door;
    if (!Number.isInteger(door) || door < 1 || door > 24 || !unlocked(door)) return fail('This Christmas wish is still waiting for its day.', 409);
    if (!s.opened.includes(door)) return fail('Open this door before drawing its Christmas wish.', 409);
    let draw = s.fortunes.find(item => item.door === door);
    if (!draw) { draw = { door, fortuneIndex: crypto.getRandomValues(new Uint32Array(1))[0] % 24 }; s.fortunes.push(draw); }
    return { status: 200, body: { door: draw.door, fortuneIndex: draw.fortuneIndex } };
  }
  return fail('Not found.', 404);
}

export function demoJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-demo-calendar': 'fixture-memory', 'x-robots-tag': 'noindex, nofollow' } });
}

// Serves the documented /api/demo-calendar contract as well as /api/demo and
// /api/demo/*, so whichever Pages route file imports this handler the
// behaviour, headers and isolation are identical. Reads only ever serve the
// fixture; POST actions are simulated in memory (see applyDemoAction).
export async function demoRoute(request) {
  const url = new URL(request.url);
  const rest = url.pathname.replace(/^\/api\/(?:demo-calendar|demo)\/?/, '').split('/').filter(Boolean);
  if (request.method === 'GET') {
    if (rest.length === 0 || (rest.length === 1 && rest[0] === 'calendar')) return demoJson(demoView(request.headers.get('x-writer-token') || ''));
    return demoJson({ error: 'Not found.' }, 404);
  }
  if (request.method === 'POST') {
    if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return demoJson({ error: 'Please submit from this calendar website.' }, 403);
    if (Number(request.headers.get('content-length')) > 8192) return demoJson({ error: 'This request is too large.', 413 });
    const result = applyDemoAction(rest, await request.json().catch(() => null));
    return demoJson(result.body, result.status);
  }
  return demoJson({ error: 'The demo calendar is read-only; use its simulated POST actions.' }, 405);
}
