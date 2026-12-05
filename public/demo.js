// Example ("demo") calendar player for /demo — clearly marked EXAMPLE/示例.
//
// Isolation contract: this page talks ONLY to /api/demo/*, which is backed by
// the in-memory fixture in functions/_lib/demo-data.js. It never calls the
// real /api/calendars or /api/notes routes, keeps its identity under separate
// demo-* localStorage keys, and the page ships a noindex meta — so playing
// with the example creates no real user data. The keepsake poster is drawn
// locally in the browser and never uploaded.

const DEMO_ID = 'dec0de51a2b3c4d5';
const DEMO_OWNER_TOKEN = 'demo-owner-token-example-0123456789abcdef';
const demoThemes = { gingerbread: 'theme-gingerbread', snowy: 'theme-snowy', candy: 'theme-candy' };
const demoStickers = ['🎁', '🍪', '☕', '⭐', '❤️', '🧦'];
const demoGiftColors = ['gold', 'blue', 'green', 'plum', 'cranberry'];
const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const modalContent = document.querySelector('#modal-content');
const sessionStorageFallback = new Map();
let calendar = null;
let demoRole = 'owner';
let demoClock = null;
let busy = false;

function localGet(key) {
  try { return localStorage.getItem(key) || sessionStorageFallback.get(key) || null; } catch { return sessionStorageFallback.get(key) || null; }
}

function localSet(key, value) {
  sessionStorageFallback.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* Keep the example usable when storage is blocked. */ }
}

function randomToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// A separate example identity, so demo notes never mix with a real writer token.
function writerToken() {
  let value = localGet('demo-writer');
  if (!value || value.length < 32) { value = randomToken(); localSet('demo-writer', value); }
  return value;
}

function ownerToken(id) { return id === DEMO_ID ? DEMO_OWNER_TOKEN : ''; }

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('role', 'status'); document.body.append(toast); }
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('visible'), 2600);
}

function openModal(markup) {
  modalContent.innerHTML = markup;
  if (!modal.open) modal.showModal();
}

// Every demo call is rewritten onto the isolated /api/demo/* namespace, and the
// example clock rides along so unlock rules follow the simulated December date.
async function api(path, options = {}) {
  const demoPath = path.split(`calendars/${DEMO_ID}`).join('demo/calendar');
  const suffix = demoClock ? `?demoClock=${demoClock}` : '';
  const response = await fetch(`/api/${demoPath}${suffix}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong in the example. Please try again.');
  return data;
}

function makerName() { return calendar.ownerName.replace(/\s*\(example maker\)\s*$/, '') || calendar.ownerName; }

function giftVariant(number) { return demoGiftColors[(number - 1 + Math.floor((number - 1) / 6)) % demoGiftColors.length]; }

// Same gift markup and classes as the real board (public/gift-board.js), driven by the example view.
function renderGift(number, { door = null } = {}) {
  const opened = Boolean(calendar?.owner && calendar.opened.includes(number));
  const filled = Boolean(door?.filled);
  const mine = Boolean(door?.mine);
  const authorName = door && door.author && door.author !== 'A friend' ? door.author : 'a friend';
  const description = `Door ${number}, ${filled ? mine ? 'your note' : `from ${door.author}` : 'empty gift'}${opened ? ', opened' : ''}`;
  const hint = filled ? (mine ? `Door ${number} — your note` : `Door ${number} — a note from ${authorName}`) : `Door ${number} — empty, tap to leave a note`;
  const variant = giftVariant(number);
  return `<button class="door-button festive-gift gift-${variant} ${filled ? 'has-note' : ''} ${opened ? 'is-opened' : ''} ${mine ? 'is-mine' : ''}" style="--gc:${(number - 1) % 6};--gr:${Math.floor((number - 1) / 6)}" data-door="${number}" aria-label="${escapeHTML(description)}" title="${escapeHTML(hint)}"><img class="gift-art" src="/art/gifts/${variant}.webp" alt="" width="256" height="256" decoding="async" loading="lazy"><span class="gift-veil" aria-hidden="true"></span><span class="gift-tag"><small>DEC</small>${number}</span>${filled ? `<span class="gift-note-seal" aria-label="${mine ? 'Your note' : 'Note inside'}">${opened ? '✓' : escapeHTML(door.sticker || '🎁')}</span>` : ''}</button>`;
}

function renderDoor(door) { return renderGift(door.number, { door }); }

async function loadDemo() {
  document.body.className = `calendar-page demo-page ${calendar ? demoThemes[calendar.theme] || 'theme-gingerbread' : 'theme-gingerbread'}`;
  app.innerHTML = '<section class="loading-state"><div class="loading-snow">✦</div><p>Unwrapping the example calendar…</p></section>';
  const headers = { 'x-writer-token': writerToken() };
  if (demoRole === 'owner') headers.authorization = `Bearer ${DEMO_OWNER_TOKEN}`;
  try {
    calendar = await api(`calendars/${DEMO_ID}`, { headers });
    renderDemo();
  } catch (error) {
    app.innerHTML = `<section class="error-card"><div class="error-art">🎁</div><p class="eyebrow">A LITTLE MIX-UP</p><h1>The example calendar could not be opened.</h1><p>${escapeHTML(error.message)}</p><a class="button button-primary" href="/">Back to Advent Friends</a></section>`;
  }
}

function renderDemo() {
  const owner = calendar.owner;
  const exampleToday = calendar.demoClock;
  const maker = makerName();
  document.title = owner ? 'Example calendar — as the maker (sample) | Advent Friends' : 'Example calendar — as a friend (sample) | Advent Friends';
  document.body.className = `calendar-page demo-page ${demoThemes[calendar.theme] || 'theme-gingerbread'}`;
  const openToday = owner && calendar.doors.find((door) => door.unlocked && door.filled && !door.mine && !calendar.opened.includes(door.number));
  const mineCount = calendar.doors.filter((door) => door.mine).length;
  const progress = Math.round((calendar.filledCount / 24) * 100);
  const clockHint = exampleToday.month === 12 && exampleToday.year === calendar.year
    ? `Doors up to December ${exampleToday.day} are unlocked today${exampleToday.day < 24 ? `; December ${exampleToday.day + 1}–24 stay hidden until their day.` : ' — every door is unlocked now.'}`
    : exampleToday.month === 12
      ? 'The example has rolled over to the next Christmas — pick a December day in the example clock to revisit it.'
      : 'The real date is before December here — fast-forward with the example clock to unlock doors.';
  app.innerHTML = `
    <div class="festive-workspace active-workspace">
      <section class="calendar-main">
        <div class="board-heading"><p class="eyebrow">EXAMPLE · 示例 · ${calendar.year}</p><h1 title="${escapeHTML(calendar.ownerName)}’s example Christmas">${escapeHTML(maker)}’s example Christmas</h1><p>${owner ? 'You are the example maker. Tap an unlocked door to open it, then switch to “As a friend” to add a note.' : `You are playing one of ${escapeHTML(maker)}’s friends. Tap an empty gift to leave a sample note.`}</p></div>
        <section class="doors-panel gift-board">${owner ? '' : '<p class="board-instruction">Tap an empty gift to leave a note. Each friend can fill up to three doors.</p>'}<div class="door-grid" aria-label="24 example advent calendar doors">${calendar.doors.map(renderDoor).join('')}</div></section>
        <div class="board-key"><span><i class="status-dot"></i> Waiting for a note</span><span><i class="status-dot filled-dot"></i> A surprise inside</span><span><i class="status-dot opened-dot"></i> Unwrapped</span></div>
      </section>
      <aside class="operation-sidebar" aria-label="Example calendar controls">
        <section class="create-panel demo-control-panel">
          <div class="sidebar-heading"><span class="tiny-star">✦</span><span>EXAMPLE · NOTHING HERE IS REAL</span></div>
          <h2>Play both sides.</h2>
          <p class="sidebar-intro">${escapeHTML(calendar.demoNotice || 'Example calendar with sample friends. Simulated actions stay in memory and never reach real calendars.')}</p>
          <div class="demo-role-switch" role="group" aria-label="Choose who you are in the example">
            <button class="button button-light" type="button" data-role="owner" aria-pressed="${owner}">As Mia, the maker</button>
            <button class="button button-light" type="button" data-role="friend" aria-pressed="${!owner}">As a friend</button>
          </div>
          <label class="field-label demo-clock-label" for="demo-clock">Example clock <span>fast-forward December</span></label>
          <select class="text-input" id="demo-clock">
            <option value="" ${demoClock ? '' : 'selected'}>Follow the real date</option>
            ${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${demoClock === i + 1 ? 'selected' : ''}>December ${i + 1}${i + 1 >= 25 ? ' · review' : ''}</option>`).join('')}
          </select>
          <p class="demo-clock-hint">${clockHint}</p>
          <div class="sidebar-progress"><span><strong>${calendar.filledCount}</strong>/24 doors filled · ${calendar.friendCount} ${calendar.friendCount === 1 ? 'friend' : 'friends'}.</span><div class="progress-track"><span style="width:${progress}%"></span></div></div>
          ${openToday ? `<button class="ready-note" data-open-door="${openToday.number}">✦ Door ${openToday.number} has a note for you <span>Open →</span></button>` : ''}
          ${owner ? (calendar.review
            ? `<button class="button button-light button-wide" id="review-all">Read all ${calendar.filledCount} notes →</button><button class="button button-primary button-wide" id="save-poster">Save the example keepsake poster <span>↓</span></button><p class="create-reassurance">After December 25 the example becomes a keepsake review. The poster is drawn in your browser — nothing is uploaded.</p>`
            : `<p class="create-reassurance">Tap any unlocked door to open it. Future doors stay hidden until their day.</p><p class="demo-tip">Tip: set the example clock to December 26 to reach the after-Christmas review and keepsake poster.</p>`)
          : `<button class="button button-primary button-wide" id="fill-next">${mineCount < 3 ? `Leave a note (${mineCount + 1}/3)` : 'My three notes are placed'} <span>→</span></button><p class="create-reassurance">${calendar.review ? 'The example is in review mode and takes no new notes.' : `Up to 3 doors per friend · ${3 - mineCount} left for you.`}</p>`}
        </section>
        <div class="sidebar-return"><span>Ready for a real one?</span><a class="text-button" href="/#make-calendar">Make my calendar →</a></div>
      </aside>
      <section class="calendar-extras" aria-label="Example village and keepsakes"></section>
    </div>`;
  document.querySelectorAll('.door-button').forEach((button) => button.addEventListener('click', () => onDoor(Number(button.dataset.door))));
  document.querySelectorAll('[data-open-door]').forEach((button) => button.addEventListener('click', () => onDoor(Number(button.dataset.openDoor))));
  document.querySelectorAll('[data-role]').forEach((button) => button.addEventListener('click', () => setRole(button.dataset.role)));
  document.querySelector('#demo-clock').addEventListener('change', (event) => setClock(event.target.value));
  document.querySelector('#fill-next')?.addEventListener('click', () => {
    if (calendar.review) return showToast('The example is in review mode now.');
    if (calendar.doors.filter((door) => door.mine).length >= 3) return showToast('You have already filled three doors in this example.');
    const empty = calendar.doors.find((door) => !door.filled && !door.unlocked) || calendar.doors.find((door) => !door.filled);
    if (empty) onDoor(empty.number); else showToast('Every gift already has a little note!');
  });
  document.querySelector('#review-all')?.addEventListener('click', reviewAll);
  document.querySelector('#save-poster')?.addEventListener('click', makePoster);
  renderGrowth();
}

function setRole(role) {
  if (role !== 'owner' && role !== 'friend') return;
  demoRole = role;
  localSet('demo-role', role);
  if (modal.open) modal.close();
  loadDemo();
}

function setClock(value) {
  const clock = Number(value);
  demoClock = Number.isInteger(clock) && clock >= 1 && clock <= 28 ? clock : null;
  const url = new URL(location.href);
  if (demoClock) url.searchParams.set('demoClock', String(demoClock)); else url.searchParams.delete('demoClock');
  history.replaceState({}, '', url.href);
  if (modal.open) modal.close();
  loadDemo();
}

async function onDoor(number) {
  const door = calendar.doors.find((item) => item.number === number);
  if (!door) return;
  if (calendar.owner && door.unlocked) {
    const alreadyOpened = calendar.opened.includes(number);
    try {
      await api(`calendars/${DEMO_ID}/open`, { method: 'POST', headers: { authorization: `Bearer ${DEMO_OWNER_TOKEN}` }, body: JSON.stringify({ door: number }) });
      if (!calendar.opened.includes(number)) calendar.opened.push(number);
      renderDemo();
      return alreadyOpened && door.note ? showNote(door.note) : unwrapDoor(door);
    } catch (error) { return showToast(error.message); }
  }
  if (door.note) return showNote(door.note);
  if (door.filled) return showToast(calendar.opened.includes(number) ? `Door ${number} is open — switch to “As Mia, the maker” to reread it.` : door.unlocked ? 'This note is ready for the example maker to open.' : `A little note is waiting behind door ${number}. It opens on December ${number}.`);
  if (calendar.review) return showToast('The example is closed for the season.');
  // Friends pick any empty door — even one whose day has not arrived, exactly like the real
  // board; the note simply stays secret until its day (report P2-2). Only the maker follows
  // the December unlock rule, so an empty future door still refuses to unwrap for Mia.
  if (!door.unlocked && calendar.owner) return showToast(`Door ${number} opens on December ${number}. Future doors stay hidden until their day.`);
  if (calendar.owner) return showToast('This is the example maker’s own calendar. Switch to “As a friend” to fill a door.');
  showNoteForm(number);
}

function showNoteForm(number) {
  openModal(`
    <button class="modal-close" aria-label="Close">×</button><p class="eyebrow">EXAMPLE · A LITTLE NOTE FOR DOOR ${number}</p><h2>Fill door ${number}</h2><p class="modal-subtitle">Pick a sticker and add your words. Mia (the example maker) will find this when door ${number} opens.</p>
    <form id="note-form" class="note-form">
      <label class="field-label">Choose a little sticker</label><div class="sticker-options">${demoStickers.map((sticker, index) => `<label class="sticker-choice"><input type="radio" name="sticker" value="${sticker}" ${index === 0 ? 'checked' : ''}><span>${sticker}</span></label>`).join('')}</div>
      <label class="field-label" for="note-body">Your note <span class="field-hint">Up to 200 characters</span></label><textarea id="note-body" name="body" rows="4" required placeholder="A favorite memory, a thank-you, or something you love about them…"></textarea><div class="character-count"><span id="note-count">0</span> / 200</div>
      <label class="field-label" for="author-name">Who’s it from?</label><input class="text-input" id="author-name" name="authorName" maxlength="40" placeholder="Your name"><label class="check-label"><input type="checkbox" name="anonymous" id="anonymous"><span>Keep me anonymous</span></label>
      <details class="promise-details"><summary>Make a little promise <span>Optional · a shared adventure</span></summary><p>A small plan to do together. It stays secret until the door opens. Both sides confirm it later to collect a memory stamp.</p><input class="text-input" name="promise" maxlength="100" placeholder="Hot cocoa and a movie night!"></details>
      <button class="button button-primary button-wide" type="submit">Leave it behind door ${number} <span>✦</span></button>
    </form>`);
  modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
  const textarea = modalContent.querySelector('textarea');
  textarea.addEventListener('input', () => { modalContent.querySelector('#note-count').textContent = [...textarea.value].length; });
  const anonymous = modalContent.querySelector('#anonymous');
  const authorName = modalContent.querySelector('#author-name');
  anonymous.addEventListener('change', () => { authorName.disabled = anonymous.checked; authorName.required = !anonymous.checked; });
  modalContent.querySelector('#note-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector('button[type=submit]');
    const signature = String(form.get('authorName') || '').trim();
    if (!form.get('anonymous') && !signature) return showToast('Add your name or choose anonymous.');
    const body = String(form.get('body') || '').trim();
    if (!body) return showToast('Write a little note first.');
    if ([...body].length > 200) return showToast('Keep your note to 200 characters or fewer.');
    busy = true;
    button.disabled = true;
    button.textContent = 'Saving your note…';
    try {
      await api(`calendars/${DEMO_ID}/notes`, { method: 'POST', headers: { 'x-writer-token': writerToken() }, body: JSON.stringify({ door: number, sticker: form.get('sticker'), body, authorName: signature, anonymous: Boolean(form.get('anonymous')), promise: String(form.get('promise') || '').trim() }) });
      modal.close();
      showToast('Your example note is tucked away. Thank you!');
      await loadDemo();
      openSentNote(number);
    } catch (error) {
      showToast(error.message);
      button.disabled = false;
      button.innerHTML = `Leave it behind door ${number} <span>✦</span>`;
    } finally { busy = false; }
  });
}

function openSentNote(doorNumber) {
  if (!calendar) return;
  const mineCount = calendar.doors.filter((door) => door.mine).length;
  const ownDoor = calendar.doors.find((door) => door.number === doorNumber && door.mine && door.note);
  const nextEmpty = calendar.doors.find((door) => !door.filled);
  const canAddAnother = mineCount < 3 && Boolean(nextEmpty) && !calendar.review;
  openModal(`<button class="modal-close" aria-label="Close">×</button><div class="sent-art">📮</div><p class="eyebrow">DELIVERED WITH A LITTLE LOVE · EXAMPLE</p><h2>Your example note is tucked away!</h2><p class="modal-subtitle">Mia will find this when door ${doorNumber} opens.${canAddAnother ? ' You can fill up to three doors — each one is a separate surprise.' : ''}</p>${canAddAnother ? `<button class="button button-primary button-wide" id="modal-add-another">Leave another note (${mineCount + 1}/3) <span>→</span></button>` : ''}<button class="button ${canAddAnother ? 'button-light' : 'button-primary'} button-wide" id="modal-switch-owner">Now open the doors as Mia <span>→</span></button>${ownDoor ? '<button class="text-button centered" id="reread-my-note">Reread my note</button>' : ''}`);
  modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
  modalContent.querySelector('#modal-add-another')?.addEventListener('click', () => {
    modal.close();
    const target = calendar.doors.find((door) => !door.filled && !door.unlocked) || calendar.doors.find((door) => !door.filled);
    if (target) showNoteForm(target.number);
  });
  modalContent.querySelector('#modal-switch-owner')?.addEventListener('click', () => { modal.close(); setRole('owner'); });
  modalContent.querySelector('#reread-my-note')?.addEventListener('click', () => { modal.close(); showNote(ownDoor.note); });
}

function showNote(note) {
  openModal(`<button class="modal-close" aria-label="Close">×</button><div class="letter-top"><span>${escapeHTML(note.sticker || '🎁')}</span><span class="letter-lines">✦ &nbsp; ✧ &nbsp; ✦</span></div><p class="eyebrow">A LITTLE NOTE, JUST FOR YOU · EXAMPLE</p><h2>${note.door ? `Door ${note.door}` : 'A note from a friend'}</h2><div class="letter-paper"><p>${escapeHTML(note.body).replace(/\n/g, '<br>')}</p>${note.promise ? `<div class="promise-card"><span>OUR LITTLE PROMISE</span><strong>${escapeHTML(note.promise)}</strong></div>` : ''}<div class="letter-signature">With love,<br><strong>${escapeHTML(note.author || 'A friend')}</strong></div></div>`);
  modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
  renderReaction(note);
  if (note.promise) renderPromise(note);
  offerChristmasWish(note.door);
}

function renderReaction(note) {
  const row = document.createElement('div');
  row.className = 'reaction-row';
  const choices = [['❤️', 'Love'], ['😂', 'Made me laugh']];
  if (calendar.owner) {
    for (const [reaction, label] of choices) {
      const button = document.createElement('button');
      button.className = 'button button-light';
      button.textContent = `${reaction} ${label}`;
      button.setAttribute('aria-pressed', String(note.reaction === reaction));
      button.onclick = async () => {
        button.disabled = true;
        try {
          const result = await api(`calendars/${DEMO_ID}/reaction`, { method: 'POST', headers: { authorization: `Bearer ${DEMO_OWNER_TOKEN}` }, body: JSON.stringify({ noteId: note.id, reaction }) });
          note.reaction = result.reaction;
          row.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        } catch (error) { showToast(error.message); } finally { button.disabled = false; }
      };
      row.append(button);
    }
  } else if (note.reaction) {
    const label = (choices.find(([value]) => value === note.reaction) || ['', 'responded'])[1];
    row.innerHTML = `<span class="reaction-received">${escapeHTML(note.reaction)} ${escapeHTML(makerName())} responded: ${label.toLowerCase()}</span>`;
  }
  modalContent.querySelector('.letter-paper').after(row);
}

async function reviewAll() {
  try {
    const result = await api(`calendars/${DEMO_ID}/review`, { headers: { authorization: `Bearer ${DEMO_OWNER_TOKEN}` } });
    const notes = result.notes || [];
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A CHRISTMAS TO REMEMBER · EXAMPLE</p><h2>All the example notes</h2><p class="modal-subtitle">${notes.length} sample ${notes.length === 1 ? 'note' : 'notes'} — ${escapeHTML(result.poster?.title || 'example keepsake')}.</p><div class="review-list">${notes.length ? notes.map((note) => `<article class="review-note"><div><span>${escapeHTML(note.sticker || '🎁')}</span><small>DOOR ${note.door} · FROM ${escapeHTML(note.author || 'A friend')}</small></div><p>${escapeHTML(note.body).replace(/\n/g, '<br>')}</p>${note.promise ? `<aside>${escapeHTML(note.promise)}</aside>` : ''}</article>`).join('') : '<p class="empty-review">No notes were tucked away in this example yet.</p>'}</div>`);
    modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
  } catch (error) { showToast(error.message); }
}

// Example keepsake: drawn entirely in this browser (no upload), watermarked EXAMPLE/示例.
async function makePoster() {
  if (!calendar?.owner || !calendar.review) return;
  const poster = calendar.demoReview?.poster || { title: `Christmas, together — the ${calendar.year} example keepsake`, medals: calendar.collection?.medals || 0, gold: Boolean(calendar.collection?.gold), lines: [`${calendar.filledCount} doors filled in this example`] };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 1440);
    sky.addColorStop(0, '#1d4b3a'); sky.addColorStop(1, '#0c2620');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1080, 1440);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f6dfaa';
    ctx.font = '24px Georgia'; ctx.fillText('ADVENT FRIENDS · EXAMPLE', 540, 150);
    ctx.font = 'bold 68px Georgia'; ctx.fillText('Our 24 days', 540, 285, 960);
    ctx.font = 'italic 36px Georgia'; ctx.fillText(poster.title, 540, 370, 940);
    ctx.font = '30px Georgia';
    (poster.lines || []).forEach((line, index) => ctx.fillText(line, 540, 520 + index * 62, 920));
    ctx.font = '26px Georgia'; ctx.fillText(`${poster.medals || 0} promise stamp${(poster.medals || 0) === 1 ? '' : 's'}${poster.gold ? ' · ✦ gold badge' : ''}`, 540, 800, 920);
    ctx.save();
    ctx.translate(540, 980); ctx.rotate(-0.22);
    ctx.fillStyle = 'rgba(255, 246, 231, .14)';
    ctx.font = 'bold 130px Georgia'; ctx.fillText('EXAMPLE', 0, 0);
    ctx.font = 'bold 64px Georgia'; ctx.fillText('示例', 0, 130);
    ctx.restore();
    ctx.fillStyle = '#e4ce94';
    ctx.font = 'italic 26px Georgia'; ctx.fillText('Sample keepsake drawn in your browser — nothing was uploaded.', 540, 1270, 940);
    ctx.font = '26px Georgia'; ctx.fillText(`Christmas ${calendar.year} · example`, 540, 1350);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The example poster could not be saved. Please try again.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'advent-friends-example-poster.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('Example poster saved to your device.');
  } catch (error) { showToast(error.message); }
}

function renderGrowth() {
  const count = calendar.opened.length;
  const exampleToday = calendar.demoClock;
  const section = document.createElement('section');
  section.className = `town ${count === 24 ? 'golden-town' : ''}`;
  section.innerHTML = `<div class="town-heading"><p class="eyebrow">BUILT WITH LITTLE ACTS OF LOVE · EXAMPLE</p><h2>The example village</h2></div><div class="town-progress"><span><strong>${calendar.filledCount}/24</strong> doors filled</span><span><strong>${count}/24</strong> doors opened</span></div>${count === 24 ? '<p class="town-snow">Your golden example Christmas is here.</p>' : '<p>Every sample note lights up this example village.</p>'}`;
  document.querySelector('.calendar-extras').append(section);
  if (calendar.owner && exampleToday.year === calendar.year && exampleToday.month === 12 && exampleToday.day <= 24) {
    const prompt = document.createElement('p');
    prompt.className = 'daily-prompt';
    prompt.textContent = `December ${exampleToday.day} · example: door ${exampleToday.day} can be opened today.`;
    section.append(prompt);
  }
  if (calendar.owner && calendar.review) {
    const button = document.createElement('button');
    button.className = 'button button-light';
    button.textContent = 'Save the example keepsake poster';
    button.onclick = makePoster;
    section.append(button);
  }
  renderSnowman();
}

function unwrapDoor(door) {
  const finish = () => {
    if (door.note) return showNote(door.note);
    openModal('<button class="modal-close" aria-label="Close">×</button><h2>No note today</h2><p class="modal-subtitle">The example tree gains a new ornament. ✦</p>');
    modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
    offerChristmasWish(door.number);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">DECEMBER ${door.number} · A MOMENT JUST FOR YOU · EXAMPLE</p><div class="present-stage"><div class="paper-halo"></div><div class="present"><div class="present-note">A little love<br>is tucked inside</div><div class="paper-panel paper-left"></div><div class="paper-panel paper-right"></div><div class="present-lid"><span></span></div><div class="present-ribbon"></div><div class="present-seal">✦</div></div></div><h2>A little surprise…</h2><button class="button button-primary button-wide" id="unwrap-now">Pull the ribbon</button><button class="text-button centered" id="unwrap-skip">Skip animation</button>`);
  let timer, finished = false;
  const reveal = () => { if (finished) return; finished = true; clearTimeout(timer); finish(); };
  const cancel = () => { clearTimeout(timer); finished = true; };
  modal.addEventListener('close', cancel, { once: true });
  modalContent.querySelector('.modal-close').addEventListener('click', () => modal.close());
  modalContent.querySelector('#unwrap-skip').addEventListener('click', reveal);
  modalContent.querySelector('#unwrap-now').addEventListener('click', (event) => {
    event.currentTarget.disabled = true;
    modalContent.querySelector('.present-stage').classList.add('is-unwrapped');
    const canvas = document.createElement('canvas');
    canvas.className = 'gift-particles';
    modalContent.append(canvas);
    if (window.confetti) window.confetti.create(canvas, { resize: true })({ particleCount: 42, spread: 85, startVelocity: 16, gravity: .65, ticks: 75, origin: { x: .5, y: .48 }, colors: ['#d5ae60', '#b63c31', '#487a60', '#fff5dc'], disableForReducedMotion: true });
    timer = setTimeout(reveal, 1100);
  });
}

modal.addEventListener('click', (event) => { if (event.target === modal) modal.close(); });

// The static banner promises a "fully filled" sample, but the fixture deliberately keeps
// most doors empty so a visitor can personally fill doors (report problem P2-2). Reword it
// once at startup; if the static copy is ever fixed at the source, this becomes a no-op.
function alignBannerCopy() {
  const banner = document.querySelector('.demo-banner');
  if (!banner || !banner.textContent.includes('fully filled')) return;
  banner.innerHTML = '<strong>Example calendar · 示例日历.</strong> A sample with pretend friends’ notes — leave a note as a friend, unwrap the doors day by day as the maker, confirm little promises, and keep an example keepsake. Every action is simulated in memory; nothing reaches real calendars, accounts or notes.';
}

function initDemo() {
  alignBannerCopy();
  const clock = Number(new URLSearchParams(location.search).get('demoClock'));
  if (Number.isInteger(clock) && clock >= 1 && clock <= 28) demoClock = clock;
  demoRole = localGet('demo-role') === 'friend' ? 'friend' : 'owner';
  loadDemo();
}

initDemo();
