// Read-only example ("demo") calendar fixture and simulated write paths.
//
// Isolation contract:
// - This module never receives `env` and never builds a D1 query. The only
//   mutable state is a module-scoped overlay used to simulate friend writes
//   for the lifetime of the current isolate; it can never reach the
//   calendars/notes/reports tables used by real visitors.
// - The example calendar id is fixed and reserved ('dec0de51a2b3c4d5'). Real
//   calendar routes keep returning 404 for it, which tests/demo-api.mjs asserts.
// - Response shapes mirror the real /api/calendars/[id] contract (privacy,
//   December unlock rule, promise confirmations) so the example plays exactly
//   like a real calendar, plus clearly marked `demo` extras that real
//   responses never contain.

export const DEMO_CALENDAR_ID = 'dec0de51a2b3c4d5';
export const DEMO_OWNER_TOKEN = 'demo-owner-token-example-0123456789abcdef';
export const DEMO_TIMEZONE = 'America/New_York';

const STICKERS = new Set(['🎁', '🍪', '☕', '⭐', '❤️', '🧦']);
const REACTIONS = ['❤️', '😂', null];

const writerKey = (token) => `demo-writer:${token}`;
const fixtureWriter = (n) => `demo-writer-${String(n).padStart(2, '0')}-${'f'.repeat(24)}`;

// P2-2: the example must always leave at least three doors unfilled so a visitor can
// personally walk the friend path and feel the three-notes-per-friend limit. Keep that
// many empty doors when extending this fixture.
function seedNotes() {
  return [
    { id: 'demo-note-0001', door: 3, sticker: '⭐', body: 'The cinnamon smell in your kitchen last December still makes me smile. Please make it happen again this year.', authorName: 'Noor', anonymous: false, promise: 'Cocoa together on the first snowy evening', writerToken: fixtureWriter(1), reaction: '❤️', ownerConfirmed: true, writerConfirmed: true, createdAt: '2026-12-01T09:00:00.000Z' },
    { id: 'demo-note-0002', door: 12, sticker: '🍪', body: 'You taught me that burnt cookies can still be happy cookies. Baking with you is the whole tradition now.', authorName: 'Leo', anonymous: false, promise: 'Bake grandma\'s gingerbread recipe together', writerToken: fixtureWriter(2), reaction: null, ownerConfirmed: true, writerConfirmed: false, createdAt: '2026-12-02T18:30:00.000Z' },
    { id: 'demo-note-0003', door: 18, sticker: '❤️', body: 'I picked door 18 on purpose. You will find out why when it opens.', authorName: null, anonymous: true, promise: 'A night walk to see the harbor lights', writerToken: fixtureWriter(3), reaction: null, ownerConfirmed: false, writerConfirmed: false, createdAt: '2026-12-03T08:15:00.000Z' },
  ];
}

const state = {
  notes: seedNotes(),
  opened: [3, 12],
  fortunes: [{ door: 3, fortuneIndex: 8 }, { door: 12, fortuneIndex: 19 }],
  badges: new Set(),
};

export function resetDemoState() {
  state.notes = seedNotes();
  state.opened = [3, 12];
  state.fortunes = [{ door: 3, fortuneIndex: 8 }, { door: 12, fortuneIndex: 19 }];
  state.badges = new Set();
}

// Same "today" reading as the real API, in the example maker's time zone.
function currentDate(timezone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
  return Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
}

// The example follows the real season rule: a fresh calendar for the upcoming
// Christmas, switching to next year once December 25 has passed.
export function demoYear() {
  const today = currentDate(DEMO_TIMEZONE);
  return today.month === 12 && today.day >= 25 ? today.year + 1 : today.year;
}

// The sample clock (?demoClock=1..28) lets visitors fast-forward the example
// to a December day; without it the example follows the real date.
export function demoToday(clock) {
  if (Number.isInteger(clock) && clock >= 1 && clock <= 28) return { year: demoYear(), month: 12, day: clock };
  return currentDate(DEMO_TIMEZONE);
}

function isUnlocked(today, door) {
  const year = demoYear();
  if (today.year > year) return true;
  return today.year === year && today.month === 12 && today.day >= door;
}

export function demoSeasonEnded(today) {
  const year = demoYear();
  return today.year > year || (today.year === year && today.month === 12 && today.day >= 25);
}

function collectionFor(actor) {
  const scoped = actor === 'owner' ? state.notes : state.notes.filter((note) => writerKey(note.writerToken) === actor);
  const medals = scoped.filter((note) => note.promise && note.ownerConfirmed && note.writerConfirmed).length;
  return { medals, gold: Boolean(actor) && state.badges.has(actor) };
}

function publicNote(note, door) {
  return {
    id: note.id,
    body: note.body,
    author: note.anonymous ? 'A friend' : note.authorName,
    anonymous: Boolean(note.anonymous),
    sticker: note.sticker,
    promise: note.promise,
    door,
    reaction: note.reaction,
    ownerConfirmed: Boolean(note.ownerConfirmed),
    writerConfirmed: Boolean(note.writerConfirmed),
  };
}

function reviewPoster() {
  const collection = collectionFor('owner');
  const friends = new Set(state.notes.map((note) => note.writerToken)).size;
  return {
    title: `Christmas, together — the ${demoYear()} example keepsake`,
    stamp: collection.gold ? '✦' : '❄',
    medals: collection.medals,
    gold: collection.gold,
    lines: [
      `${state.notes.length} doors filled by ${friends} ${friends === 1 ? 'friend' : 'friends'}`,
      `${collection.medals} little ${collection.medals === 1 ? 'promise' : 'promises'} confirmed by both sides`,
      'Twenty-four doors, opened one day at a time',
    ],
  };
}

// Review summary safe to embed in any response: note bodies stay out.
export function demoReviewPayload(clock) {
  return {
    sampleOnly: true,
    available: demoSeasonEnded(demoToday(clock)),
    notes: [...state.notes].sort((a, b) => a.door - b.door).map((note) => ({
      id: note.id,
      door: note.door,
      sticker: note.sticker,
      author: note.anonymous ? 'A friend' : note.authorName,
      anonymous: Boolean(note.anonymous),
      promise: note.promise,
      reaction: note.reaction,
    })),
    poster: reviewPoster(),
  };
}

// Full after-Christmas review (note bodies included) for the owner-gated
// GET /api/demo/calendar/review route once the season has ended.
export function demoOwnerReview() {
  return {
    notes: [...state.notes].sort((a, b) => a.door - b.door).map((note) => ({
      id: note.id,
      door: note.door,
      sticker: note.sticker,
      body: note.body,
      author: note.anonymous ? 'A friend' : note.authorName,
      anonymous: Boolean(note.anonymous),
      promise: note.promise,
    })),
    poster: reviewPoster(),
  };
}

export function demoCalendarView({ owner = false, writerToken = '', clock = null } = {}) {
  const today = demoToday(clock);
  const doors = Array.from({ length: 24 }, (_, index) => {
    const number = index + 1;
    const note = state.notes.find((item) => item.door === number);
    const unlocked = isUnlocked(today, number);
    const mine = Boolean(note && writerToken && note.writerToken === writerToken);
    return {
      number,
      filled: Boolean(note),
      unlocked,
      author: note ? (note.anonymous ? 'A friend' : note.authorName) : '',
      sticker: (note && note.sticker) || '',
      mine,
      note: note && ((owner && unlocked) || mine) ? publicNote(note, number) : null,
    };
  });
  const actor = owner ? 'owner' : writerToken ? writerKey(writerToken) : '';
  return {
    id: DEMO_CALENDAR_ID,
    ownerName: 'Mia (example maker)',
    theme: 'gingerbread',
    year: demoYear(),
    timezone: DEMO_TIMEZONE,
    owner,
    review: demoSeasonEnded(today),
    doors,
    opened: state.opened.filter((door) => isUnlocked(today, door)),
    filledCount: state.notes.length,
    friendCount: new Set(state.notes.map((note) => note.writerToken)).size,
    appearance: { goldCalendar: false },
    collection: collectionFor(actor),
    fortunes: owner ? state.fortunes.filter((item) => isUnlocked(today, item.door)) : [],
    // Demo-only extras. Real calendar responses never carry these fields.
    demo: true,
    // P3-3: tell players plainly that example notes are temporary — the in-memory overlay
    // resets when this isolate is recycled, and nothing here is persisted anywhere.
    demoNotice: 'Example calendar with sample friends. Simulated actions stay in memory and never reach real calendars, and example notes are not stored long-term.',
    demoClock: today,
    demoReview: demoReviewPayload(clock),
  };
}

// Simulated write path: validates like the real API, mutates only the
// in-memory overlay above, and never touches a database.
export function demoWrite(action, data, { owner = false, writerToken = '', clock = null } = {}) {
  const today = demoToday(clock);
  const unlocked = (door) => isUnlocked(today, door);
  const fail = (error, status) => ({ status, body: { error, demo: true } });
  const ok = (body) => ({ status: 200, body: { ...body, demo: true } });

  if (action === 'open') {
    if (!owner) return fail('Owner access required.', 403);
    const door = data && data.door;
    if (!Number.isInteger(door) || door < 1 || door > 24 || !unlocked(door)) return fail('This door is still locked.', 409);
    if (!state.opened.includes(door)) state.opened.push(door);
    return ok({ opened: true });
  }

  if (action === 'notes') {
    if (demoSeasonEnded(today)) return fail('This calendar is now in review mode and no longer accepts notes.', 409);
    if (owner) return fail('This is your own calendar. Notes come from friends — share your link so they can fill the doors.', 403);
    if (typeof writerToken !== 'string' || writerToken.length < 32) return fail('Refresh the page and try again.', 400);
    const door = Number(data && data.door);
    if (!Number.isInteger(door) || door < 1 || door > 24) return fail('Choose a valid door.', 400);
    const body = typeof (data && data.body) === 'string' ? data.body : '';
    if (!body.trim() || [...body.trim()].length > 200) return fail('Your note must be 1–200 characters.', 400);
    if (!STICKERS.has(data && data.sticker)) return fail('Choose a sticker for your note.', 400);
    const anonymous = Boolean(data && data.anonymous);
    const authorName = anonymous ? null : typeof (data && data.authorName) === 'string' ? data.authorName.trim() : '';
    if (!anonymous && (!authorName || authorName.length > 40)) return fail('Add a name up to 40 characters, or choose anonymous.', 400);
    const promise = typeof (data && data.promise) === 'string' ? data.promise.trim() : '';
    if (promise.length > 100) return fail('Your little promise must be 100 characters or less.', 400);
    if (state.notes.filter((note) => note.writerToken === writerToken).length >= 3) return fail('You have already filled three doors on this calendar.', 409);
    if (state.notes.some((note) => note.door === door)) return fail('Someone just filled that door. Please choose another one.', 409);
    const note = {
      id: `demo-note-${crypto.randomUUID()}`,
      door,
      sticker: data.sticker,
      body: body.trim(),
      authorName,
      anonymous,
      promise: promise || null,
      writerToken,
      reaction: null,
      ownerConfirmed: false,
      writerConfirmed: false,
      createdAt: new Date().toISOString(),
    };
    state.notes.push(note);
    return ok({ id: note.id, door });
  }

  if (action === 'reaction') {
    if (!owner) return fail('Owner access required.', 403);
    if (!REACTIONS.includes(data && data.reaction)) return fail('Choose a reaction.', 400);
    const note = state.notes.find((item) => item.id === data.noteId);
    if (!note || !state.opened.includes(note.door) || !unlocked(note.door)) return fail('Open this note first.', 403);
    note.reaction = data.reaction;
    return ok({ reaction: note.reaction });
  }

  if (action === 'promise-confirm') {
    if (!data || !['owner', 'writer'].includes(data.role) || typeof data.noteId !== 'string') return fail('Choose your side of this promise.', 400);
    const note = state.notes.find((item) => item.id === data.noteId);
    if (!note || !note.promise || !unlocked(note.door)) return fail('This promise is not ready yet.', 409);
    const asWriter = !owner && writerToken && note.writerToken === writerToken;
    if (data.role === 'owner' ? !owner : !asWriter) return fail('Only the two people in this promise can confirm their own side.', 403);
    if (!state.opened.includes(note.door)) return fail('The calendar maker needs to open this door first.', 409);
    if (data.role === 'owner') note.ownerConfirmed = true; else note.writerConfirmed = true;
    return ok({
      ownerConfirmed: Boolean(note.ownerConfirmed),
      writerConfirmed: Boolean(note.writerConfirmed),
      collection: collectionFor(owner ? 'owner' : writerKey(writerToken)),
    });
  }

  if (action === 'craft-badge') {
    const actor = owner ? 'owner' : writerToken ? writerKey(writerToken) : '';
    if (!actor) return fail('Open your calendar or your own note to collect a badge.', 403);
    if (collectionFor(actor).medals < 3) return fail('Complete three shared promises to craft your gold badge.', 409);
    state.badges.add(actor);
    return ok(collectionFor(actor));
  }

  if (action === 'fortune') {
    if (!owner) return fail('Only the maker can draw this calendar\'s Christmas wishes.', 403);
    const door = data && data.door;
    if (!Number.isInteger(door) || door < 1 || door > 24 || !unlocked(door)) return fail('This Christmas wish is still waiting for its day.', 409);
    if (!state.opened.includes(door)) return fail('Open this door before drawing its Christmas wish.', 409);
    if (!state.fortunes.some((item) => item.door === door)) state.fortunes.push({ door, fortuneIndex: (door * 5 + 3) % 24 });
    const saved = state.fortunes.find((item) => item.door === door);
    return ok({ door: saved.door, fortuneIndex: saved.fortuneIndex });
  }

  return fail('Not found.', 404);
}
