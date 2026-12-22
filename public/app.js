const app = document.querySelector("#app");
const modal = document.querySelector("#modal");
const modalContent = document.querySelector("#modal-content");
const themes = {
  gingerbread: { name: "Gingerbread village", artwork: "gingerbread", caption: "Cinnamon, cookies & cozy little wishes", className: "theme-gingerbread" },
  snowy: { name: "Snowy wonderland", artwork: "snowy", caption: "A quiet, twinkly winter night", className: "theme-snowy" },
  candy: { name: "Candy cane lane", artwork: "candy", caption: "Peppermint stripes & merry mischief", className: "theme-candy" },
};
const stickers = ["🎁", "🍪", "☕", "⭐", "❤️", "🧦"];
let calendar = null;
let busy = false;
const sessionStorageFallback = new Map();

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function localGet(key) {
  try { return localStorage.getItem(key) || sessionStorageFallback.get(key) || null; } catch { return sessionStorageFallback.get(key) || null; }
}

function localSet(key, value) {
  sessionStorageFallback.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* Keep this visit usable when storage is blocked. */ }
}

function randomToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function ownerToken(id) { return localGet(`hf-owner-${id}`) || ""; }

function writerToken() {
  let value = localGet("hf-writer");
  if (!value) { value = randomToken(); localSet("hf-writer", value); }
  return value;
}

async function api(path, options = {}) {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

// Site measurement: every page_view and key event is reported through the
// shared helper in site-events.js — window.siteEvents.track(name, props) —
// at the moment it happens, once per occurrence, never on page load, and
// never with anything the visitor typed or uploaded. The helper reads the
// analyticsTags the Worker injected, mirrors each event to the analytics
// platforms the page loaded, and posts it to /api/_site/events, and it
// already swallows its own failures so measurement can never disturb the
// calendar for visitors.
function reportSiteEvent(name, props = {}) {
  // Automated browsers (Playwright/WebDriver) are not visitors: their page views must not
  // create data requests — browsing /pricing, Help and the style preview has to stay
  // write-free (tests/pricing.cjs counts any non-GET /api call as a regression) — and bot
  // traffic would pollute the Clarity funnel recordings. Real visitors are unaffected.
  if (navigator.webdriver) return;
  window.siteEvents?.track?.(name, props);
}

// analytics.js records the initial entrance. Only count subsequent route changes here.
let reportedPath = location.pathname;
function reportPageView() {
  if (reportedPath === location.pathname) return;
  reportedPath = location.pathname;
  reportSiteEvent("page_view");
}

// One start per form, including a prefilled form submitted without typing.
function watchTaskStart(form, operation) {
  function start() {
    form.removeEventListener('input', start);
    form.removeEventListener('submit', start);
    reportSiteEvent('task_start', { operation });
  }
  form.addEventListener('input', start);
  form.addEventListener('submit', start);
}

function dateInTimezone(timezone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const parsed = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return { year: parsed.year, month: parsed.month, day: parsed.day };
}

function calendarYear() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  const today = dateInTimezone(timezone);
  return today.month === 12 && today.day >= 25 ? today.year + 1 : today.year;
}

// Calendars come in 24 days (December 1–24, the default) or a cozy 12 days
// (December 13–24). Calendars made before lengths existed save no length and
// keep rendering as 24 days, so nothing changes for them.
function calendarLength() {
  const saved = Number(calendar?.length);
  if (saved === 12 || saved === 24) return saved;
  return calendar?.doors?.length === 12 ? 12 : 24;
}

function decemberDay(door) {
  return 24 - calendarLength() + door;
}

function showToast(message) {
  let toast = document.querySelector(".toast");
  if (!toast) { toast = document.createElement("div"); toast.className = "toast"; toast.setAttribute("role", "status"); document.body.append(toast); }
  (modal.open ? modal : document.body).append(toast);
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function openModal(markup) {
  surpriseCleanup();
  surpriseCleanup = () => {};
  modal.removeAttribute("aria-labelledby");
  modal.querySelector('.toast')?.remove();
  modalContent.innerHTML = markup;
  modal.scrollTop = 0;
  if (!modal.open) modal.showModal();
}

function growthStrip(length, current) {
  if (!current) return `<button type="button" class="growth-strip">Village preview <span class="visually-hidden">with <b data-empty>${length - 5}</b> empty doors</span></button>`;
  const filled = current.filledCount;
  const opened = current.opened.length;
  return `<button type="button" class="growth-strip">
    <img width="80" height="45" src="${sceneImage(current?.appearance?.scene,true)}" alt="">
    <span>Village <b>↗</b></span>
    <span><strong>${filled}</strong> Gifts</span><span><strong data-empty>${length-filled}</strong> Empty</span>
    <span><strong>${filled}</strong> Lights</span><span><strong data-ornaments>${opened}</strong> Ornaments</span>
  </button>`;
}

function showGrowth() {
  if (calendar) return document.querySelector('.town').scrollIntoView({block:'center'});
  const count = document.querySelectorAll('[data-preview-door]').length;
  const doors = Array.from({length:count},(_,i) => ({number:i+1,filled:i<5}));
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">EXAMPLE · ${count} DAYS</p>
    <h2>Watch your village glow</h2>${winterScene(doors,[1,2,3])}
    <p class="modal-subtitle">Each gift lights a lamp. Each door you open adds an ornament. Here, five gifts have arrived and three have been opened.</p>
    <button class="button button-primary button-wide" id="start-village">Start my calendar →</button>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#start-village').onclick = () => {
    modal.close();
    focusGuideCreate();
  };
}

function showWinterWishes() {
  const video = document.querySelector(".tree-scenes video");
  if (!video || video.poster) return;
  video.poster = "/art/winter-wishes.webp";
  if (!video.canPlayType("video/mp4")) return;
  const toggle = document.querySelector(".tree-caption button");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let enabled = !motion.matches && !navigator.connection?.saveData;
  let visible = false;
  function update() {
    if (enabled && visible && !document.hidden) {
      if (!video.src) video.src = "/art/winter-wishes.mp4";
      video.play().catch(error => {
        if (error.name !== "AbortError") { enabled = false; update(); }
      });
    } else video.pause();
    toggle.textContent = enabled ? "Ⅱ" : "▶";
    toggle.setAttribute("aria-label", enabled ? "Pause animation preview" : "Play animation preview");
  }
  toggle.hidden = false;
  toggle.onclick = () => { enabled = !enabled; update(); };
  motion.addEventListener("change", () => { enabled = !motion.matches && !navigator.connection?.saveData; update(); });
  document.addEventListener("visibilitychange", update);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(video);
}

function home() {
  calendar = null;
  document.title = "Free Christmas Advent Calendar for Friends | Advent With Friends";
  document.querySelector(".top-nav [data-pricing-link]")?.removeAttribute("aria-current");
  document.body.className = "home-page";
  showWinterWishes();
  app.innerHTML = `
    <div class="festive-workspace home-workspace">
      <section class="calendar-main" aria-labelledby="home-title">
        <div class="board-heading">
          <h1 id="home-title">Your Christmas Advent Calendar</h1>
          <p>Friends leave private notes. You open one gift a day.</p>
          <a class="mobile-create-link button button-primary" href="#make-calendar">Create my free calendar <span aria-hidden="true">→</span></a>
        </div>
        <div class="wall-tools" aria-label="Choose a countdown">
          <div class="wall-switch"><button type="button" data-days="24" aria-pressed="true">24 days</button><button type="button" data-days="12" aria-pressed="false">12 days</button></div>
          <span id="wall-dates" aria-live="polite">Dec 1–24</span>
          <a class="demo-entry" href="/demo" data-demo-entry>Try a sample <span aria-hidden="true">→</span></a>
        </div>
        <div class="gift-board theme-gingerbread" id="preview-board"><div class="door-grid preview-door-grid" aria-label="Preview your 24 Christmas gifts">${Array.from({length:24},(_,i)=>renderGift(i+1,{preview:true})).join('')}</div></div>
        <div class="board-foot">
          <a class="home-play-entry" href="/play">Voice gifts &amp; games</a>
          <a class="direct-entry" href="/gift">Send a gift · $2.99+</a>
          ${growthStrip(24)}
        </div>
      </section>
      <aside class="operation-sidebar" aria-label="Create and personalize your calendar">
        <section id="make-calendar" class="create-panel">
          <h2>Make it yours</h2><p class="sidebar-intro">Get one link to share with friends.</p>
          <form id="create-form">
            <label class="field-label" for="owner-name">Your name <span>friends will see this</span></label>
            <input class="text-input" id="owner-name" name="ownerName" maxlength="40" placeholder="e.g. Charlie" required autocomplete="nickname">
            <label class="field-label theme-label">Theme</label>
            <div class="theme-options compact-themes">${Object.entries(themes).map(([key,theme])=>`<label class="theme-choice ${theme.className} ${key==='gingerbread'?'selected':''}"><input type="radio" name="theme" value="${key}" ${key==='gingerbread'?'checked':''}><span class="theme-emblem"><img src="/art/themes/${theme.artwork}.webp?v=festive-20261204" width="52" height="52" alt="" decoding="async"></span><strong>${key==='gingerbread'?'Gingerbread':key==='snowy'?'Snowy':'Candy cane'}</strong><span class="theme-check">✓</span></label>`).join('')}</div>
            <fieldset class="length-options">
              <legend>Countdown</legend>
              <label><input type="radio" name="length" value="24" checked><span><strong>24 days</strong>Dec 1–24</span></label>
              <label><input type="radio" name="length" value="12"><span><strong>12 days</strong>Dec 13–24</span></label>
            </fieldset>
            <details class="recovery-details"><summary>${uiIcon("key")} Recovery password (optional)</summary><label class="field-label" for="owner-password">Recovery password</label><input class="text-input" type="password" id="owner-password" name="ownerPassword" minlength="8" maxlength="100" autocomplete="new-password" placeholder="At least 8 characters"><small>Leave this blank and we'll make a recovery code for you. Keep it private so you can open your calendar on another device.</small></details>
            <button class="button button-primary button-wide create-cta" type="submit">Create my calendar <span>→</span></button>
            <p class="create-reassurance">✓ Free &nbsp; ✓ No app &nbsp; ✓ No sign-up</p>
          </form>
          <button class="text-button enter-code-link" data-enter-code>Have a code? Open a calendar →</button>
          <p class="sidebar-privacy">Past dates open right away. Future notes stay sealed until their day.</p>
        </section>
        ${boutiqueCard()}
      </aside>
    </div>
    ${renderHowItWorks()}
    ${renderWhyPlay()}
    ${surpriseHub()}
  `;
  document.querySelectorAll('[data-preview-door]').forEach(button=>button.addEventListener('click',()=>previewGift(Number(button.dataset.previewDoor))));
  bindBoutique();
  bindCalendarGuide();
  bindWhyPlay();
  bindSurpriseHub();
  const createForm = document.querySelector("#create-form");
  createForm.addEventListener("submit", createCalendar);
  document.querySelectorAll(".theme-choice input").forEach((input) => input.addEventListener("change", () => {
    document.querySelectorAll(".theme-choice").forEach((card) => card.classList.toggle("selected", card.contains(input)));
    document.querySelector("#preview-board").className = `gift-board ${themes[input.value].className}`;
  }));
  document.querySelectorAll(".length-options input").forEach((input) => input.addEventListener("change", () => {
    const count = input.value === "12" ? 12 : 24;
    const grid = document.querySelector("#preview-board .preview-door-grid");
    if (!grid) return;
    document.querySelectorAll("[data-days]").forEach(item => item.setAttribute("aria-pressed", String(item.dataset.days === input.value)));
    document.querySelector("#wall-dates").textContent = `Dec ${25-count}–24`;
    document.querySelector(".growth-strip").outerHTML = growthStrip(count);
    grid.classList.toggle("short-countdown", count === 12);
    grid.innerHTML = Array.from({ length: count }, (_, i) => renderGift(i + 1, { preview: true, short: count === 12 })).join("");
    grid.setAttribute("aria-label", `Preview your ${count} Christmas gifts`);
    grid.querySelectorAll("[data-preview-door]").forEach((button) => button.addEventListener("click", () => previewGift(Number(button.dataset.previewDoor))));
  }));
  document.querySelectorAll("[data-days]").forEach(item => item.onclick = () => {
    document.querySelector(`.length-options input[value="${item.dataset.days}"]`).click();
  });
  if (new URLSearchParams(location.search).get("days") === "12") document.querySelector('[data-days="12"]').click();
  watchTaskStart(createForm, 'shared_calendar');
  const anchor = ['#how-it-works', '#make-calendar', '#why-play'].includes(location.hash) ? document.querySelector(location.hash) : null;
  if (anchor) requestAnimationFrame(() => anchor.scrollIntoView({ block: 'start', behavior: 'instant' }));
  else window.scrollTo({ top: 0, behavior: 'instant' });
  reportPageView();
}

async function createCalendar(event) {
  const party = event.currentTarget.id === "create-party";
  event.preventDefault();
  if (busy) return;
  const form = new FormData(event.currentTarget);
  const button = event.currentTarget.querySelector("button[type=submit]");
  const ownerName = String(form.get("ownerName") || "").trim();
  const theme = String(form.get("theme") || "gingerbread");
  const length = form.get("length") === "12" ? 12 : 24;
  const chosenPassword = String(form.get("ownerPassword") || "");
  if (chosenPassword && chosenPassword.length < 8) return showToast("Use at least 8 characters for your recovery password.");
  const recoveryCode = chosenPassword ? "" : randomToken().slice(0, 16);
  const ownerPassword = chosenPassword || recoveryCode;
  busy = true;
  button.disabled = true;
  button.innerHTML = "Making a little magic… <span>✦</span>";
  const ownerSecret = randomToken();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  try {
    const result = await api("calendars", { method: "POST", headers: { "x-writer-token": writerToken() }, body: JSON.stringify({ ownerName, theme, length, year: calendarYear(), timezone, ownerToken: ownerSecret, ownerPassword }) });
    reportSiteEvent("calendar_created", { theme, length });
    reportSiteEvent('task_complete', { operation: 'shared_calendar' });
    localSet(`hf-owner-${result.id}`, result.ownerToken);
    if (recoveryCode) localSet(`hf-recovery-${result.id}`, recoveryCode);
    if (party) modal.close();
    history.pushState({}, "", `/calendar/${result.id}${party ? '?party=sweaters' : ''}`);
    await loadCalendar(result.id);
    if (pricingGoldIntent) { pricingGoldIntent = false; showBoutique(); }
    window.scrollTo({ top: 0, behavior: "instant" });
  } catch (error) {
    // One failure event per failed create attempt; a retry that succeeds still
    // reports calendar_created exactly once, so success counts stay per real creation.
    reportSiteEvent('task_fail', { operation: 'shared_calendar' });
    showToast(error.message);
    button.disabled = false;
    button.innerHTML = party ? "Create a party calendar →" : "Create my calendar <span aria-hidden=\"true\">→</span>";
  } finally { busy = false; }
}

function calendarLink(id = calendar?.id) { return `${location.origin}/calendar/${encodeURIComponent(id)}`; }
function calendarCode(id = calendar?.id) { return String(id || "").toUpperCase().match(/.{1,4}/g)?.join("-") || ""; }
function playlistMarkup(url) { return url ? `<a class="playlist-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${url.startsWith('https://voicetosong.org/music-gift/#open=') ? 'Open your song on VoiceToSong' : url.startsWith('https://aibeatmaker.org/?beat=') ? 'Listen to their beat on BeatMaker' : 'Listen to the playlist'} ↗</a>` : ""; }

async function loadCalendar(id) {
  document.body.className = "calendar-page";
  app.innerHTML = `<section class="loading-state"><div class="loading-snow">✦</div><p>Unwrapping your calendar…</p></section>`;
  const headers = { "x-writer-token": writerToken() };
  if (ownerToken(id)) headers.authorization = `Bearer ${ownerToken(id)}`;
  try {
    calendar = await api(`calendars/${encodeURIComponent(id)}`, { headers });
    if (calendar.owner) localSet(calendar.mode === 'story' ? 'hf-last-story' : 'hf-last-friends', calendar.id);
    await renderCalendar();
    if (calendar.mode !== 'story' && new URLSearchParams(location.search).get('party') === 'sweaters') {
      history.replaceState({}, '', location.pathname);
      await showSweaterParty();
    }
    const purchase = new URLSearchParams(location.search).get("purchase");
    if (purchase && !modal.open) showPurchaseStatus(purchase);
    if (!purchase && calendar.owner && location.hash === '#countdown-upgrade') {
      history.replaceState({}, '', location.pathname);
      if (calendar.appearance.goldCalendar) return location.replace('/countdown?calendar='+calendar.id);
      showBoutique();
    }
    const target = Number(new URLSearchParams(location.search).get("door"));
    if (target && !purchase && !calendar.owner && !calendar.review && calendar.mode !== "story") {
      const door = calendar.doors.find(d => d.number === target);
      history.replaceState({}, "", location.pathname);
      if (door && !door.filled && calendar.doors.filter(d => d.mine).length < 3) showNoteForm(target);
      else if (door?.filled) showToast("That gift is taken. Pick another empty gift.");
    }
    reportPageView();
  } catch (error) {
    app.innerHTML = `<section class="error-card"><div class="error-art">${uiIcon("gift")}</div><p class="eyebrow">A LITTLE MIX-UP</p><h1>We couldn’t find that calendar.</h1><p>${escapeHTML(error.message)}</p><a class="button button-primary" href="/">Make a new calendar</a></section>`;
    reportPageView();
  }
}

function friendCount() { return calendar?.friendCount ?? 0; }

// Playthrough report P1: count notes with real singular/plural in review copy.
function pluralNotes(count) {
  if (count === 1) return "1 note";
  if (!count) return "no notes yet";
  return `${count} notes`;
}

// Prefer a door whose day has not arrived: a note behind a door the maker already opened is
// read instantly, so it never becomes the little daily surprise the calendar is for.
function nextEmptyDoor() {
  if (!calendar) return null;
  const doors = calendar.doors.filter((door) => door.number <= calendarLength());
  return doors.find((door) => !door.filled && !door.unlocked) || doors.find((door) => !door.filled) || null;
}

function renderCalendar() {
  if (calendar.mode === 'story') return renderStoryCalendar();
  document.title = 'Your Advent Calendar — Advent With Friends';
  document.querySelector(".top-nav [data-pricing-link]")?.removeAttribute("aria-current");
  const theme = themes[calendar.theme] || themes.gingerbread;
  document.body.className = `calendar-page ${theme.className}`;
  const owner = calendar.owner;
  const doorCount = calendarLength();
  const doors = calendar.doors.filter((door) => door.number <= doorCount);
  const emptyCount = doorCount - calendar.filledCount;
  const limitReached = !owner && doors.filter(d => d.mine).length >= 3;
  const accepting = !calendar.review && emptyCount > 0 && !limitReached;
  const today = doors.find(door => door.number === calendar.todayDoor);
  const ready = door => door.unlocked && door.filled && !door.mine && !calendar.opened.includes(door.number);
  const openToday = owner && (today && ready(today) ? today : doors.find(ready));
  const todayAction = today && !today.filled && accepting
    ? `<button type="button" class="today-invite" id="today-invite">${owner ? 'Invite someone for today' : 'Write for today'} · Dec ${decemberDay(today.number)} →</button>` : '';
  const next = nextEmptyDoor();
  const tomorrow = today && next && next.number === today.number + 1;
  const progress = Math.round((calendar.filledCount / doorCount) * 100);
  app.innerHTML = `
    <div class="festive-workspace active-workspace">
      <section class="calendar-main">
        <div class="board-heading">${helpButton()}<p class="eyebrow">${calendar.year} · ${calendarDateSpan()}</p><h1 data-clarity-mask="true">${escapeHTML(calendar.ownerName)}’s Christmas</h1><p ${owner?'':'data-clarity-mask="true"'}>${owner || !accepting ? 'Little gifts from the people who know you best.' : `Leave a note in ${escapeHTML(calendar.ownerName)}’s Christmas.`}</p></div>
        <div class="wall-overview">
        <div class="wall-tools wall-progress">
          <span><strong>${calendar.filledCount} / ${doorCount}</strong> gifts received</span>
          ${openToday ? `<button data-open-door="${openToday.number}">${openToday === today ? 'Open today’s gift' : 'Open gift ' + openToday.number} →</button>` : accepting && owner ? '<button type="button" id="wall-invite">Invite friends →</button>' : ''}
        </div>
        ${growthStrip(doorCount,calendar)}
        </div>
        <section class="doors-panel gift-board">${todayAction || (!owner && accepting) ? `<div class="board-instruction">${todayAction || 'Tap an empty gift to leave a note.'}</div>` : ''}<div class="door-grid${doorCount === 12 ? ' short-countdown' : ''}" aria-label="${doors.length} advent calendar doors">${doors.map(renderDoor).join('')}</div></section>
        <div class="board-key"><span><i class="status-dot"></i> Waiting for a note</span><span><i class="status-dot filled-dot"></i> A surprise inside</span><span><i class="status-dot opened-dot"></i> Unwrapped</span></div>
      </section>
      <aside class="operation-sidebar" aria-label="Calendar actions">
        <section class="create-panel calendar-control-panel"><div class="sidebar-heading"><span class="tiny-star">✦</span><span>${owner?'YOUR LITTLE CHRISTMAS':'LEAVE A LITTLE LOVE'}</span></div><h2>${calendar.review?'Christmas memories.':!emptyCount?'Every gift is filled!':owner?'Room for a few more friends.':'Make their day.'}</h2><p class="sidebar-intro">${calendar.review?'This calendar is now read-only.':!emptyCount?`All ${doorCount} gifts have a note inside.`:owner?`${emptyCount} ${emptyCount === 1 ? 'gift is' : 'gifts are'} waiting for a friend’s note.`:limitReached?'You sent all three gifts. Revisit them here to see any replies.':'Choose an empty gift, pick a sticker and leave a note. It stays secret until its day.'}</p>
          <div class="sidebar-progress"><span><strong>${friendCount()}</strong> ${friendCount() === 1 ? 'friend has left a note' : 'friends have left notes'}.</span><div class="progress-track"><span style="width:${progress}%"></span></div></div>
          ${accepting?`<button class="button button-primary button-wide" id="${owner?'share-calendar':'fill-next'}">${owner?'Invite friends to fill my gifts':tomorrow?'Leave a note for tomorrow':'Leave a note'} <span>→</span></button>`:''}
          ${owner?`<button class="button button-light button-wide" id="copy-link">Copy calendar link <span>⧉</span></button>`:`<button class="button button-light button-wide" id="share-calendar">Share this calendar <span>↗</span></button><button class="text-button" id="copy-link">Copy link</button>`}
          ${owner && !calendar.review?`<div class="share-tools"><button class="button button-light" id="story-picture">Save story picture</button><button class="button button-light" id="daily-reminder">9 AM reminder</button></div>`:''}
          ${owner && (!calendar.review || calendar.hasCountdown) ? `<a class="text-button" href="/countdown?calendar=${calendar.id}">${calendar.hasCountdown ? 'Manage my private countdown' : calendar.appearance.goldCalendar ? 'Write a private countdown for one person' : 'Make a private countdown · $7.99'} →</a>` : ''}
          ${owner?`<p class="calendar-code">Calendar code <strong>${calendarCode()}</strong></p>`:''}
          ${openToday?`<button class="ready-note" data-open-door="${openToday.number}">✦ Door ${openToday.number} has a note for you <span>Open →</span></button>`:''}
          ${calendar.review&&owner?`<button class="button button-light button-wide" id="review-all">${calendar.filledCount?`Read all ${pluralNotes(calendar.filledCount)} →`:'Read all notes →'}</button>`:''}
          <div id="snowflake-rewards"></div>
          ${owner ? '<a class="text-button" href="mailto:hello@adventwithfriends.giving?subject=Calendar%20feedback">Give feedback on creating your calendar</a>' : ''}
          <p class="create-reassurance">${calendar.review?'Christmas memories · calendar now read-only':'Free notes · Up to 3 gifts per friend'}</p>
          <div class="sidebar-small-actions"><button class="text-button" id="owner-help">${uiIcon("key")} ${owner?(localGet(`hf-recovery-${calendar.id}`)?'Save my recovery code':'Open on another device'):'I made this calendar'}</button>${owner?'<button class="text-button danger-text" id="delete-calendar">Delete calendar</button>':''}${owner && localGet(`hf-purchase-${calendar.id}`)?'<button class="text-button" id="check-purchase">Check my purchase</button>':''}</div>
        </section>
        ${boutiqueCard()}
        <div class="sidebar-return"><span>Make a little Christmas of your own.</span><button class="text-button" id="make-one">Make my calendar →</button></div>
      </aside>
      <section class="calendar-extras" aria-label="Your Christmas village and keepsakes"></section>
      <div class="share-url"><span>SHARE THE MAGIC</span><code>${escapeHTML(calendarLink())}</code><button class="text-button" id="copy-link-bottom">Copy link</button></div>
    </div>`;
  document.querySelectorAll("[data-open-door]").forEach((button) => button.addEventListener("click", () => onDoor(Number(button.dataset.openDoor))));
  document.querySelectorAll(".door-button").forEach((button) => button.addEventListener("click", () => onDoor(Number(button.dataset.door))));
  document.querySelector("#today-invite")?.addEventListener("click", () => owner ? openInviteDialog(today.number) : onDoor(today.number));
  document.querySelector("#wall-invite")?.addEventListener("click", shareCalendar);
  document.querySelector("#share-calendar")?.addEventListener("click", shareCalendar);
  document.querySelector("#copy-link").addEventListener("click", copyCalendarLink);
  document.querySelector("#copy-link-bottom").addEventListener("click", copyCalendarLink);
  document.querySelector("#story-picture")?.addEventListener("click", makeStoryPicture);
  document.querySelector("#daily-reminder")?.addEventListener("click", downloadReminder);
  document.querySelector("#make-one").addEventListener("click", () => { history.pushState({}, "", "/#make-calendar"); home(); document.querySelector("#make-calendar").scrollIntoView({ behavior: "smooth" }); });
  document.querySelector("#owner-help").addEventListener("click", () => owner ? recoveryInfo() : ownerLogin());
  document.querySelector("#delete-calendar")?.addEventListener("click", deleteCalendar);
  document.querySelector('#fill-next')?.addEventListener('click', () => {
    if (calendar.review) return showToast('This calendar is in review mode now.');
    const empty = nextEmptyDoor();
    if (empty) onDoor(empty.number); else showToast('Every gift already has a little note!');
  });
  bindBoutique();
  document.querySelector("#check-purchase")?.addEventListener("click",()=>showPurchaseStatus(localGet(`hf-purchase-${calendar.id}`)));
  renderGrowth();
  mountCalendarSurprises();
  document.querySelector("#review-all")?.addEventListener("click", reviewAll);
  if (owner && !calendar.review) eveningReminder(document.querySelector('#daily-reminder')?.parentElement);
  window.reciprocal?.board();
  window.mountSnowflakeRewards?.();
}

function renderDoor(door) {
  return renderGift(door.number, { door, short: calendarLength() === 12 });
}

async function onDoor(number) {
  const door = calendar.doors.find((item) => item.number === number);
  if (!door) return;
  if (calendar.owner && door.unlocked) {
    if (calendar.opened.includes(number) && door.note) return showNote(door.note);
    return unwrapDoor(door);
  }
  if (door.note) return showNote(door.note);
  if (door.filled) return showToast(door.unlocked ? `This note is ready for ${calendar.ownerName} to read.` : `A little note is waiting. This door opens on December ${decemberDay(number)}.`);
  if (calendar.review) return showToast("This calendar is closed for the season.");
  // Owner reached an empty door. Filled doors already returned above, so there is no
  // "already has a note" case to preserve here. Point the maker at the invite instead of
  // letting them fill their own calendar (the API rejects it too).
  if (calendar.owner) return openInviteDialog(number);
  if (calendar.doors.filter(d => d.mine).length >= 3) return showToast("You’ve already sent three gifts to this calendar.");
  showNoteForm(number);
}

function showNoteForm(number, gift = null) {
  openModal(`
    <button class="modal-close" aria-label="Close">×</button><p class="eyebrow">DECEMBER ${decemberDay(number)} · DOOR ${number}</p><h2>Fill door ${number}</h2><p class="modal-subtitle">Pick a sticker and add your words. ${escapeHTML(calendar.ownerName)} can read this starting December ${decemberDay(number)}.</p>
    <form id="note-form" class="note-form">
      <label class="field-label">Choose a little sticker</label><div class="sticker-options">${stickers.map((sticker, index) => `<label class="sticker-choice"><input type="radio" name="sticker" aria-label="${stickerLabel(sticker)}" value="${sticker}" ${index === 0 ? "checked" : ""}><span>${renderSticker(sticker)}</span></label>`).join("")}</div>
      <label class="field-label" for="note-body">Your note <span class="field-hint">Up to 200 characters</span></label><textarea id="note-body" name="body" rows="4" placeholder="A favorite memory, a thank-you, or something you love about them…"></textarea><div class="note-writing-tools"><button type="button" class="text-button" id="suggest-note">Need an idea?</button><div class="character-count"><span id="note-count">0</span> / 200</div></div><p id="note-idea" hidden aria-live="polite"></p>
      <details class="promise-details" id="voice-details"><summary>Add a 30-second voice gift <span>Optional · your own voice</span></summary><div class="voice-recorder-mount"><p>Checking voice recording…</p></div></details>
      <label class="field-label" for="author-name">Who’s it from?</label><input class="text-input" id="author-name" name="authorName" maxlength="40" autocomplete="nickname" placeholder="Your name" aria-describedby="signature-hint" value="${escapeHTML(localGet("hf-signature") || "")}"><label class="check-label"><input type="checkbox" name="anonymous" id="anonymous"><span>Keep me anonymous</span></label><p class="signature-hint" id="signature-hint" role="status"></p>
      <details class="promise-details"><summary>Make a little promise <span>Optional · a shared adventure</span></summary><p>A small plan to do together. It stays secret until the door opens. Both confirm it later to collect a memory stamp.</p><input class="text-input" name="promise" maxlength="100" placeholder="Hot cocoa and a movie night!" /></details>
      <details class="promise-details"><summary>Add music for your friend <span>Optional · song, playlist or beat</span></summary><p>Paste a VoiceToSong gift link, a Spotify or Apple Music playlist, or a BeatMaker share link. Choose a link that lasts until the door opens.</p><a class="button button-light" href="https://voicetosong.org/music-gift/" target="_blank" rel="noopener noreferrer">Create a song on VoiceToSong ↗</a> <a class="button button-light music-maker-link" href="https://aibeatmaker.org/#studio" target="_blank" rel="noopener noreferrer">Create a beat on BeatMaker ↗</a><p>Copy the finished gift’s share link and paste it here. Never paste an order or checkout link.</p><label class="field-label" for="music-link">Music link</label><input class="text-input" type="url" id="music-link" name="playlistUrl" maxlength="4096" placeholder="https://aibeatmaker.org/?beat=…" /></details>
      <details class="promise-details"><summary>Add a kindness invitation <span>Optional · a little good together</span></summary><p>An invitation, never an obligation. It stays secret until the gift opens.</p><label class="field-label" for="kindness-id">Choose an invitation</label><select class="text-input" name="kindnessId" id="kindness-id"><option value="">No kindness invitation</option><option value="thank-you">Send a thoughtful thank-you</option><option value="help-neighbor">Make someone’s day easier</option><option value="feeding-america">Explore giving with Feeding America</option></select><p class="external-note">Charitable giving is optional and happens on the charity’s official site. We do not collect or verify donations.</p></details>
      <details class="promise-details" open><summary>Preview gift wrapping <span>Classic is free</span></summary><div class="wrapping-picker"><p>Loading extra wrapping…</p></div></details>
      <p class="note-draft-status" role="status">Your text can be saved on this device while you finish.</p><button class="text-button" id="discard-note-draft" type="button">Clear this draft</button>
      <button class="button button-primary button-wide" type="submit">Leave it behind door ${number} <span>✦</span></button>
    </form>`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  const textarea = modalContent.querySelector("textarea");
  const ideas = [
    "Thank them for something small they probably forgot they did.",
    "Finish this thought — I still laugh about the time we…",
    "What would you do together if you had one snowy afternoon?",
    "Wish them something specific for the year ahead.",
    "Which song always takes you back to a day together?"
  ];
  let idea = 0;
  modalContent.querySelector('#suggest-note').onclick = event => {
    const hint = modalContent.querySelector('#note-idea');
    hint.hidden = false;
    hint.textContent = ideas[idea++ % ideas.length];
    const starters = document.createElement('span');
    starters.className = 'note-starters';
    for (const phrase of ['I still smile about', 'Thank you for', 'Next year, let’s']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = phrase + '…';
      button.onclick = () => {
        const addition = (textarea.value && !/\s$/.test(textarea.value) ? ' ' : '') + phrase + ' ';
        if ([...textarea.value + addition].length > 200) return showToast('Make room for a few more words first.');
        textarea.value += addition;
        textarea.dispatchEvent(new Event('input', {bubbles:true}));
        textarea.focus();
      };
      starters.append(button);
    }
    hint.append(starters);
    event.currentTarget.textContent = 'Another idea';
    textarea.focus();
  };
  let voiceEditor;
  mountWrappingPicker(modalContent.querySelector('#note-form'),number);
  const voiceMount = modalContent.querySelector('.voice-recorder-mount');
  getSurpriseFeatures().then(features => {
    if (!voiceMount.isConnected) return;
    if (features.voice) { voiceEditor = mountVoiceRecorder(voiceMount, gift?.recording); modalContent.querySelector('#note-form').hfVoice=voiceEditor; }
    else voiceMount.textContent = 'Voice gifts are temporarily unavailable. You can still send a text note.';
  }).catch(() => { if (voiceMount.isConnected) voiceMount.textContent = 'Voice recording could not load. Please try again or use text.'; });
  textarea.addEventListener("input", () => { modalContent.querySelector("#note-count").textContent = [...textarea.value].length; });
  const anonymous = modalContent.querySelector("#anonymous");
  const authorName = modalContent.querySelector("#author-name");
  const updateSignature = () => {
    authorName.required = !anonymous.checked;
    modalContent.querySelector('#signature-hint').textContent = anonymous.checked
      ? 'Anonymous is on. You can type a name, but it won’t be sent. Uncheck to sign your note.'
      : 'Your name will appear with this note. Choose anonymous to keep it hidden.';
  };
  anonymous.addEventListener("change", updateSignature);
  updateSignature();
  const noteForm = modalContent.querySelector('#note-form');
  watchTaskStart(noteForm, 'calendar_note');
  rememberNoteDraft(noteForm,number,!gift);
  if (gift) {
    textarea.value = gift.message;
    if (gift.playlistUrl) noteForm.elements.playlistUrl.value = gift.playlistUrl;
    if (gift.kindnessId) noteForm.elements.kindnessId.value = gift.kindnessId;
    const section = gift.recording ? voiceMount : gift.playlistUrl ? noteForm.elements.playlistUrl : noteForm.elements.kindnessId;
    if (gift.recording || gift.playlistUrl || gift.kindnessId) section.closest('details').open = true;
    textarea.dispatchEvent(new Event('input',{bubbles:true}));
    modalContent.querySelector('h2').textContent = `For ${calendar.ownerName} · December ${24-calendar.length+number}`;
  }
  modalContent.querySelector("#note-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    const signature = form.get("anonymous") ? "" : String(form.get("authorName") || "").trim();
    if (!form.get("anonymous") && !signature) return showToast("Add your name or choose anonymous.");
    if (gift?.recording && !voiceEditor) return showToast('Wait for the recording to load before sending.');
    if (voiceEditor?.busy) return showToast('Stop recording and wait for the preview before sending.');
    const recording = voiceEditor?.blob;
    const body = String(form.get("body") || "").trim() || (recording ? 'A Christmas message, in my own voice.' : '');
    if (!body) return showToast("Write a little note or record a voice gift first.");
    if ([...body].length > 200) return showToast("Keep your note to 200 characters or fewer.");
    if (signature) localSet("hf-signature", signature);
    busy = true;
    button.disabled = true;
    button.textContent = "Saving your note…";
    try {
      const savedNote = await api(`calendars/${encodeURIComponent(calendar.id)}/notes`, { method: "POST", headers: { "x-writer-token": writerToken(), ...(ownerToken(calendar.id) ? { authorization: `Bearer ${ownerToken(calendar.id)}` } : {}) }, body: JSON.stringify({ door: number, sticker: form.get("sticker"), body, authorName: signature, anonymous: Boolean(form.get("anonymous")), promise: form.get("promise") || "", playlistUrl: form.get("playlistUrl") || "", kindnessId: form.get('kindnessId') || '', wrapping:event.currentTarget.hfWrapping?.selection(), writerToken: writerToken() }) });
      reportSiteEvent("note_created", { door: number });
      reportSiteEvent('task_complete', { operation: 'calendar_note' });
      localSet(draftKey(calendar.id),'');
      clearCheckoutVoice(calendar.id);
      if (recording) {
        button.textContent = 'Wrapping your voice gift…';
        try { await uploadVoice(savedNote.id, recording); }
        catch { await loadCalendar(calendar.id); retryVoiceUpload(savedNote.id, recording, number); return; }
      }
      modal.close();
      showToast("Your little note is tucked away. Thank you!");
      await loadCalendar(calendar.id);
      openSentNote(number);
      window.showSnowflakeReward?.(savedNote.reward);
    } catch (error) {
      showToast(error.message);
      button.disabled = false;
      button.innerHTML = `Leave it behind door ${number} <span>✦</span>`;
    } finally { busy = false; }
  });
}

function showNote(note, fresh = false) {
  const ownNote = calendar?.doors.some(door => door.mine && door.note?.id === note.id);
  const canReport = Boolean(calendar?.owner && note.id && !ownNote);
  const canWithdraw = ownNote && !calendar.review && !calendar.opened.includes(note.door);
  const report = note.report && canReport ? `<span class="report-receipt">${note.report.status === 'reviewed' ? 'Reviewed' : 'Pending review'} · ${escapeHTML(note.report.id.slice(0,8))}<br><a href="mailto:hello@adventwithfriends.giving?subject=Report%20${encodeURIComponent(note.report.id)}">Contact support</a></span>` : canReport ? `<button type="button" class="text-button report-button" id="report-note">${uiIcon("flag")} Report this note</button>` : '';
  const options = canReport || canWithdraw ? `<details class="note-more"><summary aria-label="More note options">More <span aria-hidden="true">⋯</span></summary><div class="note-more-panel">${report}<button type="button" class="text-button report-button" id="remove-note">${uiIcon("trash")} ${canReport ? 'Remove gift' : 'Withdraw note'}</button></div></details>` : '<span class="letter-lines">✦ &nbsp; ✧ &nbsp; ✦</span>';
  openModal(`<button class="modal-close" aria-label="Close">×</button><div class="letter-top"><span>${renderSticker(note.sticker)}</span>${options}</div><p class="eyebrow">A LITTLE NOTE, JUST FOR YOU</p><h2>${note.door ? `Door ${note.door}` : "A note from a friend"}</h2><div class="letter-paper" data-clarity-mask="true"><p>${escapeHTML(note.body).replace(/\n/g, "<br>")}</p>${note.promise ? `<div class="promise-card"><span>OUR LITTLE PROMISE</span><strong>${escapeHTML(note.promise)}</strong></div>` : ""}${playlistMarkup(note.playlistUrl)}<div class="letter-signature">With love,<br><strong>${escapeHTML(note.author || "A friend")}</strong></div></div><div class="reply-mount"></div>`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  renderReaction(note);
  renderReply(note);
  window.reciprocal?.note(note, fresh);
  if (calendar.owner && note.door && calendar.opened.includes(note.door)) {
    const left = calendarLength() - calendar.filledCount;
    const actions = document.createElement('section');
    actions.className = 'moment-actions';
    actions.innerHTML = `<div><div class="moment-tree"><img src="${sceneImage(calendar.appearance?.scene,true)}" alt="">${fresh ? '<b aria-hidden="true">+1</b>' : ''}</div><span>
      <strong>${fresh ? 'A new ornament on your tree!' : 'Your Christmas village'}</strong>
      ${calendar.filledCount} lit · ${calendar.opened.length} of ${calendarLength()} ornaments</span></div>
      <button class="button button-primary" id="jump-reply">Write back</button>
      <button class="button button-light" id="share-moment">Share moment</button>
      <small>The picture keeps your note and names private.</small>
      ${left && !calendar.review ? `<button class="text-button" id="next-invite">Invite friends · ${left} ${left === 1 ? 'gift' : 'gifts'} left →</button>` : ''}`;
    modalContent.querySelector('.letter-paper').after(actions);
    if (fresh && !calendar.review) eveningReminder(actions, true);
    actions.querySelector('#jump-reply').onclick = () => modalContent.querySelector('#owner-reply').focus();
    actions.querySelector('#share-moment').onclick = event => shareMoment(note.door,event.currentTarget);
    actions.querySelector('#next-invite')?.addEventListener('click', () => openInviteDialog());
  }
  const surpriseMount = document.createElement('div'); surpriseMount.className = 'note-surprises';
  modalContent.querySelector('.reply-mount').before(surpriseMount);
  bindNoteSurprises(note);
  if(note.wrapping&&premiumArt(note.wrapping)) {
    const banner=document.createElement('div');banner.className='premium-note-banner';
    banner.innerHTML=`<img src="${premiumArt(note.wrapping)}" alt="" width="76" height="76"><div><strong>${escapeHTML(premiumScenes[note.wrapping.scene]?.name||premiumStyles[note.wrapping.sku].name)}</strong><span>A special wrapping, chosen for this note.</span></div>`;
    modalContent.querySelector('.letter-paper').before(banner);
    const replay=document.createElement('button');replay.className='text-button replay-premium';replay.textContent='Enjoy this reveal again';
    replay.onclick=()=>playPremiumReveal({number:note.door,wrapping:note.wrapping},()=>showNote(note));banner.append(replay);
  }
  renderPromise(note);
  offerChristmasWish(note.door);
  modalContent.querySelector("#remove-note")?.addEventListener("click", () => {
    const id = calendar.id;
    openModal(`<h2>${canReport ? 'Remove this gift?' : 'Withdraw this note?'}</h2>
      <p class="modal-subtitle">This permanently deletes the note, voice, reply and any attached promise. ${note.wrapping ? 'Used wrapping credits won’t be restored.' : ''}${calendar.review ? '' : ' Another friend can fill this day.'}</p>
      <button class="button button-primary button-wide" id="confirm-remove">Yes, delete this note</button>
      <button class="text-button centered" id="keep-note">Keep the note</button><p role="alert"></p>`);
    modalContent.querySelector('#keep-note').onclick = () => showNote(note);
    modalContent.querySelector('#confirm-remove').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await api(`calendars/${id}/notes/${note.id}`, { method:'DELETE', headers:paymentHeaders() });
        if (calendar?.id !== id) return;
        modal.close();
        await loadCalendar(id);
        showToast('Note removed.');
      } catch (error) {
        button.disabled = false;
        if (button.isConnected) modalContent.querySelector('[role=alert]').textContent = error.message;
      }
    };
  });
  window.mountPostSendOffers?.(note);
  mountSongHandoff(note);
  modalContent.querySelector("#report-note")?.addEventListener("click", () => reportNote(note));
}

async function reviewAll() {
  try {
    const result = await api(`calendars/${encodeURIComponent(calendar.id)}/review`, { headers: { authorization: `Bearer ${ownerToken(calendar.id)}` } });
    const notes = result.notes;
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A CHRISTMAS TO REMEMBER</p><h2>All your little notes</h2><p class="modal-subtitle">${notes.length?`${pluralNotes(notes.length)} saved from your friends this Christmas.`:'Your Christmas review is ready.'}</p><div class="review-list" data-clarity-mask="true">${notes.length ? notes.map((note) => `<article class="review-note"><div><span>${renderSticker(note.sticker)}</span><small>DOOR ${note.door} · FROM ${escapeHTML(note.author || "A friend")}</small></div><p>${escapeHTML(note.body).replace(/\n/g, "<br>")}</p>${note.promise ? `<aside>${escapeHTML(note.promise)}</aside>` : ""}${playlistMarkup(note.playlistUrl)}${note.ownerReply ? `<aside>YOUR REPLY: ${escapeHTML(note.ownerReply)}</aside>` : ""}</article>`).join("") : `<p class="empty-review">No notes were tucked away this year. The calendar is still yours to keep.</p>`}</div>`);
    modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
    mountBooklet(notes);
  } catch (error) { showToast(error.message); }
}

async function reportNote(note) {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">HELP KEEP THIS COZY</p><h2>Report this note</h2><p class="modal-subtitle">Support can review this note. Check its status under More. Removing the gift also deletes the report.</p><form id="report-form" class="note-form"><label class="radio-line"><input type="radio" name="reason" value="unkind" checked> Unkind or hurtful</label><label class="radio-line"><input type="radio" name="reason" value="spam"> Spam</label><label class="radio-line"><input type="radio" name="reason" value="other"> Something else</label><button class="button button-primary button-wide">Send report</button></form>`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  modalContent.querySelector("#report-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    try {
      note.report = await api("notes/report", { method: "POST", headers: {authorization: `Bearer ${ownerToken(calendar.id)}`}, body: JSON.stringify({ noteId:note.id, reason }) });
      reportSiteEvent("note_reported", { reason });
      modal.close();
      showToast(`Thanks for helping keep it kind. Report ${note.report.id.slice(0,8)} · Pending review. Check More for updates.`);
    }
    catch (error) { showToast(error.message); }
  });
}

function openSentNote(doorNumber) {
  if (!calendar) return;
  const ownDoor = calendar.doors.find((door) => door.number === doorNumber && door.mine && door.note);
  // A friend may fill three doors. Asking for the second and third note right here is what
  // actually fills a calendar: 24 doors / 3 notes per friend = 8 friends, and one note per
  // visitor never gets there.
  const mineCount = calendar.doors.filter((door) => door.mine).length;
  const nextEmpty = nextEmptyDoor();
  const canAddAnother = mineCount < 3 && Boolean(nextEmpty) && !calendar.review;
  const primary = canAddAnother
    ? `<button class="button button-primary button-wide" id="modal-add-another">Leave another note (${mineCount + 1}/3) <span>→</span></button>`
    : `<button class="button button-primary button-wide" id="modal-make-calendar">I want to make one too <span>→</span></button>`;
  openModal(`<button class="modal-close" aria-label="Close">×</button><div class="sent-art">${uiIcon("mail")}</div><p class="eyebrow">DELIVERED WITH A LITTLE LOVE</p><h2>Your note is tucked away!</h2><p class="modal-subtitle">${escapeHTML(calendar.ownerName)} can read this starting December ${decemberDay(doorNumber)}.${canAddAnother ? " You can fill up to three doors — each one is a separate surprise." : ""}</p>${primary}${canAddAnother ? `<button class="text-button centered" id="modal-make-calendar">Make a calendar of my own →</button>` : ""}${ownDoor ? `<button class="text-button centered" id="reread-my-note">Reread my note</button>` : ""}`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  modalContent.querySelector("#modal-make-calendar").addEventListener("click", () => { modal.close(); history.pushState({}, "", "/#make-calendar"); home(); document.querySelector("#make-calendar").scrollIntoView({ behavior: "smooth" }); });
  modalContent.querySelector("#modal-add-another")?.addEventListener("click", () => {
    modal.close();
    const target = nextEmptyDoor();
    if (target) showNoteForm(target.number);
  });
  modalContent.querySelector("#reread-my-note")?.addEventListener("click", () => { modal.close(); showNote(ownDoor.note); });
  window.reciprocal?.sent(ownDoor?.note);
  window.mountPostSendOffers?.(ownDoor?.note);
  mountSongHandoff(ownDoor?.note);
}

function shareCalendar() { openInviteDialog(); }

function openInviteDialog(doorNumber = null, party = false) {
  const url = calendarLink() + (party ? '?party=sweaters' : doorNumber ? `?door=${doorNumber}` : '');
  const remaining = calendarLength() - calendar.filledCount;
  const invitation = doorNumber ? `Will you leave me a Christmas note for December ${decemberDay(doorNumber)}?` :
    `I have ${remaining} ${remaining === 1 ? 'gift' : 'gifts'} left to fill. Pick a day on my Christmas calendar and leave me a surprise!`;
  // Owner shares the invitation written for the friend receiving it; a guest sharing someone
  // else's calendar must not claim authorship of it.
  const shareText = party ? 'Which Christmas sweater would you wear? Pick your favorite in our sweater party!' : calendar.mode === 'story' ? 'Read The Star We Made with me: one Christmas chapter a day. Choose together what happens next.' : calendar.owner ? invitation
    : `Leave a note behind a door on ${calendar.ownerName}’s advent calendar — they’ll open it on that day.`;
  const shareData = { title: `${calendar.ownerName}’s Advent Calendar`, text: calendar.mode === 'story' ? shareText : `${calendarDateSpan()} · ${shareText}`, url };
  const canShare = navigator.share && (!navigator.canShare || navigator.canShare(shareData));
  const title = party ? 'Invite friends to vote.' : calendar.mode === 'story' ? 'Invite friends into the story.' : doorNumber ? `Door ${doorNumber} needs a friend.` : 'Invite your friends.';
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">ONE LINK · A LITTLE CHRISTMAS TOGETHER</p><h2>${title}</h2><p class="modal-subtitle">${calendar.mode === 'story' ? 'Send this link so friends can read and choose with you.' : escapeHTML(shareText)}</p><label class="field-label" for="invite-link">Invitation link</label><input class="text-input invite-link" id="invite-link" value="${escapeHTML(url)}" readonly><div class="invite-actions"><button type="button" class="button button-primary button-wide" id="invite-copy">Copy invitation link →</button>${canShare ? '<button type="button" class="button button-light button-wide" id="invite-system">Share with another app ↗</button>' : ''}<button type="button" class="text-button centered" id="invite-message">Copy invitation with message</button></div>${!party && calendar.owner && calendar.mode !== 'story' ? '<button type="button" class="text-button centered" id="invite-poster">Share a Story poster →</button>' : ''}<p class="invite-status" id="invite-status" role="status">Anyone with this link can open the calendar. Keep your recovery code private.</p>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#invite-poster')?.addEventListener('click', makeStoryPicture);
  const status = modalContent.querySelector('#invite-status');
  modalContent.querySelector('#invite-message').onclick = async () => {
    const message = `${shareData.text} ${url}`;
    try { await navigator.clipboard.writeText(message); status.textContent = 'Message and link copied.'; }
    catch { status.textContent = message; }
  };
  modalContent.querySelector('#invite-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); reportSiteEvent("link_copied"); status.textContent = 'Link copied. Paste it into a message to your friends.'; }
    catch { const input = modalContent.querySelector('#invite-link'); input.focus(); input.select(); status.textContent = 'Select and copy this link, then send it to your friends.'; }
  };
  modalContent.querySelector('#invite-system')?.addEventListener('click', async () => {
    status.textContent = 'Opening your sharing options…';
    try { await navigator.share(shareData); reportSiteEvent("calendar_shared"); status.textContent = 'Your sharing options are closed. You can still copy the link here.'; }
    catch (error) { status.textContent = error.name === 'AbortError' ? 'Sharing was canceled. You can copy the link here.' : 'Sharing was unavailable. Copy the link instead.'; }
  });
}

async function copyCalendarLink() {
  try { await navigator.clipboard.writeText(calendarLink()); reportSiteEvent("link_copied"); showToast("Calendar link copied!"); }
  catch { openModal(`<button class="modal-close" aria-label="Close">×</button><h2>Copy your calendar link</h2><p class="modal-subtitle">Tap and hold the link to copy it.</p><input class="text-input copy-fallback" value="${escapeHTML(calendarLink())}" readonly>`); modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close()); modalContent.querySelector("input").select(); }
}

function enterCalendarCode() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">FIND A FRIEND'S CALENDAR</p><h2>Enter a calendar code</h2><p class="modal-subtitle">Type the code on your friend's story picture. The dashes are optional.</p><form id="calendar-code-form" class="note-form"><label class="field-label" for="calendar-code-input">Calendar code</label><input class="text-input" id="calendar-code-input" name="code" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="ABCD-EF12-3456-7890" required><button class="button button-primary button-wide">Open calendar →</button></form>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#calendar-code-form').onsubmit = event => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') || '').replace(/[\s-]/g, '').toLowerCase();
    if (!/^[a-f0-9]{16}$/.test(code)) return showToast('Enter the 16 letters and numbers from the picture.');
    modal.close();
    history.pushState({}, '', `/calendar/${code}`);
    loadCalendar(code);
    window.scrollTo({top: 0, behavior: 'instant'});
  };
  modalContent.querySelector('#calendar-code-input').focus();
}

function downloadReminder() {
  if (!calendar?.owner) return;
  const year = calendar.year;
  const firstDay = String(decemberDay(1)).padStart(2, "0");
  const url = calendarLink();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Advent With Friends//Daily Reminder//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:advent-${calendar.id}-${year}@adventwithfriends.giving`, `DTSTAMP:${stamp}`,
    `DTSTART:${year}12${firstDay}T090000`, `DTEND:${year}12${firstDay}T091000`, `RRULE:FREQ=DAILY;COUNT=${calendarLength()}`,
    calendar.mode === 'story' ? 'SUMMARY:Read The Star We Made' : 'SUMMARY:Open an Advent With Friends gift', calendar.mode === 'story' ? 'DESCRIPTION:Read a Christmas chapter and choose the next little turn.' : 'DESCRIPTION:Open one gift each morning.', `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR', ''
  ].join('\r\n');
  const downloadUrl = URL.createObjectURL(new Blob([ics], {type: 'text/calendar;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = downloadUrl; link.download = `advent-friends-${year}-reminder.ics`; link.click();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000);
  showToast('Add the downloaded event to your calendar for a 9 AM daily reminder.');
}

async function ownerLogin() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">WELCOME BACK, CALENDAR MAKER</p><h2>Open your calendar</h2><p class="modal-subtitle">Enter the recovery code or password saved when you made this calendar.</p><form id="owner-login-form" class="note-form"><label class="field-label" for="login-password">Recovery code or password</label><input class="text-input" type="password" id="login-password" name="password" required autocomplete="current-password"><button class="button button-primary button-wide">Open as owner <span>→</span></button></form>`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  modalContent.querySelector("#owner-login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    try {
      const result = await api(`calendars/${encodeURIComponent(calendar.id)}/owner-session`, { method: "POST", body: JSON.stringify({ password }) });
      localSet(`hf-owner-${calendar.id}`, result.ownerToken);
      modal.close();
      await loadCalendar(calendar.id);
      showToast("You’re back in your calendar!");
    } catch (error) { showToast(error.message); }
  });
}

function recoveryInfo() {
  const code = localGet(`hf-recovery-${calendar.id}`);
  openModal(`<button class="modal-close" aria-label="Close">×</button><div class="sent-art">${uiIcon("key")}</div><p class="eyebrow">YOUR CALENDAR IS SAVED</p><h2>Open it on another device</h2><p class="modal-subtitle">Open your calendar link on the other device, tap “I made this calendar”, then enter your private recovery code or password.</p>${code ? `<label class="field-label" for="saved-recovery-code">Your private recovery code</label><input class="text-input" id="saved-recovery-code" value="${escapeHTML(code)}" readonly><button class="button button-primary button-wide" id="copy-recovery-code">Copy recovery code</button>` : `<p class="modal-subtitle">${calendar.recoveryAvailable ? 'Use the password you chose when creating this calendar.' : 'This older calendar has no recovery password yet.'}</p><button class="button button-primary button-wide" id="create-recovery-code">${calendar.recoveryAvailable ? 'Make a new recovery code' : 'Create a recovery code'}</button>`}<p class="modal-subtitle recovery-warning">Keep this code private. Anyone with your link and code could open your calendar as its maker.</p><button class="text-button centered" id="recovery-done">Done</button>`);
  modalContent.querySelector(".modal-close").addEventListener("click", () => modal.close());
  modalContent.querySelector("#recovery-done").addEventListener("click", () => modal.close());
  modalContent.querySelector('#copy-recovery-code')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); showToast('Recovery code copied. Keep it private.'); }
    catch { modalContent.querySelector('#saved-recovery-code').select(); showToast('Select and copy the recovery code.'); }
  });
  modalContent.querySelector('#create-recovery-code')?.addEventListener('click', async () => {
    const newCode = randomToken().slice(0, 16);
    try {
      await api(`calendars/${encodeURIComponent(calendar.id)}/recovery-password`, {method:'POST', headers:{authorization:`Bearer ${ownerToken(calendar.id)}`}, body:JSON.stringify({password:newCode})});
      localSet(`hf-recovery-${calendar.id}`, newCode);
      calendar.recoveryAvailable = true;
      recoveryInfo();
    } catch (error) { showToast(error.message); }
  });
}

async function deleteCalendar() {
  if (!confirm("Delete this calendar and all of its notes? This can’t be undone.")) return;
  try {
    await api(`calendars/${encodeURIComponent(calendar.id)}`, { method: "DELETE", headers: { authorization: `Bearer ${ownerToken(calendar.id)}` } });
    localSet(`hf-owner-${calendar.id}`, "");
    history.pushState({}, "", "/");
    showToast("Your calendar has been deleted.");
    home();
  } catch (error) { showToast(error.message); }
}

function route() {
  if (/^\/code\/?$/.test(location.pathname)) { home(); enterCalendarCode(); return; }
  if (/^\/wallet\/?$/.test(location.pathname)) { showWalletPage(); reportPageView(); return; }
  if (/^\/play\/?$/.test(location.pathname)) { renderPlayground(); reportPageView(); return; }
  if (/^\/pricing\/?$/.test(location.pathname)) { renderPricing(); reportPageView(); return; }
  const match = location.pathname.match(/^\/calendar\/([a-zA-Z0-9-]+)\/?$/);
  if (match) loadCalendar(decodeURIComponent(match[1]));
  else home();
}

window.addEventListener("popstate", () => { if (modal.open) modal.close(); route(); });
modal.addEventListener("click", (event) => { if (event.target === modal) modal.close(); });
modal.addEventListener('close', () => { if (!modal.open) { surpriseCleanup(); surpriseCleanup = () => {}; } });

const dailyPrompts = ['Send someone a little thank-you.', 'Make yourself a cozy drink.', 'Share a favorite winter memory.', 'Leave a kind note for a friend.', 'Play your favorite holiday song.', 'Take a peaceful winter walk.', 'Tell someone what makes them special.', 'Make a tiny paper snowflake.', 'Read a story under a blanket.', 'Share a funny memory.', 'Offer someone a helping hand.', 'Take a photo of something festive.', 'Make time for a friend.', 'Try a cozy holiday recipe.', 'Give someone a sincere compliment.', 'Enjoy five quiet minutes.', 'Send a song to someone you miss.', 'Make a small handmade gift.', 'Notice three things you appreciate.', 'Ask a friend about their favorite tradition.', 'Share a smile or a kind message.', 'Plan something lovely for the new year.', 'Thank someone who helped you.', 'Celebrate the little moments you shared.'];
function renderGrowth() {
  const doorCount = calendarLength();
  const doors = calendar.doors.filter((door) => door.number <= doorCount);
  const count = (calendar.opened || []).length;
  const section = document.createElement('section');
  section.className = `town ${count === doorCount ? 'golden-town' : ''}`;
  section.innerHTML = `<div class="town-heading"><p class="eyebrow">BUILT WITH LITTLE ACTS OF LOVE</p><h2>Your little Christmas village</h2></div>${winterScene(doors, calendar.opened || [], calendar.theme, calendar.appearance?.scene)}<div class="town-progress"><span><strong>${calendar.filledCount}/${doorCount}</strong> village lights glowing</span><span><strong>${count}/${doorCount}</strong> tree treasures</span></div>${count === doorCount ? '<p class="town-snow">Your golden Christmas is here.</p>' : '<p>Every note lights a window. Every opened door decorates the tree.</p>'}`;
  document.querySelector('.calendar-extras').append(section);
  if (calendar.owner && calendar.appearance?.goldCalendar) {
    const choose = document.createElement('button');
    choose.className = 'button button-light';
    choose.textContent = 'Change village scene';
    choose.onclick = chooseVillageScene;
    section.querySelector('.town-heading').after(choose);
  }
  renderSnowman();
  const now = dateInTimezone(calendar.timezone);
  if(now.year === calendar.year && now.month === 12 && now.day >= decemberDay(1) && now.day <= 24) {
    const prompt = document.createElement('p'); prompt.className='daily-prompt'; prompt.textContent=`December ${now.day} · ${dailyPrompts[now.day-1]}`; section.append(prompt);
  }
  if(calendar.owner && calendar.review) {
    const button=document.createElement('button'); button.className='button button-light';button.textContent=`Save our ${doorCount} days poster`;button.onclick=makePoster;section.append(button);
  }
}
function unwrapDoor(door) {
  const current = calendar;
  const finish = async () => {
    const number = door.number;
    const fresh = !current.opened.includes(number);
    let openResult;
    if (fresh) {
      openModal(`<p role="status">Opening your gift…</p>`);
      const pending = modalContent.firstElementChild;
      try {
        openResult = await api(`calendars/${current.id}/open`, { method: 'POST', headers: { 'x-writer-token': writerToken(), authorization: `Bearer ${ownerToken(current.id)}` }, body: JSON.stringify({door:number,noteId:door.note?.id || null}) });
      } catch (error) {
        // The failed open attempt reports task_fail; door_opened stays one per real open.
        reportSiteEvent('task_fail', { operation: 'open_gift' });
        if (pending.isConnected) { modal.close(); showToast(error.message); }
        return;
      }
      if (current !== calendar) return;
      if (!current.opened.includes(number)) current.opened.push(number);
      reportSiteEvent('door_opened', {door:number});
      renderCalendar();
      if (!pending.isConnected || !modal.open) return;
    }
    if (door.note) {
      showNote(door.note, fresh);
      if (fresh) {
        recordOpeningDay();
        window.showSnowflakeReward?.(openResult.reward);
      }
    }
    else {
      const invite = calendar.owner && !calendar.review;
      openModal(`<button class="modal-close" aria-label="Close">×</button><h2>No note here yet</h2><p class="modal-subtitle">${invite ? 'A little hello can make someone’s day. Invite a friend to tuck a note behind a gift.' : 'There is still a little Christmas wish to keep from this day.'}</p>${invite ? '<div class="empty-door-actions"><button type="button" class="button button-primary button-wide" id="empty-invite">Invite a friend to leave a note →</button><button type="button" class="button button-light button-wide" id="empty-share-card">Share or save an invitation card</button><small>You choose who to send it to. Their message stays private until its day.</small></div>' : ''}`);
      modalContent.querySelector('.modal-close').onclick = () => modal.close();
      modalContent.querySelector('#empty-invite')?.addEventListener('click', () => openInviteDialog(door.number));
      modalContent.querySelector('#empty-share-card')?.addEventListener('click', makeStoryPicture);
      offerChristmasWish(door.number);
    }
  };
  if (playPremiumReveal(door,finish)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">DECEMBER ${decemberDay(door.number)} · A MOMENT JUST FOR YOU</p><div class="present-stage"><div class="paper-halo"></div><div class="present"><div class="present-note">A little love<br>is tucked inside</div><div class="paper-panel paper-left"></div><div class="paper-panel paper-right"></div><div class="present-lid"><span></span></div><div class="present-ribbon"></div><svg class="present-seal"><use href="/vendor/tabler/sprite.svg#star"/></svg></div></div><h2>A little surprise…</h2><button class="button button-primary button-wide" id="unwrap-now">Pull the ribbon</button><button class="text-button centered" id="unwrap-skip">Skip animation</button><label class="check-label"><input type="checkbox" id="unwrap-sound">Gentle sound</label>`);
  let timer, finished = false;
  const reveal = () => { if (finished) return; finished = true; clearTimeout(timer); finish(); };
  const cancel = () => { clearTimeout(timer); finished = true; modal.removeEventListener('close', cancel); };
  modal.addEventListener('close', cancel, { once: true });
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  const sound = modalContent.querySelector('#unwrap-sound');
  sound.checked = localGet('hf-sound') === 'yes';
  sound.onchange = () => localSet('hf-sound', sound.checked ? 'yes' : 'no');
  modalContent.querySelector('#unwrap-skip').onclick = reveal;
  modalContent.querySelector('#unwrap-now').onclick = async (event) => {
    event.currentTarget.disabled = true;
    if (sound.checked) {
      try {
        const ctx = new AudioContext(), oscillator = ctx.createOscillator(), gain = ctx.createGain();
        oscillator.connect(gain); gain.connect(ctx.destination);
        oscillator.frequency.setValueAtTime(520, ctx.currentTime); oscillator.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + .3);
        gain.gain.setValueAtTime(.045, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .45);
        oscillator.start(); oscillator.stop(ctx.currentTime + .45); oscillator.onended = () => ctx.close();
      } catch { /* Visual unwrapping works if audio is unavailable. */ }
    }
    modalContent.querySelector('.present-stage').classList.add('is-unwrapped');
    const canvas = document.createElement('canvas'); canvas.className = 'gift-particles'; modalContent.append(canvas);
    if (window.confetti) window.confetti.create(canvas, { resize: true })({ particleCount: 42, spread: 85, startVelocity: 16, gravity: .65, ticks: 75, origin: { x: .5, y: .48 }, colors: ['#d5ae60','#b63c31','#487a60','#fff5dc'], disableForReducedMotion: true });
    timer = setTimeout(reveal, 1100);
  };
}

function renderReaction(note) {
  const row = document.createElement('div'); row.className = 'reaction-row';
  const choices = [['❤️', 'heart', 'Love'], ['😂', 'mood-happy', 'Made me laugh']];
  if (calendar.owner) {
    for (const [reaction, icon, label] of choices) {
      const button = document.createElement('button'); button.className = 'button button-light';
      button.innerHTML = `${uiIcon(icon)}<span>${label}</span>`;
      button.setAttribute('aria-pressed', String(note.reaction === reaction));
      button.onclick = async () => {
        button.disabled = true;
        try {
          await api(`calendars/${calendar.id}/reaction`, { method:'POST', headers:{ authorization:`Bearer ${ownerToken(calendar.id)}` }, body:JSON.stringify({ noteId:note.id, reaction }) });
          note.reaction = reaction;
          row.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        } catch (error) { showToast(error.message); }
        finally { button.disabled = false; }
      };
      row.append(button);
    }
  } else if (note.reaction) {
    const [, icon, label] = choices.find(([value]) => value === note.reaction) || choices[0];
    row.innerHTML = `<span class="reaction-received">${uiIcon(icon)}${escapeHTML(calendar.ownerName)} responded: ${label.toLowerCase()}</span>`;
  }
  modalContent.querySelector('.letter-paper').after(row);
}

function renderReply(note) {
  const mount = modalContent.querySelector('.reply-mount');
  if (calendar.owner) {
    mount.innerHTML = `<form class="reply-panel" id="owner-reply-form"><label class="field-label" for="owner-reply">Write back to this friend</label><textarea id="owner-reply" maxlength="120" rows="2" placeholder="Your note made my day…" required></textarea><small>Up to 120 characters. Only you and this note's writer can read it.</small><button class="button button-primary button-wide" type="submit">${note.ownerReply ? 'Update my reply' : 'Send a little reply'}</button></form>`;
    const form = mount.querySelector('form');
    const textarea = mount.querySelector('textarea');
    textarea.value = note.ownerReply || '';
    const suggest = document.createElement('button');
    suggest.type = 'button';
    suggest.className = 'text-button';
    suggest.textContent = 'Suggest a reply';
    suggest.hidden = !!textarea.value;
    textarea.after(suggest);
    textarea.oninput = () => { suggest.hidden = !!textarea.value; };
    suggest.onclick = () => {
      if (textarea.value) return;
      textarea.value = note.promise ? 'I’d love to make that plan happen. When works for you?'
        : /thank|grateful/i.test(note.body) ? 'Thank you for saying that. I’m grateful for you, too!'
        : /miss you/i.test(note.body) ? 'I miss you too. Let’s find a day for a call soon.'
        : 'Your note made me smile. Thank you for thinking of me this Christmas!';
      textarea.dispatchEvent(new Event('input'));
      textarea.focus();
    };
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      try {
        const result = await api(`calendars/${calendar.id}/reply`, { method: 'POST', headers: { authorization: `Bearer ${ownerToken(calendar.id)}` }, body: JSON.stringify({ noteId: note.id, reply: textarea.value }) });
        note.ownerReply = result.ownerReply;
        textarea.value = result.ownerReply;
        button.textContent = 'Update my reply';
        showToast('Your friend can see your reply when they return.');
      } catch (error) { showToast(error.message); }
      finally { button.disabled = false; }
    };
  } else if (note.ownerReply) {
    mount.innerHTML = `<div class="reply-panel reply-received" data-clarity-mask="true"><span>${escapeHTML(calendar.ownerName)} wrote back</span><p>${escapeHTML(note.ownerReply).replace(/\n/g, '<br>')}</p></div>`;
  }
}

async function drawVillage(ctx, x, y, width) {
  let scene = winterScene(calendar.doors, calendar.opened || [], calendar.theme, calendar.appearance?.scene);
  const art = sceneImage(calendar.appearance?.scene);
  const villageResponse = await fetch(art);
  if (!villageResponse.ok) throw new Error('The village artwork could not be loaded. Please try again.');
  const villageData = await new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject;
    villageResponse.blob().then(blob => reader.readAsDataURL(blob)).catch(reject);
  });
  scene = scene.replace(art, villageData).replace('viewBox=', 'width="1080" height="608" viewBox=');
  const image = new Image();
  const sceneURL = URL.createObjectURL(new Blob([scene], { type: 'image/svg+xml' }));
  try { image.src = sceneURL; await image.decode(); ctx.drawImage(image, x, y, width, width * 9 / 16); }
  finally { URL.revokeObjectURL(sceneURL); }
}

async function makePoster() {
  if (!calendar?.owner || !calendar.review) return;
  try {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = calendar.theme === 'snowy' ? '#173e51' : calendar.theme === 'candy' ? '#702f39' : '#123b32';
    ctx.fillRect(0, 0, 1080, 1440);
    const backdrop = new Image(); backdrop.src = '/art/emerald-christmas-background.webp';
    await backdrop.decode(); ctx.drawImage(backdrop, 0, 0, 1080, 1440);
    ctx.fillStyle = 'rgba(2, 31, 23, .62)'; ctx.fillRect(0, 0, 1080, 1440);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f6dfaa';
    ctx.font = '24px Georgia'; ctx.fillText('ADVENT WITH FRIENDS', 540, 150);
    const doorCount = calendarLength();
    ctx.font = 'bold 78px Georgia'; ctx.fillText(`Our ${doorCount} days`, 540, 290);
    ctx.font = '42px Georgia'; ctx.fillText(calendar.ownerName, 540, 380, 920);
    await drawVillage(ctx, 80, 465, 920);
    ctx.fillStyle = '#fff6e7'; ctx.font = '32px Georgia';
    ctx.fillText(`${calendar.filledCount} little notes · ${(calendar.opened || []).length} ornament${(calendar.opened || []).length === 1 ? "" : "s"}`, 540, 1090);
    ctx.font = 'italic 30px Georgia'; ctx.fillText('Little moments. A Christmas to keep.', 540, 1180);
    ctx.font = '26px Georgia'; ctx.fillText(`Christmas ${calendar.year} · Made together`, 540, 1300);
    if (calendar.collection?.gold) { ctx.font = '24px Georgia'; ctx.fillText('✦ TOGETHERNESS GOLD BADGE ✦', 540, 1380); }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Your poster could not be saved. Please try again.');
    const file = new File([blob], `our-${doorCount}-days-${calendar.year}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `Our ${doorCount} days` }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (error) { showToast(error.message); }
}

async function makeStoryPicture() {
  if (!calendar?.owner) return;
  try {
    const doorCount = calendarLength(), columns = doorCount === 12 ? 4 : 6;
    const boardTop = 594, boardHeight = 792, boardBottom = boardTop + boardHeight;
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    const backdrop = new Image(); backdrop.src = '/art/emerald-christmas-background.webp';
    const gifts = await Promise.all((calendar.appearance?.goldCalendar ? ['velvet-gold'] : giftColors).map(async color => {
      const image = new Image(); image.src = `/art/gifts/${color}.webp`; await image.decode(); return image;
    }));
    await backdrop.decode();
    ctx.drawImage(backdrop, 0, 0, 1080, canvas.height);
    ctx.fillStyle = 'rgba(2, 29, 22, .78)'; ctx.fillRect(0, 0, 1080, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2d48d'; ctx.font = 'bold 31px Arial'; ctx.fillText('ADVENT WITH FRIENDS', 540, 70);
    ctx.fillStyle = '#fff0c5'; ctx.font = 'bold 72px Georgia'; ctx.fillText(`${calendar.ownerName}’s Christmas`, 540, 161, 970);
    const complete = calendar.filledCount === doorCount;
    ctx.font = '34px Georgia'; ctx.fillText(complete ? 'Every gift holds a Christmas memory.' : 'Pick a gift. Leave a little note for me.', 540, 219, 950);
    await drawVillage(ctx, 228, 243, 624);
    ctx.fillStyle = '#502b2b'; ctx.fillRect(42, boardTop, 996, boardHeight);
    ctx.strokeStyle = '#e6b969'; ctx.lineWidth = 11; ctx.strokeRect(42, boardTop, 996, boardHeight);
    for (let i = 0; i < doorCount; i++) {
      const number = i + 1, col = i % columns, row = Math.floor(i / columns);
      const size = doorCount === 12 ? 198 : 139;
      const center = 66 + (col + .5) * 948 / columns, y = boardTop + 16 + row * 772 / (doorCount / columns);
      const filled = calendar.doors[i].filled;
      ctx.globalAlpha = filled ? 0.55 : 1;
      ctx.drawImage(gifts[gifts.length === 1 ? 0 : giftColors.indexOf(giftVariant(number))], center - size / 2, y, size, size);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff3d3'; ctx.fillRect(center - 55, y + size - 12, 110, 37);
      ctx.fillStyle = '#8f2434'; ctx.font = 'bold 28px Georgia'; ctx.fillText(filled ? 'Filled' : `Dec ${decemberDay(number)}`, center, y + size + 15);
    }
    ctx.fillStyle = '#f5dfaa'; ctx.font = 'bold 39px Georgia';
    ctx.fillText(complete ? `All ${doorCount} gifts filled · Thank you, friends!` : `${calendar.filledCount} ${calendar.filledCount === 1 ? 'gift' : 'gifts'} filled · ${doorCount - calendar.filledCount} waiting for a friend`, 540, boardBottom + 96, 930);
    ctx.font = '30px Arial'; ctx.fillText(complete ? 'Make your own Christmas calendar:' : 'Find my calendar with this code:', 540, boardBottom + 197);
    ctx.fillStyle = '#fff4d7'; ctx.fillRect(115, boardBottom + 243, 850, 112);
    ctx.fillStyle = '#8b2635'; ctx.font = 'bold 55px Georgia'; ctx.fillText(complete ? 'Advent With Friends' : calendarCode(), 540, boardBottom + 319, 805);
    ctx.fillStyle = '#f6dfa9'; ctx.font = '32px Arial'; ctx.fillText('adventwithfriends.giving', 540, boardBottom + 433);
    ctx.font = '27px Georgia'; ctx.fillText(`${calendarDateSpan()} · ${doorCount} little surprises. No app needed.`, 540, boardBottom + 493);
    await sharePicture(canvas,`advent-friends-story-${calendar.year}.png`,`${calendar.ownerName}’s Christmas calendar`);
  } catch (error) { showToast(error.message); }
}

async function shareMoment(door,button) {
  button.disabled = true;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#082e25'; ctx.fillRect(0,0,1080,1350);
    ctx.strokeStyle = '#d6ae67'; ctx.lineWidth = 3;
    ctx.strokeRect(32,32,1016,1286); ctx.strokeRect(44,44,992,1262);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffda91'; ctx.font = 'bold 34px Arial';
    ctx.fillText(`D E C E M B E R   ${decemberDay(door)}`,540,158);
    ctx.fillStyle = '#fff4db'; ctx.font = 'bold 76px Georgia';
    ctx.fillText('A little more light',540,272); ctx.fillText('on my tree',540,360);
    await drawVillage(ctx,64,424,952);
    ctx.font = 'italic 43px Georgia'; ctx.fillText('Someone made my Christmas brighter.',540,1064);
    ctx.fillStyle = '#ffda91'; ctx.font = 'bold 32px Arial';
    ctx.fillText(`${calendar.opened.length} of ${calendarLength()} doors open`,540,1150);
    ctx.font = '32px Georgia'; ctx.fillText('adventwithfriends.giving',540,1250);
    await sharePicture(canvas,`christmas-moment-${decemberDay(door)}.png`,'My Christmas moment');
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; }
}

async function sharePicture(canvas,filename,title) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The story picture could not be saved. Please try again.');
  const file = new File([blob], filename, {type:'image/png'});
  if (navigator.canShare?.({files:[file]})) {
    try { await navigator.share({files:[file], title}); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  showToast('Picture saved. Send it to a friend.');
}

document.addEventListener('click', event => {
  if (event.target.closest('.growth-strip')) showGrowth();
  if (event.target.closest('[data-enter-code]')) enterCalendarCode();
});

route();
