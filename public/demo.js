// /demo — the labelled sample calendar (示例). This page is a self-contained
// sandbox: it only talks to the in-memory demo fixture (/api/demo/*, see
// functions/_lib/demo-data.js), never to the real calendar API, and it keeps
// its sample identity under a separate "hf-demo-writer" storage key, so demo
// play can never create or change real user data. app.js and gift-board.js are
// intentionally not loaded here (app.js's router would take the page over and
// gift-board.js expects homepage-only elements); demo.js renders the same
// gift-board markup and reuses styles.css + gift-board.css for the visuals.
const demoApp = document.querySelector("#demo-app");
const modal = document.querySelector("#demo-modal");
const modalContent = document.querySelector("#demo-modal-content");
const demoGiftColors = ["star-aurora", "star-garnet", "star-sapphire", "star-ivory", "star-pine", "star-plum"];
const demoStickers = ["🎁", "🍪", "☕", "⭐", "❤️", "🧦"];
let demoCalendar = null;
let demoBusy = false;

function demoEscapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function demoWriterToken() {
  let value = null;
  try { value = localStorage.getItem("hf-demo-writer"); } catch { /* Storage blocked; a fresh sample identity still works. */ }
  if (!value) {
    value = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem("hf-demo-writer", value); } catch { /* Keep this visit playable without storage. */ }
  }
  return value;
}

async function demoApi(path, options = {}) {
  const response = await fetch(`/api/demo${path}`, {
    ...options,
    headers: { "content-type": "application/json", "x-writer-token": demoWriterToken(), ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The sample calendar hiccuped. Please try again.");
  return data;
}

function demoToast(message) {
  let toast = document.querySelector(".demo-toast");
  if (!toast) { toast = document.createElement("div"); toast.className = "demo-toast"; toast.setAttribute("role", "status"); document.body.append(toast); }
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(demoToast.timer);
  demoToast.timer = setTimeout(() => toast.classList.remove("visible"), 3000);
}

function openDemoModal(markup) {
  modalContent.innerHTML = markup;
  if (!modal.open) modal.showModal();
  modalContent.querySelector(".modal-close")?.addEventListener("click", () => modal.close());
}

function demoGiftVariant(number) {
  return demoGiftColors[(number - 1 + Math.floor((number - 1) / 6)) % demoGiftColors.length];
}

function renderDemoDoor(door) {
  const number = door.number;
  const variant = demoGiftVariant(number);
  const hint = door.unlocked
    ? door.filled
      ? `Door ${number} — ${door.opened ? "opened, tap to read the sample note" : "a sample note is waiting inside"}`
      : `Door ${number} — empty past day, tap to peek`
    : `Door ${number} — sealed until December ${number}; future notes stay hidden`;
  const aria = `Door ${number}: ${door.unlocked ? (door.filled ? (door.opened ? "opened sample note" : "sample note ready to open") : "empty past day") : "sealed until its day"}${door.mine ? ", your sample note" : ""}`;
  return `<button class="door-button festive-gift gift-${variant} ${door.filled ? "has-note" : ""} ${door.opened ? "is-opened" : ""} ${door.mine ? "is-mine" : ""}" style="--gc:${(number - 1) % 6};--gr:${Math.floor((number - 1) / 6)}" data-door="${number}" aria-label="${demoEscapeHTML(aria)}" title="${demoEscapeHTML(hint)}"><img class="gift-art" src="/art/gifts/${variant}.webp" alt="" width="256" height="256" decoding="async"><span class="gift-veil" aria-hidden="true"></span><span class="gift-tag"><small>DEC</small>${number}</span>${door.filled ? `<span class="gift-note-seal" aria-label="${door.mine ? "Your sample note" : "Note inside"}">${door.opened ? "✓" : demoEscapeHTML(door.sticker || "🎁")}</span>` : ""}</button>`;
}

async function loadDemo() {
  demoCalendar = await demoApi("/calendar");
}

function renderDemo() {
  const c = demoCalendar;
  const mineCount = c.myFilledCount;
  document.title = "Sample demo calendar (示例) — Advent With Friends";
  demoApp.innerHTML = `
    <div class="festive-workspace demo-workspace">
      <section class="calendar-main">
        <div class="board-heading">
          <p class="demo-flag">示例 SAMPLE · PRESET DEMO DATA, NOTHING REAL</p>
          <h1>Lin’s example Christmas</h1>
          <p>A preset sample calendar. Play every role below — friend, calendar maker, and keepsake keeper. Nothing you do here reaches a real calendar.</p>
        </div>
        <section class="doors-panel gift-board">
          <p class="board-instruction">The sample clock is pinned to December 12: doors 1–12 are past days and open instantly; doors 13–24 stay sealed until their day — exactly how the real calendar hides future notes.</p>
          <div class="door-grid" aria-label="24 sample advent calendar doors">${c.doors.map(renderDemoDoor).join("")}</div>
        </section>
        <div class="board-key"><span><i class="status-dot"></i> Waiting for a note</span><span><i class="status-dot filled-dot"></i> A surprise inside</span><span><i class="status-dot opened-dot"></i> Unwrapped</span></div>
      </section>
      <aside class="operation-sidebar" aria-label="Sample walkthrough">
        <section class="create-panel demo-guide">
          <div class="sidebar-heading"><span class="tiny-star">✦</span><span>TRY THE WHOLE FLOW</span></div>
          <h2>Four little steps.</h2>
          <ol class="demo-steps">
            <li><strong>Fill a door as the friend.</strong> Pick a sticker, write up to 200 characters. Max 3 doors per person — the real limit.</li>
            <li><strong>Open it as the maker.</strong> Past days (1–12) open instantly. Future days stay hidden until December 25’s review.</li>
            <li><strong>Respond &amp; promise.</strong> React, write back, and confirm both sides of a little promise to collect memory stamps.</li>
            <li><strong>Review &amp; keepsake.</strong> The December 25 preview lists every note and saves a sample poster to your device only.</li>
          </ol>
          <div class="sidebar-progress"><span><strong>${mineCount}</strong> of your 3 sample doors filled.</span><div class="progress-track"><span style="width:${Math.round((mineCount / 3) * 100)}%"></span></div></div>
          <button class="button button-primary button-wide" data-demo-fill ${mineCount >= 3 ? "disabled" : ""}>${mineCount >= 3 ? "All 3 sample doors filled ✓" : "Fill a door as the friend"} <span>→</span></button>
          <p class="create-reassurance">Sample only · No sign-up · The real calendar API is never called</p>
          <div class="sidebar-small-actions">
            <button class="text-button" data-demo-review>Dec 25 preview &amp; poster →</button>
            <button class="text-button" data-demo-reset>↺ Reset the sample</button>
          </div>
        </section>
      </aside>
      <section class="calendar-extras" aria-label="Sample keepsakes"></section>
    </div>`;
  demoApp.querySelectorAll("[data-door]").forEach((button) => button.addEventListener("click", () => onDemoDoor(Number(button.dataset.door))));
  renderDemoExtras();
}

function renderDemoExtras() {
  const mount = demoApp.querySelector(".calendar-extras");
  if (!mount) return;
  const c = demoCalendar;
  mount.innerHTML = "";
  const section = document.createElement("section");
  section.className = `town ${c.collection.gold ? "golden-town" : ""}`;
  section.innerHTML = `
    <div class="town-heading"><p class="eyebrow">THE SAMPLE VILLAGE</p><h2>Little promises, kept together</h2></div>
    <div class="town-progress"><span><strong>${c.filledCount}/24</strong> sample notes</span><span><strong>${c.opened.length}/24</strong> doors opened</span><span><strong>${Math.min(c.collection.medals || 0, 3)}/3</strong> memory stamps</span></div>
    <p>${c.collection.gold ? "✦ The sample gold badge is crafted — on a real calendar the maker keeps this badge with their calendar." : "Confirm both sides of a little promise after a door opens; three stamps craft the gold badge."}</p>
    <div class="demo-keepsake-actions">
      <button class="button button-light" data-demo-review>Read all sample notes · Dec 25 preview</button>
      <button class="button button-light" id="demo-poster">Save the sample poster</button>
      ${c.collection.medals >= 3 && !c.collection.gold ? '<button class="button button-light" id="demo-craft-badge">Craft the sample gold badge ✦</button>' : ""}
    </div>
    <p class="demo-note">The poster downloads straight to your device and is stamped SAMPLE — the demo never uploads or stores anything.</p>`;
  mount.append(section);
  section.querySelector("#demo-poster").addEventListener("click", makeSamplePoster);
  section.querySelector("#demo-craft-badge")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      demoCalendar.collection = await demoApi("/craft-badge", { method: "POST", body: "{}" });
      await loadDemo();
      renderDemo();
      if (typeof celebratePromise === "function") celebratePromise();
      demoToast("Sample gold badge crafted — that completes the keepsake loop!");
    } catch (error) { button.disabled = false; demoToast(error.message); }
  });
}

async function onDemoDoor(number) {
  if (demoBusy || !demoCalendar) return;
  const door = demoCalendar.doors.find((item) => item.number === number);
  if (!door) return;
  if (!door.unlocked) return showSealedDoor(number, door.filled);
  const alreadyOpened = demoCalendar.opened.includes(number);
  if (!alreadyOpened) {
    demoBusy = true;
    try {
      await demoApi("/open", { method: "POST", body: JSON.stringify({ door: number }) });
      demoCalendar.opened.push(number);
      renderDemo();
      if (typeof celebratePromise === "function") celebratePromise();
      if (door.note) showSampleNote(door.note, { fresh: true });
      else showEmptyDoor(number);
    } catch (error) { demoToast(error.message); }
    finally { demoBusy = false; }
    return;
  }
  if (door.note) showSampleNote(door.note);
  else showEmptyDoor(number);
}

function showSealedDoor(number, filled) {
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <p class="eyebrow">DECEMBER ${number} · STILL SEALED</p>
    <h2>This door stays hidden</h2>
    <p class="modal-subtitle">${filled ? "A sample note is already tucked behind this gift." : "No note here yet."} The sample clock is pinned to December 12, so door ${number} keeps its secret until December ${number} — exactly how the real calendar protects future notes.</p>
    ${filled ? "" : `<button class="button button-primary button-wide" id="demo-sealed-fill">Fill door ${number} as the friend <span>→</span></button>`}
    <button class="text-button centered" id="demo-sealed-close">Back to the board</button>`);
  modalContent.querySelector("#demo-sealed-fill")?.addEventListener("click", () => { modal.close(); showNoteForm(number); });
  modalContent.querySelector("#demo-sealed-close").addEventListener("click", () => modal.close());
}

function showEmptyDoor(number) {
  const canFill = demoCalendar.myFilledCount < 3;
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <p class="eyebrow">DECEMBER ${number} · PAST SAMPLE DAY</p>
    <h2>No note behind this one yet</h2>
    <p class="modal-subtitle">On a real calendar the maker invites a friend to tuck a note here. In the sample, you can play the friend too — the note will be readable immediately because this day has passed.</p>
    ${canFill ? `<button class="button button-primary button-wide" id="demo-empty-fill">Fill door ${number} as the friend <span>→</span></button>` : `<p class="modal-subtitle">You have filled all 3 sample doors — the same per-person limit as the real calendar. Reset the sample to play again.</p>`}
    <button class="text-button centered" id="demo-empty-close">Back to the board</button>`);
  modalContent.querySelector("#demo-empty-fill")?.addEventListener("click", () => { modal.close(); showNoteForm(number); });
  modalContent.querySelector("#demo-empty-close").addEventListener("click", () => modal.close());
  offerSampleWish(number);
}

function showSampleNote(note, { fresh = false } = {}) {
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <div class="letter-top"><span>${demoEscapeHTML(note.sticker || "🎁")}</span><span class="letter-lines">✦ &nbsp; ✧ &nbsp; ✦</span></div>
    <p class="eyebrow">${fresh ? "JUST UNWRAPPED · " : ""}A LITTLE SAMPLE NOTE</p>
    <h2>Door ${note.door}</h2>
    <div class="letter-paper"><p>${demoEscapeHTML(note.body).replace(/\n/g, "<br>")}</p>${note.promise ? `<div class="promise-card"><span>OUR LITTLE PROMISE</span><strong>${demoEscapeHTML(note.promise)}</strong></div>` : ""}${note.playlistUrl ? `<a class="playlist-link" href="${demoEscapeHTML(note.playlistUrl)}" target="_blank" rel="noopener noreferrer">Listen to the playlist ↗</a>` : ""}<div class="letter-signature">With love,<br><strong>${demoEscapeHTML(note.author || "A friend")}</strong></div></div>
    <div class="reply-mount"></div>`);
  renderSampleReaction(note);
  renderSampleReply(note);
  renderSamplePromise(note);
  offerSampleWish(note.door);
}

function renderSampleReaction(note) {
  const paper = modalContent.querySelector(".letter-paper");
  if (!paper) return;
  const row = document.createElement("div");
  row.className = "reaction-row";
  for (const [reaction, label] of [["❤️", "Love"], ["😂", "Made me laugh"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-light";
    button.innerHTML = `<span aria-hidden="true">${reaction}</span><span>${label}</span>`;
    button.setAttribute("aria-pressed", String(note.reaction === reaction));
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await demoApi("/reaction", { method: "POST", body: JSON.stringify({ noteId: note.id, reaction: note.reaction === reaction ? null : reaction }) });
        note.reaction = result.reaction;
        row.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(Boolean(note.reaction) && item === button)));
      } catch (error) { demoToast(error.message); }
      finally { button.disabled = false; }
    };
    row.append(button);
  }
  paper.after(row);
}

function renderSampleReply(note) {
  const mount = modalContent.querySelector(".reply-mount");
  if (!mount) return;
  mount.innerHTML = `<form class="reply-panel" id="demo-reply-form"><label class="field-label" for="demo-reply">Write back to this friend</label><textarea id="demo-reply" maxlength="120" rows="2" placeholder="Your note made my day…" required></textarea><small>Sample reply · on a real calendar only this note’s writer would see it.</small><button class="button button-primary button-wide" type="submit">${note.ownerReply ? "Update my sample reply" : "Send a little reply"}</button></form>`;
  const form = mount.querySelector("form");
  const textarea = mount.querySelector("textarea");
  textarea.value = note.ownerReply || "";
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const result = await demoApi("/reply", { method: "POST", body: JSON.stringify({ noteId: note.id, reply: textarea.value }) });
      note.ownerReply = result.ownerReply;
      textarea.value = result.ownerReply;
      button.textContent = "Update my sample reply";
      demoToast("Sample reply saved — the friend would see this when they return.");
    } catch (error) { demoToast(error.message); }
    finally { button.disabled = false; }
  };
}

function renderSamplePromise(note) {
  if (!note.promise) return;
  const card = modalContent.querySelector(".promise-card");
  if (!card) return;
  const ready = demoCalendar.opened.includes(note.door);
  const complete = note.ownerConfirmed && note.writerConfirmed;
  card.insertAdjacentHTML("beforeend", `<p class="promise-status">${complete ? "✦ A shared memory, sealed in gold" : `${note.ownerConfirmed ? "✓" : "○"} Calendar maker · ${note.writerConfirmed ? "✓" : "○"} Note writer`}</p><p class="demo-promise-help">The sample lets you confirm both sides to see the whole keepsake loop.</p><div class="demo-promise-actions"><button class="button button-light" id="demo-confirm-owner" ${note.ownerConfirmed || !ready ? "disabled" : ""}>${note.ownerConfirmed ? "✓ Maker confirmed" : "Confirm as the maker"}</button><button class="button button-light" id="demo-confirm-writer" ${note.writerConfirmed || !ready ? "disabled" : ""}>${note.writerConfirmed ? "✓ Writer confirmed" : "Confirm as the writer"}</button></div>`);
  const confirmSide = (role) => async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await demoApi("/promise-confirm", { method: "POST", body: JSON.stringify({ noteId: note.id, role }) });
      note.ownerConfirmed = result.ownerConfirmed;
      note.writerConfirmed = result.writerConfirmed;
      demoCalendar.collection = result.collection;
      renderDemoExtras();
      showSampleNote(note);
      const both = result.ownerConfirmed && result.writerConfirmed;
      if (both && typeof celebratePromise === "function") celebratePromise();
      demoToast(both ? "Shared memory! Your sample stamp is saved." : "One side confirmed — now the other side.");
    } catch (error) { demoToast(error.message); }
  };
  modalContent.querySelector("#demo-confirm-owner")?.addEventListener("click", confirmSide("owner"));
  modalContent.querySelector("#demo-confirm-writer")?.addEventListener("click", confirmSide("writer"));
}

function offerSampleWish(doorNumber) {
  if (!demoCalendar.opened.includes(doorNumber)) return;
  const saved = (demoCalendar.fortunes || []).find((item) => item.door === doorNumber);
  const section = document.createElement("section");
  section.className = "christmas-wish";
  section.innerHTML = `<span class="eyebrow">A CHRISTMAS WISH · DOOR ${doorNumber}</span><button type="button" class="wish-card" id="demo-draw-wish">${saved ? "✦ Read your Christmas wish" : "✦ Draw a little Christmas wish"}</button><div class="wish-result" aria-live="polite"></div>`;
  modalContent.append(section);
  section.querySelector("#demo-draw-wish").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = saved || await demoApi("/fortune", { method: "POST", body: JSON.stringify({ door: doorNumber }) });
      demoCalendar.fortunes ||= [];
      if (!demoCalendar.fortunes.some((item) => item.door === doorNumber)) demoCalendar.fortunes.push(result);
      const wishes = typeof christmasWishes === "undefined" ? [] : christmasWishes;
      const wish = wishes[result.fortuneIndex] || ["A gentle day", "May something small and good find you today."];
      section.querySelector(".wish-result").innerHTML = `<strong>${demoEscapeHTML(wish[0])}</strong><p>${demoEscapeHTML(wish[1])}</p><small>Saved for this sample door — come back whenever you like.</small>`;
      button.textContent = "✦ Your wish is saved";
    } catch (error) { button.disabled = false; demoToast(error.message); }
  });
}

function startFillFlow() {
  if (!demoCalendar) return;
  if (demoCalendar.myFilledCount >= 3) return demoToast("Sample limit reached — each friend fills up to 3 doors, the same rule as the real calendar.");
  const target = demoCalendar.doors.find((door) => !door.filled && door.unlocked) || demoCalendar.doors.find((door) => !door.filled);
  if (!target) return demoToast("Every sample door already has a note — reset the sample to play again.");
  showNoteForm(target.number);
}

function showNoteForm(number) {
  if (demoCalendar.myFilledCount >= 3) return demoToast("Sample limit: each friend fills up to 3 doors — you have filled all 3.");
  const door = demoCalendar.doors.find((item) => item.number === number);
  const timing = door?.unlocked
    ? "This sample day has already passed, so the note can be read the moment you finish."
    : `This note stays hidden until December ${number} — future days never open early.`;
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <p class="eyebrow">A LITTLE SAMPLE NOTE FOR DOOR ${number}</p>
    <h2>Fill door ${number} as the friend</h2>
    <p class="modal-subtitle">Pick a sticker and write a sample note. ${timing}</p>
    <form id="demo-note-form" class="note-form">
      <label class="field-label">Choose a little sticker</label>
      <div class="sticker-options">${demoStickers.map((sticker, index) => `<label class="sticker-choice"><input type="radio" name="sticker" value="${sticker}" aria-label="Sticker ${sticker}" ${index === 0 ? "checked" : ""}><span>${sticker}</span></label>`).join("")}</div>
      <label class="field-label" for="demo-note-body">Your note <span class="field-hint">Up to 200 characters</span></label>
      <textarea id="demo-note-body" name="body" rows="4" placeholder="A favorite memory, a thank-you, or something you love about them…"></textarea>
      <div class="character-count"><span id="demo-note-count">0</span> / 200</div>
      <label class="field-label" for="demo-author">Who’s it from?</label>
      <input class="text-input" id="demo-author" name="authorName" maxlength="40" placeholder="Your name">
      <label class="check-label"><input type="checkbox" name="anonymous" id="demo-anonymous"><span>Keep me anonymous</span></label>
      <details class="promise-details"><summary>Make a little promise <span>Optional · both sides confirm it later</span></summary><p>A small plan to do together. It stays secret until the door opens; both sides confirm afterwards to collect a memory stamp.</p><input class="text-input" name="promise" maxlength="100" placeholder="Hot cocoa and a movie night!"></details>
      <details class="promise-details"><summary>Add music for your friend <span>Optional · Spotify or Apple Music link</span></summary><p>The link stays secret until this door opens.</p><input class="text-input" type="url" name="playlistUrl" maxlength="4096" placeholder="https://open.spotify.com/playlist/…"></details>
      <button class="button button-primary button-wide" type="submit">Leave it behind door ${number} <span>✦</span></button>
    </form>`);
  const textarea = modalContent.querySelector("#demo-note-body");
  textarea.addEventListener("input", () => { modalContent.querySelector("#demo-note-count").textContent = [...textarea.value].length; });
  const anonymous = modalContent.querySelector("#demo-anonymous");
  const author = modalContent.querySelector("#demo-author");
  const syncAuthor = () => { author.required = !anonymous.checked; };
  anonymous.addEventListener("change", syncAuthor);
  syncAuthor();
  modalContent.querySelector("#demo-note-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (demoBusy) return;
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    const signature = form.get("anonymous") ? "" : String(form.get("authorName") || "").trim();
    if (!form.get("anonymous") && !signature) return demoToast("Add your name or choose anonymous.");
    const body = String(form.get("body") || "").trim();
    if (!body) return demoToast("Write a little note first.");
    if ([...body].length > 200) return demoToast("Keep your note to 200 characters or fewer.");
    demoBusy = true;
    button.disabled = true;
    button.textContent = "Tucking the sample note…";
    try {
      await demoApi("/notes", { method: "POST", body: JSON.stringify({ door: number, sticker: form.get("sticker"), body, authorName: signature, anonymous: Boolean(form.get("anonymous")), promise: form.get("promise") || "", playlistUrl: form.get("playlistUrl") || "", writerToken: demoWriterToken() }) });
      modal.close();
      demoToast("Sample note tucked away. Thank you!");
      await loadDemo();
      renderDemo();
      showSentNote(number);
    } catch (error) {
      demoToast(error.message);
      button.disabled = false;
      button.innerHTML = `Leave it behind door ${number} <span>✦</span>`;
    } finally { demoBusy = false; }
  });
}

function showSentNote(doorNumber) {
  const mineCount = demoCalendar.doors.filter((door) => door.mine).length;
  const door = demoCalendar.doors.find((item) => item.number === doorNumber);
  const timing = door?.unlocked ? "Its sample day has already passed — tap the door and it opens right away." : `It stays sealed until December ${doorNumber}. Future days never open early.`;
  const nextEmpty = demoCalendar.doors.find((item) => !item.filled);
  const canAddAnother = mineCount < 3 && Boolean(nextEmpty);
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <div class="sent-art">✉️</div>
    <p class="eyebrow">DELIVERED IN THE SAMPLE</p>
    <h2>Your sample note is tucked away!</h2>
    <p class="modal-subtitle">${mineCount}/3 doors filled for this sample friend. ${timing}${canAddAnother ? " Each friend can fill up to three doors — each one is a separate surprise." : ""}</p>
    ${canAddAnother ? `<button class="button button-primary button-wide" id="demo-add-another">Fill another door (${mineCount + 1}/3) <span>→</span></button><button class="text-button centered" id="demo-sent-close">Back to the board</button>` : `<button class="button button-light button-wide" id="demo-sent-close">Back to the board</button>`}`);
  modalContent.querySelector("#demo-add-another")?.addEventListener("click", () => {
    modal.close();
    const target = demoCalendar.doors.find((item) => !item.filled);
    if (target) showNoteForm(target.number);
  });
  modalContent.querySelector("#demo-sent-close").addEventListener("click", () => modal.close());
}

function showReview() {
  if (!demoCalendar?.review) return demoToast("The sample review is not available right now.");
  const notes = demoCalendar.review.notes || [];
  openDemoModal(`
    <button class="modal-close" aria-label="Close">×</button>
    <p class="eyebrow">DECEMBER 25 PREVIEW · 示例 SAMPLE</p>
    <h2>All the sample notes</h2>
    <p class="modal-subtitle">On a real calendar this review opens for the maker after December 25. The sample always shows it, labelled as a preview, so you can try the whole keepsake step today.</p>
    <div class="review-list">${notes.length ? notes.map((note) => `<article class="review-note"><div><span>${demoEscapeHTML(note.sticker || "🎁")}</span><small>DOOR ${note.door} · FROM ${demoEscapeHTML(note.author || "A friend")}</small></div><p>${demoEscapeHTML(note.body).replace(/\n/g, "<br>")}</p>${note.promise ? `<aside>OUR PROMISE: ${demoEscapeHTML(note.promise)}</aside>` : ""}${note.ownerReply ? `<aside>MAKER’S REPLY: ${demoEscapeHTML(note.ownerReply)}</aside>` : ""}</article>`).join("") : `<p class="empty-review">No sample notes yet — fill a door first.</p>`}</div>
    <button class="button button-primary button-wide" id="demo-poster-modal">Save the sample keepsake poster</button>
    <small class="demo-poster-note">The poster downloads to your device only and is stamped SAMPLE — the demo never uploads anything.</small>`);
  modalContent.querySelector("#demo-poster-modal").addEventListener("click", makeSamplePoster);
}

async function makeSamplePoster() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#123b32";
    ctx.fillRect(0, 0, 1080, 1440);
    try {
      const backdrop = new Image();
      backdrop.src = "/art/emerald-christmas-background.webp";
      await backdrop.decode();
      ctx.drawImage(backdrop, 0, 0, 1080, 1440);
      ctx.fillStyle = "rgba(2, 29, 22, .66)";
      ctx.fillRect(0, 0, 1080, 1440);
    } catch { /* The flat green base keeps the sample poster working offline. */ }
    ctx.textAlign = "center";
    ctx.fillStyle = "#f2d48d";
    ctx.font = "bold 30px Georgia";
    ctx.fillText("ADVENT WITH FRIENDS · SAMPLE 示例", 540, 140);
    ctx.fillStyle = "#fff0c5";
    ctx.font = "bold 72px Georgia";
    ctx.fillText("Our sample 24 days", 540, 280, 920);
    ctx.font = "38px Georgia";
    ctx.fillStyle = "#f6dfaa";
    ctx.fillText(`${demoCalendar.ownerName} — preset example calendar`, 540, 370, 900);
    const gifts = new Map();
    await Promise.all(demoGiftColors.map(async (color) => {
      const image = new Image();
      image.src = `/art/gifts/${color}.webp`;
      try { await image.decode(); gifts.set(color, image); } catch { /* The grid falls back to plain tiles. */ }
    }));
    for (let index = 0; index < 24; index++) {
      const number = index + 1, column = index % 6, row = Math.floor(index / 6);
      const x = 105 + column * 150, y = 470 + row * 168;
      const image = gifts.get(demoGiftVariant(number));
      if (image) ctx.drawImage(image, x, y, 122, 122);
      else { ctx.fillStyle = "#1d4b3a"; ctx.fillRect(x, y, 122, 122); }
      ctx.fillStyle = "#fff3d3";
      ctx.fillRect(x + 39, y + 128, 44, 30);
      ctx.fillStyle = "#8f2434";
      ctx.font = "bold 22px Georgia";
      ctx.fillText(String(number), x + 61, y + 149);
    }
    ctx.fillStyle = "#f6dfaa";
    ctx.font = "32px Georgia";
    ctx.fillText(`${demoCalendar.filledCount} sample notes · ${demoCalendar.opened.length} of 24 doors opened`, 540, 1348, 940);
    ctx.font = "italic 28px Georgia";
    ctx.fillStyle = "#dfc58c";
    ctx.fillText("Sample keepsake — nothing from this demo is stored online.", 540, 1398, 960);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The sample poster could not be saved. Please try again.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "advent-sample-poster.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    demoToast("Sample poster saved to your device only — nothing was uploaded.");
  } catch (error) { demoToast(error.message); }
}

async function resetDemo() {
  if (demoBusy) return;
  demoBusy = true;
  try {
    await demoApi("/reset", { method: "POST", body: "{}" });
    await loadDemo();
    renderDemo();
    demoToast("Sample reset to its preset notes.");
  } catch (error) { demoToast(error.message); }
  finally { demoBusy = false; }
}

async function initDemo() {
  if (!demoApp || !modal || !modalContent) return;
  try {
    await loadDemo();
    renderDemo();
  } catch (error) {
    demoApp.innerHTML = `<section class="error-card"><div class="error-art">🎁</div><p class="eyebrow">THE SAMPLE TOOK A SNOW DAY</p><h1>The sample calendar could not load.</h1><p>${demoEscapeHTML(error.message)}</p><a class="button button-primary" href="/">Back to the real site</a></section>`;
  }
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-demo-reset]")) resetDemo();
  else if (event.target.closest("[data-demo-review]")) showReview();
  else if (event.target.closest("[data-demo-fill]")) startFillFlow();
});
modal.addEventListener("click", (event) => { if (event.target === modal) modal.close(); });

initDemo();
