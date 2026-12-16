// Reminders use the recipient's device time. Unlocking always uses the maker's saved zone.
function reminderPlan({ year, length }, now = new Date()) {
  const first = new Date(year, 11, 25 - length, 19);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19);
  if (next <= now) next.setDate(next.getDate() + 1);
  const date = next > first ? next : first;
  if (date > new Date(year, 11, 24, 19)) return null;
  const prefix = String(year) + '12' + String(date.getDate()).padStart(2, '0');
  return { start: prefix + 'T190000', end: prefix + 'T191000', count: 25 - date.getDate() };
}

function eveningReminder(target, firstOpen = false) {
  const plan = reminderPlan(calendar);
  if (!plan || !target) return;
  const key = 'hf-evening-' + calendar.id;
  if (firstOpen && localGet(key)) return;
  const title = 'Open today’s Christmas gift';
  const rule = 'RRULE:FREQ=DAILY;COUNT=' + plan.count;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: plan.start + '/' + plan.end,
    recur: rule, details: 'Visit Advent With Friends on the device you used to make your calendar. ' + location.origin });
  const box = document.createElement('details');
  box.className = 'evening-reminder';
  box.open = firstOpen;
  box.innerHTML = '<summary>Remind me at 7 PM</summary><p>Local time, Dec ' + (25 - plan.count) +
    (plan.count > 1 ? '–24' : '') + '. No names or private links. Check alerts before saving.</p>' +
    '<button class="text-button" type="button">Apple / Outlook (.ics)</button> · <a target="_blank" rel="noopener noreferrer">Google Calendar ↗</a>';
  const google = box.querySelector('a');
  google.href = 'https://calendar.google.com/calendar/render?' + params;
  google.onclick = () => reportSiteEvent('reminder_google');
  box.querySelector('button').onclick = () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Advent With Friends//Evening//EN','BEGIN:VEVENT',
      'UID:advent-evening-' + calendar.year + '@adventwithfriends.giving','DTSTAMP:' + stamp,
      'DTSTART:' + plan.start, 'DTEND:' + plan.end, rule, 'SUMMARY:' + title, 'URL:' + location.origin,
      'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:' + title,'END:VALARM','END:VEVENT','END:VCALENDAR',''];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([lines.join('\r\n')], {type:'text/calendar;charset=utf-8'}));
    link.download = 'advent-evenings-' + calendar.year + '.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    reportSiteEvent('reminder_ics');
  };
  target.after(box);
  if (firstOpen) localSet(key, 'shown');
}

function recordOpeningDay() {
  if (!calendar.owner || !calendar.todayDoor) return;
  const key = 'hf-open-day-' + calendar.id;
  const day = calendar.todayDoor;
  const previous = Number(localGet(key));
  if (!previous) localSet(key, String(day));
  if (previous > 0 && day > previous) {
    reportSiteEvent('second_open_day', { next_day: day === previous + 1, two_notes: calendar.filledCount >= 2 });
    localSet(key, 'done');
  }
}

function mountBooklet(notes) {
  if (!calendar.owner || !calendar.review || !notes.length) return;
  const list = modalContent.querySelector('.review-list');
  list.insertAdjacentHTML('beforebegin', '<button type="button" class="button button-primary button-wide" id="preview-booklet">Preview printable keepsake</button>');
  modalContent.querySelector('#preview-booklet').onclick = async event => {
    const button = event.currentTarget;
    const id = calendar.id;
    button.disabled = true;
    let access;
    try { access = await api('shop/keepsake?calendar=' + id, {headers:paymentHeaders()}); }
    catch (error) { showToast(error.message); return; }
    finally { button.disabled = false; }
    if (!button.isConnected || !modal.open || calendar?.id !== id) return;
    const pages = (access.paid ? notes : notes.slice(0,1)).map(note => `<article class="book-page"><header>ADVENT WITH FRIENDS · ${calendar.year}</header>
      <h2>December ${decemberDay(note.door)}</h2>${renderSticker(note.sticker)}
      <p>${escapeHTML(note.body)}</p><b>From ${escapeHTML(note.anonymous ? 'A friend' : note.author)}</b>
      ${note.promise ? `<aside>Our little promise<br>${escapeHTML(note.promise)}</aside>` : ''}
      ${note.ownerReply ? `<aside>My reply<br>${escapeHTML(note.ownerReply)}</aside>` : ''}</article>`).join('');
    openModal(`<button class="modal-close" aria-label="Close">×</button><h2>Christmas keepsake</h2>
      <p class="modal-subtitle">A4 · ${notes.length} ${notes.length === 1 ? 'page' : 'pages'} · Text only. Keep your copy private. Turn off browser headers and footers to hide the page address.</p>
      ${access.paid ? '<button class="button button-primary button-wide" id="print-booklet">Print or save as PDF</button>' :
        '<p>First page preview · Full booklet $4.99 once</p>' + (access.available ?
        '<button class="button button-primary button-wide" id="buy-booklet">Unlock printable pages · $4.99</button>' :
        '<p>Printing is not on sale yet. Reading your notes stays free.</p>')}
      <button class="text-button centered" id="back-review">Back to notes</button><section id="booklet" data-clarity-mask="true">${pages}</section>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close();
    modalContent.querySelector('#back-review').onclick = reviewAll;
    modalContent.querySelector('#buy-booklet')?.addEventListener('click', () => beginPaidCheckout('calendar_book', id, {}));
    modalContent.querySelector('#print-booklet')?.addEventListener('click', () => {
      reportSiteEvent('booklet_print_requested');
      window.print();
    });
    reportSiteEvent('booklet_preview');
  };
}

function mountSongHandoff(note) {
  if (!note || !sentDoor(note.id) || note.playlistUrl) return;
  const id = calendar.id;
  const box = document.createElement('details');
  box.className = 'song-handoff';
  box.innerHTML = `<summary>Make this note a song on VoiceToSong ↗</summary>
    <p>Copy your words if you want to use them as lyrics. VoiceToSong opens separately and sets its own prices.</p>
    <button type="button" class="text-button">Copy my note</button> ·
    <a href="https://voicetosong.org/music-gift/" target="_blank" rel="noopener noreferrer">Open VoiceToSong ↗</a>
    <form><label class="field-label" for="sent-song">Finished Music Gift share link</label>
      <input id="sent-song" class="text-input" type="url" required maxlength="128" autocomplete="off" data-clarity-mask="true" placeholder="https://voicetosong.org/music-gift/#open=…">
      <p>Check that the link lasts until opening day. Anyone with it can listen. An anonymous note can still be identified by its song.</p>
      <button type="submit" class="button button-light">Attach to this unopened note</button><p role="status"></p></form>`;
  modalContent.append(box);
  box.querySelector('a').onclick = () => reportSiteEvent('song_editor_opened');
  const status = box.querySelector('[role=status]');
  box.querySelector('button').onclick = async () => {
    try { await navigator.clipboard.writeText(note.body); status.textContent = 'Copied. Paste your words in VoiceToSong.'; }
    catch { status.textContent = 'Reread your note and select the text to copy it.'; }
  };
  box.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const url = box.querySelector('input').value.trim();
    if (!/^https:\/\/voicetosong\.org\/music-gift\/#open=[a-f0-9]{48}$/.test(url)) {
      status.textContent = 'Paste the finished Music Gift share link.';
      return;
    }
    const submit = box.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      await api('calendars/' + id + '/song', {method:'POST', headers:paymentHeaders(), body:JSON.stringify({noteId:note.id,url})});
      reportSiteEvent('song_attached');
      if (calendar?.id !== id || !box.isConnected || !modal.open) return;
      note.playlistUrl = url;
      showNote(note);
      showToast('Song attached to this note.');
    } catch (error) { status.textContent = error.message; submit.disabled = false; }
  };
}
