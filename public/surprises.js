let surpriseCleanup = () => {};
const sweaterNames = { gingerbread: 'Cookie chaos', reindeer: 'Disco reindeer', tree: 'Too much tinsel' };
let surpriseFeatures;
async function getSurpriseFeatures() {
  if (!surpriseFeatures) surpriseFeatures = api('features').catch(error => { surpriseFeatures = null; throw error; });
  return surpriseFeatures;
}
function surpriseHeaders() {
  return { 'x-writer-token': writerToken(), ...(calendar?.owner ? { authorization: `Bearer ${ownerToken(calendar.id)}` } : {}) };
}
function surpriseHub() {
  return `<section class="surprise-hub"><div><p class="eyebrow">MORE WAYS TO MAKE THEIR DAY</p><h2>A familiar voice. A wonderfully silly sweater.</h2><p>Friends can tuck a voice message, a song, a playlist or a kindness invitation into a gift. Add a sweater party, or start a separate story to read together.</p></div><div class="surprise-hub-actions"><a class="button button-primary" href="/play">Send a gift or play together →</a><button class="button button-light" data-start-story>Start a story calendar</button></div></section>`;
}
function bindSurpriseHub() {
  document.querySelectorAll('[data-start-story]').forEach(button => button.onclick = showStoryCreate);
}

async function wavFromRecording(blob) {
  const context = new AudioContext();
  let decoded;
  try { decoded = await context.decodeAudioData(await blob.arrayBuffer()); }
  finally { await context.close(); }
  const samples = Math.min(480000, Math.floor(decoded.duration * 16000));
  if (samples < 1) throw new Error('That recording was empty. Please try again.');
  const offline = new OfflineAudioContext(1, samples, 16000);
  const source = offline.createBufferSource(); source.buffer = decoded; source.connect(offline.destination); source.start();
  const rendered = await offline.startRendering();
  const bytes = new ArrayBuffer(44 + samples * 2), view = new DataView(bytes);
  const word = (offset, text) => [...text].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); word(8, 'WAVE'); word(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, samples * 2, true);
  rendered.getChannelData(0).forEach((sample, index) => view.setInt16(44 + index * 2, Math.max(-1, Math.min(1, sample)) * (sample < 0 ? 32768 : 32767), true));
  return new Blob([bytes], { type: 'audio/wav' });
}

function mountVoiceRecorder(mount, initial = null) {
  let blob, stream, recorder, timer, started, url, active = true, processing = false;
  const noteForm = mount.closest('#note-form');
  mount.setAttribute('data-clarity-mask', 'true');
  mount.innerHTML = `<div class="voice-editor"><p class="field-label">Say it in your own voice <span>Optional · up to 30 seconds</span></p><p>${mount.closest('#note-form') ? 'Only you and the maker can listen. Anonymous hides your written name, but friends may recognize your voice.' : 'Record a memory or a warm hello. It stays here until you share or send it.'}</p><button class="button button-light" id="record-voice" type="button">Record a voice gift</button><button class="button button-light" id="stop-voice" type="button" hidden>Stop recording</button><span id="voice-timer" role="status"></span><audio id="voice-preview" controls preload="none" hidden></audio><button class="text-button" id="remove-draft-voice" type="button" hidden>Remove recording</button><p class="voice-status" role="status"></p></div>`;
  const record = mount.querySelector('#record-voice'), stop = mount.querySelector('#stop-voice'), status = mount.querySelector('.voice-status'), preview = mount.querySelector('audio'), remove = mount.querySelector('#remove-draft-voice');
  const stopTracks = () => { stream?.getTracks().forEach(track => track.stop()); stream = null; clearInterval(timer); };
  const clear = () => {
    if (noteForm) clearCheckoutVoice(calendar.id);
    blob = null; if (url) URL.revokeObjectURL(url); url = null;
    preview.pause(); preview.removeAttribute('src'); preview.hidden = remove.hidden = true; record.textContent = 'Record a voice gift';
  };
  function ready(result) {
    blob = result; url = URL.createObjectURL(blob); preview.src = url;
    preview.hidden = remove.hidden = false;
    status.textContent = noteForm ? 'Listen before sending. If you open checkout, this tab keeps a temporary copy for up to 30 minutes. Audio uploads only when you send.' : 'Listen before sending. Your recording is ready.';
    record.textContent = 'Record again';
    mount.querySelector('#voice-timer').textContent = '';
  }
  if (noteForm?.hfPendingVoice) {
    ready(noteForm.hfPendingVoice);
    noteForm.hfPendingVoice = null;
    clearCheckoutVoice(calendar.id);
    status.textContent = 'Your recording is back. The temporary checkout copy has been deleted. Listen before sending.';
  } else if (initial) ready(initial);
  record.onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.AudioContext || !window.OfflineAudioContext) { status.textContent = 'Voice recording is not supported here. You can still write a lovely text note.'; return; }
    record.disabled = true; status.textContent = 'Allow microphone access in your browser to start.';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active) { stopTracks(); return; }
      clear();
      const chunks = []; recorder = new MediaRecorder(stream);
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stopTracks(); stop.hidden = true; processing = true; status.textContent = 'Preparing your voice gift…';
        try {
          const result = await wavFromRecording(new Blob(chunks, { type: recorder.mimeType }));
          if (!active) return;
          ready(result);
        } catch (error) { if (active) status.textContent = error.message; }
        finally { processing = false; record.disabled = false; }
      };
      recorder.start(); started = Date.now(); stop.hidden = false; record.hidden = true; status.textContent = 'Recording. A small hello is plenty.';
      const tick = () => { const seconds = Math.floor((Date.now() - started) / 1000); mount.querySelector('#voice-timer').textContent = `${Math.min(30, seconds)} / 30 sec`; if (seconds >= 30) stop.click(); };
      timer = setInterval(tick, 200); tick();
    } catch { stopTracks(); status.textContent = 'Microphone access was not available. Check your browser permission or use text.'; record.disabled = false; }
  };
  stop.onclick = () => { if (recorder?.state === 'recording') recorder.stop(); record.hidden = false; };
  remove.onclick = () => { clear(); status.textContent = 'Recording removed. Your words can be the whole gift.'; };
  surpriseCleanup = () => { active = false; if (recorder?.state === 'recording') recorder.stop(); stopTracks(); if (url) URL.revokeObjectURL(url); };
  return { get blob() { return blob; }, get busy() { return record.disabled || processing || recorder?.state === 'recording' || Boolean(stream); } };
}

async function uploadVoice(noteId, blob) {
  const response = await fetch(`/api/notes/${encodeURIComponent(noteId)}/voice`, { method: 'PUT', headers: { 'content-type': 'audio/wav', 'x-writer-token': writerToken() }, body: blob });
  const data = await response.json();
  if (response.status === 409) {
    const saved = await api(`notes/${encodeURIComponent(noteId)}`, { headers: { 'x-writer-token': writerToken() } });
    if (saved.voice) return;
  }
  if (!response.ok) throw new Error(data.error || 'Your voice gift could not be uploaded.');
}
function retryVoiceUpload(noteId, blob, door) {
  openModal(`<button class="modal-close" aria-label="Close">×</button><h2>Your text is saved.</h2><p class="modal-subtitle">The voice upload did not finish. Retry within ten minutes, or keep your text as the gift.</p><button class="button button-primary button-wide" id="retry-voice">Retry voice upload</button><button class="text-button" id="keep-text">Keep my text gift</button>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#keep-text').onclick = () => openSentNote(door);
  modalContent.querySelector('#retry-voice').onclick = async event => {
    const button = event.currentTarget; button.disabled = true;
    try { await uploadVoice(noteId, blob); await loadCalendar(calendar.id); openSentNote(door); }
    catch (error) { showToast(error.message); button.disabled = false; }
  };
}
function bindNoteSurprises(note) {
  const mount = modalContent.querySelector('.note-surprises');
  if (!mount) return;
  if (note.voice) {
    const panel = document.createElement('section'); panel.className = 'voice-gift'; panel.setAttribute('data-clarity-mask', 'true');
    panel.innerHTML = `<p class="eyebrow">A VOICE TO KEEP CLOSE</p><p>${Math.ceil(note.voiceSeconds)} seconds, from your friend.</p><button class="button button-primary" id="listen-voice">Unwrap the voice message</button><audio controls preload="none" hidden></audio><p class="voice-status" role="status"></p><button class="text-button danger-text" id="delete-voice">Remove this recording</button>`;
    mount.append(panel);
    const audio = panel.querySelector('audio'); let active = true;
    const cleanup = surpriseCleanup; surpriseCleanup = () => { cleanup(); active = false; audio.pause(); audio.removeAttribute('src'); };
    panel.querySelector('#listen-voice').onclick = async event => {
      const button = event.currentTarget; button.disabled = true;
      try {
        const access = await api(`notes/${note.id}/voice-access`, { method: 'POST', headers: surpriseHeaders(), body: '{}' });
        if (!active) return;
        audio.src = access.url; audio.hidden = false; button.textContent = 'Refresh listening link';
        panel.querySelector('.voice-status').textContent = 'This private listening link lasts five minutes.';
      } catch (error) { showToast(error.message); }
      finally { button.disabled = false; }
    };
    panel.querySelector('#delete-voice').onclick = () => {
      panel.querySelector('#delete-voice').hidden = true;
      const confirm = document.createElement('div'); confirm.className = 'voice-remove-confirm';
      confirm.innerHTML = '<p>Remove the recording permanently? The text note will stay.</p><button class="button button-primary" id="confirm-remove-voice">Remove recording</button><button class="text-button" id="cancel-remove-voice">Keep it</button>'; panel.append(confirm);
      confirm.querySelector('#cancel-remove-voice').onclick = () => { confirm.remove(); panel.querySelector('#delete-voice').hidden = false; };
      confirm.querySelector('#confirm-remove-voice').onclick = async event => {
        event.currentTarget.disabled = true;
        try { await api(`notes/${note.id}/voice`, { method: 'DELETE', headers: surpriseHeaders() }); note.voice = false; await loadCalendar(calendar.id); showNote(note); showToast('The recording was removed.'); }
        catch (error) { event.currentTarget.disabled = false; showToast(error.message); }
      };
    };
  }
  if (note.kindnessId) getSurpriseFeatures().then(features => {
    if (!mount.isConnected) return;
    const option = features.kindness.find(option => option.id === note.kindnessId); if (!option) return;
    const panel = document.createElement('section'); panel.className = 'kindness-gift';
    panel.innerHTML = `<p class="eyebrow">A LITTLE GOOD TOGETHER</p><h3>${escapeHTML(option.title)}</h3><p>${escapeHTML(option.description)}</p>${option.url ? `<a class="button button-light" href="${escapeHTML(option.url)}" target="_blank" rel="noopener noreferrer">Visit Feeding America’s official giving page ↗</a><p class="external-note">Giving is optional. You are leaving this site. We do not collect donations, receive a commission or verify donations. This is not a partnership.</p>` : ''}${calendar.owner ? `<button class="button button-light" id="remember-kindness" ${note.kindnessDone ? 'disabled' : ''}>${note.kindnessDone ? 'Kind moment saved' : 'Save this as a kind moment'}</button><p class="external-note">A personal memory, not a donation receipt.</p>` : ''}`;
    mount.append(panel);
    panel.querySelector('#remember-kindness')?.addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true;
      try { await api(`calendars/${calendar.id}/kindness`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ noteId: note.id }) }); note.kindnessDone = true; button.textContent = 'Kind moment saved'; celebratePromise(); }
      catch (error) { button.disabled = false; showToast(error.message); }
    });
  }).catch(error => showToast(error.message));
}

function sweaterButtons() {
  return `<div class="sweater-grid">${Object.entries(sweaterNames).map(([id, name]) => `<button class="sweater-choice" data-sweater="${id}"><img src="/art/sweaters/${id}.svg" alt="${name}, an illustrated Christmas sweater" width="150" height="150"><strong>${name}</strong><span class="sweater-result"></span></button>`).join('')}</div>`;
}
async function showSweaterParty() {
  try {
    const status = await api(`calendars/${calendar.id}/sweaters`, { headers: surpriseHeaders() });
    if (!status.enabled && !calendar.owner) return showToast('Ask the calendar maker to start the sweater party first.');
    const next = calendar.doors.find(door => !door.unlocked);
    if (!status.enabled && !next) return showToast('All dates have opened. Start a party on a new calendar.');
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">THE GREAT CHRISTMAS SWEATER PARTY</p><h2>So silly. So festive.</h2><p class="modal-subtitle">${status.enabled ? status.revealed ? 'The votes are in. Meet your wonderfully silly favorites.' : `Pick the sweater you would wear. Results stay wrapped until December ${decemberDay(status.revealDoor)}, in the maker’s time zone. You can change your vote until then.` : 'Start a little party for everyone with your calendar link. One vote per browser; no photos, names or prizes.'}</p>${status.enabled ? sweaterButtons() : `<form id="start-sweaters"><label class="field-label" for="reveal-day">Reveal results on December</label><input class="text-input" id="reveal-day" type="number" min="${decemberDay(next.number)}" max="24" value="24" required><p>The reveal date must be in the future and cannot be changed after the party starts.</p><button class="button button-primary">Start the sweater party</button></form>`}<p class="sweater-status" role="status"></p>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close();
    if (status.enabled && !status.revealed) {
      const invite = document.createElement('button');
      invite.className = 'button button-primary button-wide';
      invite.id = 'party-invite';
      invite.textContent = 'Invite friends to vote →';
      invite.onclick = () => openInviteDialog(null,true);
      modalContent.append(invite);
    }
    if (!status.enabled) {
      modalContent.querySelector('#start-sweaters').onsubmit = async event => { event.preventDefault(); const button = event.currentTarget.querySelector('button'); button.disabled = true; try { await api(`calendars/${calendar.id}/sweaters`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ revealDoor: Number(document.querySelector('#reveal-day').value) - decemberDay(1) + 1 }) }); await showSweaterParty(); } catch (error) { button.disabled = false; showToast(error.message); } };
      return;
    }
    const paint = value => {
      modalContent.querySelectorAll('[data-sweater]').forEach(button => { button.classList.toggle('selected', button.dataset.sweater === value); button.setAttribute('aria-pressed', String(button.dataset.sweater === value)); });
    };
    paint(status.mine);
    if (status.revealed) {
      const max = Math.max(0, ...status.results.map(row => row.votes));
      modalContent.querySelectorAll('[data-sweater]').forEach(button => { const votes = status.results.find(row => row.choice === button.dataset.sweater)?.votes || 0; button.disabled = true; button.querySelector('.sweater-result').textContent = `${votes} ${votes === 1 ? 'vote' : 'votes'}${max && votes === max ? ' · Crowd favorite' : ''}`; });
    } else modalContent.querySelectorAll('[data-sweater]').forEach(button => button.onclick = async () => {
      const buttons = [...modalContent.querySelectorAll('[data-sweater]')]; buttons.forEach(item => item.disabled = true);
      try { await api(`calendars/${calendar.id}/sweaters`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ choice: button.dataset.sweater }) }); paint(button.dataset.sweater); modalContent.querySelector('.sweater-status').textContent = 'Your vote is tucked away. Invite friends to pick theirs!'; }
      catch (error) { showToast(error.message); }
      finally { buttons.forEach(item => item.disabled = false); }
    });
  } catch (error) { showToast(error.message); }
}
async function mountCalendarSurprises() {
  const mount = document.createElement('section'); mount.className = 'calendar-surprise-actions';
  mount.innerHTML = `<div><h3>A little party on the side</h3><p>Choose an outrageously festive sweater with your friends.</p></div><button class="button button-light" id="sweater-party">Christmas sweater party →</button>`;
  const target = document.querySelector('.calendar-extras'); if (!target) return;
  if (!calendar.owner) {
    try { const poll = await api(`calendars/${calendar.id}/sweaters`, { headers: surpriseHeaders() }); if (!poll.enabled || !target.isConnected) return; } catch { return; }
  }
  target.prepend(mount); mount.querySelector('button').onclick = () => showSweaterParty();
}

function showStoryCreate() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A SEPARATE ADVENTURE · FREE</p><h2>The Star We Made</h2><p class="modal-subtitle">An original cozy mystery in 24 small chapters. Read one each day in December, then choose together what happens next. Yesterday’s group choice changes today’s opening. Ties follow the first path. Your friends’ notes stay in their own calendar.</p><form id="create-story"><label class="field-label" for="story-name">Your name</label><input class="text-input" id="story-name" maxlength="40" required placeholder="e.g. Charlie"><p>One chapter opens each December day in your time zone. Past chapters open right away.</p><button class="button button-primary button-wide">Create our story calendar →</button></form>${playJoinFields('story')}`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  bindPlayJoin('story');
  modalContent.querySelector('#create-story').onsubmit = async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('button'); button.disabled = true;
    try {
      const secret = randomToken(), recovery = randomToken().slice(0, 16);
      const result = await api('calendars', { method: 'POST', body: JSON.stringify({ ownerName: document.querySelector('#story-name').value, theme: 'snowy', mode: 'story', year: calendarYear(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ownerToken: secret, ownerPassword: recovery }) });
      localSet(`hf-owner-${result.id}`, result.ownerToken); localSet(`hf-recovery-${result.id}`, recovery); modal.close(); history.pushState({}, '', `/calendar/${result.id}`); await loadCalendar(result.id);
    } catch (error) { showToast(error.message); button.disabled = false; }
  };
}
async function renderStoryCalendar() {
  document.body.className = 'calendar-page story-page'; document.title = 'The Star We Made — Advent With Friends';
  try {
    const result = await api(`calendars/${calendar.id}/story`, { headers: surpriseHeaders() });
    const today = result.chapters.find(chapter => chapter.choiceOpen);
    const read = JSON.parse(localGet(`hf-story-read-${calendar.id}`) || '[]');
    app.innerHTML = `<section class="story-calendar"><p class="eyebrow">${calendar.year} · AN ORIGINAL STORY TO SHARE</p><h1>${escapeHTML(result.title)}</h1><p>A cozy mystery for ${escapeHTML(calendar.ownerName)} and friends. Read each day, then choose the next little turn together.</p><div class="story-controls"><button class="button button-primary" id="share-calendar">Invite friends to read &amp; choose →</button>${today ? `<button id="today-story" class="button button-light">Read &amp; vote · Dec ${today.day}</button>` : ''}</div><div class="story-progress">${read.length} of 24 chapters read on this device</div><div class="story-grid">${result.chapters.map(chapter => `<button class="story-door ${read.includes(chapter.day) ? 'is-read' : ''}" data-chapter="${chapter.day}" ${chapter.unlocked ? '' : 'disabled'}><span>December ${chapter.day}</span><strong>${chapter.unlocked ? escapeHTML(chapter.title) : 'A chapter still wrapped'}</strong><small>${chapter.unlocked ? read.includes(chapter.day) ? 'Read again →' : 'Read chapter →' : 'Opens on its day'}</small></button>`).join('')}</div><div class="story-controls"><button class="button button-light" id="copy-link">Copy story link</button>${calendar.owner ? '<button class="button button-light" id="daily-reminder">Add daily reminder</button><button class="text-button" id="owner-help">Save my recovery code</button><button class="text-button danger-text" id="delete-calendar">Delete story calendar</button>' : '<button class="text-button" id="owner-help">I made this story calendar</button>'}</div><p class="external-note">Choices close when the next chapter opens in the maker’s time zone. One vote per browser, changeable until then. A tie or no votes follows the first path. This is original fiction, separate from your private notes.</p><a class="text-button" href="/">Make a friends’ notes calendar →</a></section>`;
    app.querySelector('#today-story')?.addEventListener('click', () => showStoryChapter(today));
    app.querySelectorAll('[data-chapter]').forEach(button => button.onclick = () => showStoryChapter(result.chapters.find(chapter => chapter.day === Number(button.dataset.chapter))));
    document.querySelector('#share-calendar').onclick = shareCalendar; document.querySelector('#copy-link').onclick = copyCalendarLink;
    document.querySelector('#daily-reminder')?.addEventListener('click', downloadReminder);
    document.querySelector('#owner-help').onclick = () => calendar.owner ? recoveryInfo() : ownerLogin();
    document.querySelector('#delete-calendar')?.addEventListener('click', deleteCalendar);
  } catch (error) {
    app.innerHTML = '<section class="story-calendar"><h1>Couldn’t load this story</h1><button class="button button-primary">Try again</button></section>';
    app.querySelector('button').onclick = renderStoryCalendar;
  }
}
function showStoryChapter(chapter) {
  if (!chapter.unlocked) return;
  {
    const key = `hf-story-read-${calendar.id}`, read = JSON.parse(localGet(key) || '[]'); if (!read.includes(chapter.day)) { read.push(chapter.day); localSet(key, JSON.stringify(read)); }
    document.querySelector('.story-progress').textContent = `${read.length} of 24 chapters read on this device`; document.querySelector(`[data-chapter="${chapter.day}"]`)?.classList.add('is-read');
  }
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">THE STAR WE MADE · DECEMBER ${chapter.day}</p><h2>${escapeHTML(chapter.title)}</h2><article class="story-text">${chapter.lead ? `<p class="story-lead">${escapeHTML(chapter.lead)}</p>` : ''}<p>${escapeHTML(chapter.body)}</p></article>${chapter.choices.length ? `<section class="story-choice-panel"><h3>Which little turn should we take?</h3><p>${chapter.choiceOpen ? 'Choose together. The group’s winning choice becomes tomorrow’s opening.' : 'This choice is now closed. Read the next chapter to see the path your group took.'}</p><div class="story-choices">${chapter.choices.map((choice, index) => `<button class="button button-light ${chapter.mine === index ? 'selected' : ''}" data-story-choice="${index}" ${chapter.choiceOpen ? '' : 'disabled'} aria-pressed="${chapter.mine === index}">${escapeHTML(choice)}</button>`).join('')}</div><p class="story-vote-status" role="status"></p></section>` : '<p class="story-ending">24 chapters. One Christmas made together. Your story is here to reread.</p>'}<button class="text-button centered" id="story-invite">Invite friends to read together →</button>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#story-invite').onclick = shareCalendar;
  modalContent.querySelectorAll('[data-story-choice]').forEach(button => button.onclick = async () => {
    const buttons = [...modalContent.querySelectorAll('[data-story-choice]')]; buttons.forEach(item => item.disabled = true);
    try {
      await api(`calendars/${calendar.id}/story`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ episode: chapter.day, choice: Number(button.dataset.storyChoice) }) });
      buttons.forEach(item => { item.classList.toggle('selected', item === button); item.setAttribute('aria-pressed', String(item === button)); }); chapter.mine = Number(button.dataset.storyChoice);
      modalContent.querySelector('.story-vote-status').textContent = 'Your choice is saved. Come back tomorrow to see where it leads.';
    } catch (error) { showToast(error.message); }
    finally { buttons.forEach(item => item.disabled = false); }
  });
}

function playJoinFields(kind) {
  const gift = kind === 'gift';
  const recent = !gift && localGet(kind === 'story' ? 'hf-last-story' : 'hf-last-friends');
  return `<section class="play-join" data-clarity-mask="true">
    <label class="field-label" for="play-link">${gift ? 'Or leave it in a friend’s calendar' : kind === 'story' ? 'Join a story' : 'Open an existing calendar'}</label>
    <div class="play-search"><input id="play-link" class="text-input" type="text" autocomplete="off" placeholder="Paste calendar link or code" maxlength="512">
    <button class="button button-light" type="button" id="play-find">${gift ? 'Find dates' : 'Open'} →</button></div>
    ${recent && ownerToken(recent) ? '<button type="button" id="play-recent" class="text-button">Open my last calendar →</button>' : ''}
    <div class="play-destination"></div><p class="join-feedback" role="status"></p>
  </section>`;
}

function parsePlayInvite(input) {
  let id = input.trim(), door = 0;
  if (/^https?:\/\//i.test(id)) {
    const link = new URL(id);
    if (link.origin !== location.origin && link.origin !== 'https://adventwithfriends.giving') throw new Error('Use a link from Advent With Friends.');
    id = link.pathname.match(/^\/calendar\/([a-f0-9]{16})\/?$/i)?.[1] || '';
    door = Number(link.searchParams.get('door'));
  }
  id = id.replace(/[\s-]/g,'').toLowerCase();
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error('Paste the calendar link or its 16-character code.');
  return {id,door};
}

function bindPlayJoin(kind, readGift) {
  const pane = modalContent.querySelector('.play-join');
  const input = pane.querySelector('#play-link'), find = pane.querySelector('#play-find');
  const status = pane.querySelector('.join-feedback'), destination = pane.querySelector('.play-destination');
  input.oninput = () => { destination.replaceChildren(); status.textContent = ''; };
  input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); find.click(); } };
  pane.querySelector('#play-recent')?.addEventListener('click', () => {
    input.value = localGet(kind === 'story' ? 'hf-last-story' : 'hf-last-friends');
    find.click();
  });
  find.onclick = async () => {
    destination.replaceChildren();
    status.textContent = 'Looking up your invitation…';
    find.disabled = input.disabled = true;
    try {
      const {id,door} = parsePlayInvite(input.value);
      const headers = {'x-writer-token':writerToken()};
      if (ownerToken(id)) headers.authorization = `Bearer ${ownerToken(id)}`;
      const target = await api(`calendars/${id}`, {headers});
      if (!target.id) throw new Error('Unable to read this calendar. Please try again.');
      if ((target.mode === 'story') !== (kind === 'story')) throw new Error(kind === 'story' ? 'Please enter a story invitation. This link is for gifts.' : 'This link is for a story. Use a gift calendar instead.');
      if (kind === 'sweaters' && !target.owner) {
        const poll = await api(`calendars/${id}/sweaters`, {headers});
        if (!poll.enabled) throw new Error('The maker hasn’t started a party on this calendar yet.');
      }
      if (!pane.isConnected || !modal.open) return;
      const open = () => {
        modal.close();
        history.pushState({},'',`/calendar/${id}`);
        calendar = target;
        renderCalendar();
        reportPageView();
        window.scrollTo({top:0,behavior:'instant'});
      };
      if (kind !== 'gift') {
        open();
        if (kind === 'sweaters') await showSweaterParty();
        return;
      }
      if (target.owner) throw new Error('This is your calendar. Use a friend’s invitation, or share your gift directly.');
      if (target.review) throw new Error('This calendar is closed for the season. You can still share directly.');
      if (target.doors.filter(d=>d.mine).length >= 3) throw new Error('You’ve filled your three doors here. You can still share directly.');
      const empty = target.doors.filter(d => !d.filled);
      if (!empty.length) throw new Error('Every door has a gift. You can still share yours directly.');
      const suggested = empty.find(d=>d.number===door) || empty.find(d=>!d.unlocked) || empty[0];
      destination.innerHTML = `<label class="field-label" for="play-day">Choose a day for ${escapeHTML(target.ownerName)}</label>
        <select class="text-input" id="play-day">${empty.map(d=>`<option value="${d.number}" ${d===suggested?'selected':''}>December ${24-target.length+d.number} · Door ${d.number}${d.unlocked?' · Opens now':''}</option>`).join('')}</select>
        <button class="button button-primary button-wide" id="play-continue">Review before sending →</button>`;
      status.textContent = door && door !== suggested.number ? 'That date is unavailable. Choose another open door.' : '';
      destination.scrollIntoView({block:'nearest'});
      destination.querySelector('#play-continue').onclick = async () => {
        const gift = readGift(status);
        if (!gift) return;
        if (gift.recording) {
          const available = await getSurpriseFeatures().then(f => f.voice).catch(() => false);
          if (!available) { status.textContent = 'Voice delivery is unavailable. Share the recording directly instead.'; return; }
          if (!modal.open || !destination.querySelector('#play-day') || !pane.isConnected) return;
        }
        if (localGet(draftKey(id)) && !confirm('Replace your saved text draft on this calendar with this new gift?')) return;
        const number = Number(destination.querySelector('#play-day').value);
        open();
        showNoteForm(number, gift);
      };
    } catch (error) { status.textContent = error.message; }
    finally { find.disabled = input.disabled = false; }
  };
}

function startPartyCalendar() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">THE SWEATER PARTY</p>
    <h2>Which one would you wear?</h2>
    <div class="party-lineup">${Object.keys(sweaterNames).map(id=>`<img src="/art/sweaters/${id}.svg" alt="${sweaterNames[id]}">`).join('')}</div>
    <p class="modal-subtitle">Start a free gift calendar, then choose when to reveal the votes. Already invited? Open the link below.</p>
    <form id="create-party" class="play-stack">
      <label class="field-label" for="party-name">Your name</label><input class="text-input" id="party-name" name="ownerName" required maxlength="40">
      <select class="text-input" name="length" aria-label="Calendar length"><option value="12">12 days · December 13–24</option><option value="24">24 days · December 1–24</option></select>
      <button type="submit" class="button button-primary">Create a party calendar →</button>
    </form>${playJoinFields('sweaters')}`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  const partyForm = modalContent.querySelector('#create-party');
  watchTaskStart(partyForm, 'shared_calendar');
  partyForm.onsubmit = createCalendar;
  bindPlayJoin('sweaters');
}

const playGifts = {
  tree: ['Christmas Wish Tree', 'Tap the 3D tree to reveal a wish. Make a free card for a friend.', 'wish-tree.webp'],
  voice: ['Voice note', 'Record up to 30 seconds.', 'gifts/blue.webp'],
  song: ['A song for you', 'Turn a memory into a song on VoiceToSong.', 'gifts/cranberry.webp'],
  playlist: ['Holiday playlist', 'Send a playlist or make a beat.', 'gifts/plum.webp'],
  kindness: ['Kindness card', 'Send a thank-you and pass it on.', 'gifts/green.webp'],
  sweaters: ['Sweater party', 'Invite friends to vote for a sweater.', 'sweaters/reindeer.svg'],
  story: ['The Star We Made', 'Choose the next twist in a 24-day story.', 'lumi-refined.webp']
};

function renderPlayground() {
  calendar = null;
  document.body.className = 'playground-page';
  document.title = 'Christmas Playground | Advent With Friends';
  app.innerHTML = `<section class="playground">
    <p class="eyebrow">CHRISTMAS PLAYGROUND</p>
    <h1>Make someone’s day.</h1>
    <p>Share a gift now, tuck it into a friend’s calendar, or start a game together.</p>
    <div class="playground-grid">${Object.entries(playGifts).map(([kind,[name,description,image]])=>`
      <button class="play-card" ${kind==='song'?'data-song':`data-demo="${kind}"`}>
        <img src="/art/${image}" alt=""><span><strong>${name}</strong>${description}</span><b aria-hidden="true">→</b>
      </button>`).join('')}</div>
    <a class="button button-light" href="/#make-calendar">Make my own calendar →</a>
  </section>`;
  app.querySelectorAll('.play-card').forEach(button => button.onclick = () => {
    const kind = button.dataset.demo || 'song';
    if (kind === 'tree') { location.href = '/christmas-tree/'; return; }
    if (kind === 'sweaters') return startPartyCalendar();
    if (kind === 'story') return showStoryCreate();
    showPlayGift(kind);
  });
}

function showPlayGift(kind) {
  const song = kind === 'song', music = song || kind === 'playlist';
  openModal(`<button class="modal-close" aria-label="Close">×</button>
    <p class="eyebrow">A CHRISTMAS GIFT</p><h2>${playGifts[kind][0]}</h2>
    <div class="play-stack" data-clarity-mask="true">
      ${kind==='voice' ? '<div id="play-record"></div>' : ''}
      ${song ? `<a id="make-song" class="button button-primary" href="https://voicetosong.org/music-gift/" target="_blank" rel="noopener noreferrer">Create a song on VoiceToSong ↗</a>
        <a class="text-button" target="_blank" rel="noopener noreferrer" href="https://voicetosong.org/">Turn your own voice into a song ↗</a>
        <p>Make your song card in the new tab. VoiceToSong sets its own prices. Return with the finished Music Gift share link, not your order link. Check it will still work on opening day.</p>` : ''}
      ${kind==='playlist' ? `<p>Choose Share → Copy link on a Spotify or Apple Music playlist, or <a href="https://aibeatmaker.org/#studio" target="_blank" rel="noopener noreferrer">create a beat on BeatMaker ↗</a>.</p>` : ''}
      ${music ? `<label class="field-label" for="play-music">${song?'VoiceToSong gift link':'Playlist or beat link'}</label>
        <input class="text-input" type="url" id="play-music" maxlength="4096" autocomplete="off" placeholder="${song?'Paste your Music Gift link':'https://open.spotify.com/playlist/…'}">` : ''}
      ${kind==='kindness' ? `<label class="field-label" for="play-kindness">Invite them to pass it on</label>
        <select id="play-kindness" class="text-input"><option value="thank-you">Thank someone who made you smile.</option><option value="help-neighbor">Lend a neighbor a hand today.</option></select>` : ''}
      <label class="field-label" for="play-message">Your note <span>Up to 200 characters</span></label>
      <textarea class="text-input" rows="3" maxlength="200" id="play-message" placeholder="I still smile when I think of…">${kind==='kindness'?'Thank you for making ordinary days feel a little more like Christmas.':''}</textarea>
      <button class="button button-primary" id="share-now">Share now →</button>
      <p class="play-feedback" role="status"></p>
    </div>${playJoinFields('gift')}`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  const stack = modalContent.querySelector('.play-stack');
  const voice = kind==='voice' && mountVoiceRecorder(stack.querySelector('#play-record'));
  const invitation = stack.querySelector('#play-kindness');
  const feedback = stack.querySelector('.play-feedback');
  let validateMusic;
  if (music) {
    const share = stack.querySelector('#share-now');
    share.disabled = true;
    import('/playlist-link.js').then(m => {
      validateMusic = m.playlistLink;
      share.disabled = false;
    }).catch(() => {
      feedback.textContent = 'Music links could not load. Please refresh and try again.';
    });
  }
  function readGift(status) {
    status.textContent = '';
    if (voice.busy) { status.textContent='Stop recording and wait for the preview first.'; return; }
    if (music && !validateMusic) { status.textContent = 'Music links are still loading. Please try again.'; return; }
    const playlistUrl = music ? validateMusic(stack.querySelector('#play-music').value) : null;
    if (music && (!playlistUrl || song !== playlistUrl.startsWith('https://voicetosong.org/'))) {
      status.textContent = song ? 'Paste a VoiceToSong Music Gift link ending in #open=…' : 'Paste a Spotify or Apple Music playlist or a BeatMaker share link.';
      return;
    }
    const message = stack.querySelector('#play-message').value.trim() || (music ? 'I picked this music just for you.' : voice.blob ? 'A Christmas message, in my own voice.' : '');
    if (!message) { status.textContent=voice ? 'Write a note or record a message first.' : 'Write a little thank-you first.'; return; }
    return {message, playlistUrl, recording:voice.blob, kindnessId:invitation?.value};
  }
  stack.querySelector('#share-now').onclick = () => {
    const gift = readGift(feedback);
    if (!gift) return;
    const text = [gift.message,gift.playlistUrl,invitation && 'Pass it on: '+invitation.selectedOptions[0].text].filter(Boolean).join('\n\n');
    sharePlayGift(text, gift.recording, feedback);
  };
  bindPlayJoin('gift', readGift);
}

async function sharePlayGift(text, recording, feedback) {
  const data = {text};
  if (recording) data.files = [new File([recording], 'christmas-voice.wav', {type:'audio/wav'})];
  try {
    if (navigator.share && (!recording || navigator.canShare?.(data))) {
      await navigator.share(data);
      feedback.textContent = 'Share menu closed. You can share again anytime.';
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') { feedback.textContent = 'Sharing canceled. Your gift is still here.'; return; }
  }
  if (recording) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(recording); link.download = data.files[0].name;
    link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = 'Copied! Paste into your chat.' + (recording?' Attach the downloaded voice file too.':'');
  } catch {
    feedback.textContent = 'Copy this message into your chat.' + (recording?' Attach the downloaded voice file too.':'');
    const field = document.createElement('textarea');
    field.className = 'text-input'; field.readOnly = true; field.value = text;
    feedback.append(field); field.select();
  }
}
