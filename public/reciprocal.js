window.reciprocal = (() => {
  const headers = token => ({ 'x-writer-token': writerToken(), ...(token && { authorization: 'Bearer ' + token }) });
  const pendingKey = note => 'hf-return-pending-' + note.id;
  function pending(note) {
    try { return JSON.parse(localGet(pendingKey(note))); } catch { return null; }
  }

  // A link may have committed just before the maker lost their connection.
  function finishConsent(note) {
    const draft = pending(note);
    const { calendarId, consentId } = note.reciprocal;
    if (draft?.consentId !== consentId) return;
    if (draft.key) {
      localSet('hf-owner-' + calendarId, draft.key);
      localSet('hf-recovery-' + calendarId, draft.code);
      localSet('hf-last-friends', calendarId);
    }
    localSet(pendingKey(note), '');
    reportSiteEvent('reciprocal_consent', { calendar: draft.calendarId ? 'existing' : 'new' });
  }

  function board() {
    document.querySelector('#reciprocal-updates')?.remove();
    if (!calendar?.doors) return;
    const updates = document.createElement('div');
    updates.id = 'reciprocal-updates';
    const add = (attribute, text, action) => {
      const item = document.createElement(action ? 'button' : 'span');
      item.setAttribute('data-' + attribute, '');
      item.textContent = text;
      if (action) item.onclick = action;
      updates.append(item);
    };
    for (const { number, mine, note, returnGift, unlocked } of calendar.doors) {
      if (mine && note?.reciprocal) finishConsent(note);
      if (mine && note?.replyUnread) add('new-reply', 'New reply on door ' + number + ' →', () => onDoor(number));
      if (mine && note?.reciprocal?.unread) add('new-return', 'A gift came back to your calendar →', () => visit(note.reciprocal.calendarId));
      if (returnGift && !calendar.opened.includes(number)) {
        if (unlocked) add('open-return', 'Open your return gift · Door ' + number + ' →', () => onDoor(number));
        else add('sealed-return', 'A return gift opens December ' + decemberDay(number));
      }
    }
    if (updates.childElementCount) document.querySelector('.wall-overview')?.after(updates);
  }

  function visit(id) {
    modal.close();
    history.pushState({}, '', '/calendar/' + id);
    loadCalendar(id);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function myCalendars() {
    const ids = new Set([localGet('hf-last-friends')]);
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith('hf-owner-')) ids.add(key.slice(9));
    } catch { /* The most recent calendar can still be in memory. */ }
    return [...ids].filter(id => id && /^[0-9a-f]{16}$/.test(id) && id !== calendar.id && ownerToken(id));
  }

  function offer(note, anchor) {
    if (!note || note.anonymous || (!note.reciprocal && (calendar.review || note.returnSent))) return;
    const panel = document.createElement('section');
    panel.className = 'reciprocal-panel';
    panel.dataset.clarityMask = 'true';
    if (anchor) anchor.before(panel);
    else modalContent.append(panel);
    const path = 'notes/' + note.id + '/reciprocal';
    const run = async action => {
      if (panel.inert) return;
      panel.inert = true;
      try { await action(); }
      catch (error) { if (panel.isConnected) showToast(error.message); }
      finally { panel.inert = false; }
    };
    function linked() {
      const { calendarId, consentId } = note.reciprocal;
      panel.innerHTML = `<strong>${note.returnSent ? 'Your gift arrived.' : 'Your calendar is linked.'}</strong>
        <p>${note.returnSent ? 'Disconnecting keeps the gift in your calendar.' : 'They can send one gift back after opening your note.'}</p>
        <button type="button" class="button button-light button-wide" id="return-visit">Open my calendar →</button>
        <button type="button" class="text-button" id="return-disconnect">Disconnect this note</button>`;
      panel.querySelector('#return-visit').onclick = () => visit(calendarId);
      panel.querySelector('#return-disconnect').onclick = () => run(async () => {
        await api(path, { method: 'DELETE', headers: headers(), body: JSON.stringify({ consentId }) });
        delete note.reciprocal;
        if (note.returnSent || calendar.review) panel.remove();
        else choose();
        board();
        showToast('Calendar disconnected.');
      });
    }
    async function connect(id) {
      // Keep the same credentials across a lost response, including a reload.
      let draft = pending(note);
      if (!draft || draft.calendarId !== id) {
        draft = { consentId: crypto.randomUUID(), ...(id ? { calendarId: id } : { key: randomToken(), code: randomToken().slice(0, 16) }) };
        localSet(pendingKey(note), JSON.stringify(draft));
      }
      const data = id ? { calendarId: id, consentId: draft.consentId } : {
        consentId: draft.consentId, ownerPassword: draft.code, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      };
      const result = await api(path, { method: 'POST', headers: headers(id ? ownerToken(id) : draft.key), body: JSON.stringify(data) });
      note.reciprocal = { consentId: data.consentId, calendarId: result.calendarId };
      finishConsent(note);
      linked();
    }
    function choose() {
      const ids = myCalendars();
      panel.innerHTML = `<strong>Let ${escapeHTML(calendar.ownerName)} send a gift back?</strong>
        <p>Invite them to send one gift. Your calendar link stays private. Disconnect anytime.</p>
        <button type="button" id="return-create" class="button button-light button-wide">Create &amp; link a free calendar for ${escapeHTML(note.author)}</button>
        ${ids.length ? '<button type="button" class="text-button" id="return-choose">Choose an existing calendar</button>' : ''}`;
      panel.querySelector('#return-create').onclick = () => run(() => connect());
      const picker = panel.querySelector('#return-choose');
      if (picker) picker.onclick = () => run(async () => {
        const options = await Promise.all(ids.map(id => api('calendars/' + id).catch(() => null)));
        for (const item of options) {
          if (!item || item.mode !== 'friends' || item.review || item.year !== calendar.year) continue;
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'button button-light button-wide';
          button.dataset.returnCalendar = '';
          button.textContent = 'Link ' + item.ownerName + ' · ' + item.length + ' days · ' + item.id.slice(-4).toUpperCase();
          button.onclick = () => run(() => connect(item.id));
          panel.append(button);
        }
        if (panel.querySelector('[data-return-calendar]')) picker.remove();
        else showToast('No active friends calendars found on this device.');
      });
    }
    if (note.reciprocal) linked();
    else choose();
  }

  async function showReturn(note, paper) {
    const path = 'notes/' + note.id + '/return';
    const auth = headers(ownerToken(calendar.id));
    const options = await api(path, { headers: auth });
    if (!paper.isConnected || (!options.available && !options.sent)) return;
    const panel = document.createElement('section');
    panel.className = 'reciprocal-panel';
    panel.dataset.clarityMask = 'true';
    paper.after(panel);
    const sent = () => { panel.innerHTML = '<strong id="return-sent" role="status">Your return gift is tucked away.</strong>'; };
    if (options.sent) return sent();
    panel.innerHTML = `<button type="button" class="button button-primary button-wide" aria-expanded="false" aria-controls="return-form" id="return-start">Send ${escapeHTML(note.author)} a gift back →</button>
      <form id="return-form" hidden>
        <p>Leave a signed note in your friend’s calendar. This counts as one of your three gifts.</p>
        <label class="field-label" for="return-door">Choose an empty door</label>
        <select class="text-input" id="return-door">${options.doors.map(number => `<option value="${number}">Door ${number} · December ${24 - options.length + number}</option>`).join('')}</select>
        <label class="field-label" for="return-body">Your note · Up to 200 characters</label>
        <textarea id="return-body" rows="3" required placeholder="Your note made me remember…"></textarea>
        <label class="field-label" for="return-author">Signed by</label>
        <input id="return-author" class="text-input" required maxlength="40" autocomplete="nickname" value="${escapeHTML(calendar.ownerName)}">
        <button type="submit" class="button button-primary button-wide">Send my gift</button>
      </form>`;
    const start = panel.querySelector('#return-start'), form = panel.querySelector('form');
    start.onclick = () => {
      form.hidden = !form.hidden;
      start.setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) {
        reportSiteEvent('reciprocal_click');
        form.querySelector('#return-body').focus();
      }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (form.inert) return;
      const body = form.querySelector('#return-body').value.trim();
      if (!body || [...body].length > 200) return showToast('Write a note of up to 200 characters.');
      form.inert = true;
      try {
        const data = { consentId: options.consentId, door: Number(form.querySelector('#return-door').value),
          body, sticker: '🎁', authorName: form.querySelector('#return-author').value.trim() };
        const result = await api(path, { method: 'POST', headers: auth, body: JSON.stringify(data) });
        reportSiteEvent('reciprocal_sent');
        sent();
        if (panel.isConnected) window.showSnowflakeReward?.(result.reward);
      } catch (error) { showToast(error.message); }
      finally { form.inert = false; }
    };
  }

  function noteOpened(note, fresh) {
    const door = calendar.doors.find(item => item.note?.id === note.id);
    if (!door) return;
    if (door.mine) {
      if (note.replyUnread) api('notes/' + note.id + '/read', {
        method: 'POST', headers: headers(), body: JSON.stringify({ version: note.replyVersion })
      }).then(result => {
        if (!result.read) return;
        reportSiteEvent('reciprocal_read', { kind: 'reply' });
        note.replyUnread = false;
        board();
      }).catch(() => { /* Keep the unread reminder for the next visit. */ });
      offer(note);
    } else if (calendar.owner && calendar.opened.includes(door.number)) {
      if (fresh && door.returnGift) reportSiteEvent('reciprocal_read', { kind: 'gift' });
      if (!note.anonymous && !calendar.review) showReturn(note, modalContent.querySelector('.letter-paper')).catch(() => {});
    }
  }

  function sent(note) {
    if (!note || note.anonymous) return;
    offer(note, modalContent.querySelector('#modal-add-another, #modal-make-calendar'));
    modalContent.querySelector('#modal-make-calendar').textContent = 'Make a separate calendar without linking';
  }

  return { board, sent, note: noteOpened };
})();
