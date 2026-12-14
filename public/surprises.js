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
  return `<section class="surprise-hub"><div><p class="eyebrow">MORE WAYS TO MAKE THEIR DAY</p><h2>A familiar voice. A wonderfully silly sweater.</h2><p>Friends can tuck a voice message, a playlist or a kindness invitation into a gift. Add a sweater party, or start a separate story to read together.</p></div><div class="surprise-hub-actions"><a class="button button-primary" href="/play">Try the Christmas playground →</a><button class="button button-light" data-start-story>Start a story calendar</button></div></section>`;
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

function mountVoiceRecorder(mount, practice = false) {
  let blob, stream, recorder, timer, started, url, active = true, processing = false;
  mount.setAttribute('data-clarity-mask', 'true');
  mount.innerHTML = `<div class="voice-editor"><p class="field-label">Say it in your own voice <span>Optional · up to 30 seconds</span></p><p>Share a memory or a warm hello. ${practice ? 'Practice here; this recording stays on your device.' : 'Only the maker can listen after opening the door. You can listen to your own note. Anonymous hides your written name, not the sound of your voice.'}</p><button class="button button-light" id="record-voice" type="button">Record a voice gift</button><button class="button button-light" id="stop-voice" type="button" hidden>Stop recording</button><span id="voice-timer" role="status"></span><audio id="voice-preview" controls preload="none" hidden></audio><button class="text-button" id="remove-draft-voice" type="button" hidden>Remove recording</button><p class="voice-status" role="status"></p></div>`;
  const record = mount.querySelector('#record-voice'), stop = mount.querySelector('#stop-voice'), status = mount.querySelector('.voice-status'), preview = mount.querySelector('audio'), remove = mount.querySelector('#remove-draft-voice');
  const stopTracks = () => { stream?.getTracks().forEach(track => track.stop()); stream = null; clearInterval(timer); };
  const clear = () => { blob = null; if (url) URL.revokeObjectURL(url); url = null; preview.pause(); preview.removeAttribute('src'); preview.hidden = remove.hidden = true; record.textContent = 'Record a voice gift'; };
  record.onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.AudioContext || !window.OfflineAudioContext) { status.textContent = 'Voice recording is not supported here. You can still write a lovely text note.'; return; }
    record.disabled = true;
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
          blob = result; url = URL.createObjectURL(blob); preview.src = url; preview.hidden = remove.hidden = false;
          status.textContent = 'Listen before sending. Your recording is ready.'; record.textContent = 'Record again';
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
  return { get blob() { return blob; }, get busy() { return processing || recorder?.state === 'recording' || Boolean(stream); } };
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
async function showSweaterParty(practice = false) {
  try {
    const status = practice ? { enabled: true, revealDoor: 24, revealed: false } : await api(`calendars/${calendar.id}/sweaters`, { headers: surpriseHeaders() });
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">${practice ? 'PRACTICE PARTY · SAVED ON THIS DEVICE' : 'THE GREAT CHRISTMAS SWEATER PARTY'}</p><h2>So silly. So festive.</h2><p class="modal-subtitle">${status.enabled ? status.revealed ? 'The votes are in. Meet your wonderfully silly favorites.' : `Pick the sweater you would wear. Results stay wrapped until December ${practice ? status.revealDoor : decemberDay(status.revealDoor)}, in the maker’s time zone. You can change your vote until then.` : 'Start a little party for everyone with your calendar link. One vote per browser; no photos, names or prizes.'}</p>${status.enabled ? sweaterButtons() : `<form id="start-sweaters"><label class="field-label" for="reveal-day">Reveal results on December</label><input class="text-input" id="reveal-day" type="number" min="${decemberDay(1)}" max="24" value="24" required><p>The reveal date must be in the future and cannot be changed after the party starts.</p><button class="button button-primary">Start the sweater party</button></form>`}<p class="sweater-status" role="status"></p>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close();
    if (!status.enabled) {
      modalContent.querySelector('#start-sweaters').onsubmit = async event => { event.preventDefault(); const button = event.currentTarget.querySelector('button'); button.disabled = true; try { await api(`calendars/${calendar.id}/sweaters`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ revealDoor: Number(document.querySelector('#reveal-day').value) - decemberDay(1) + 1 }) }); await showSweaterParty(); } catch (error) { button.disabled = false; showToast(error.message); } };
      return;
    }
    const paint = value => {
      modalContent.querySelectorAll('[data-sweater]').forEach(button => { button.classList.toggle('selected', button.dataset.sweater === value); button.setAttribute('aria-pressed', String(button.dataset.sweater === value)); });
    };
    paint(practice ? localGet('hf-practice-sweater') : status.mine);
    if (status.revealed) {
      const max = Math.max(0, ...status.results.map(row => row.votes));
      modalContent.querySelectorAll('[data-sweater]').forEach(button => { const votes = status.results.find(row => row.choice === button.dataset.sweater)?.votes || 0; button.disabled = true; button.querySelector('.sweater-result').textContent = `${votes} ${votes === 1 ? 'vote' : 'votes'}${max && votes === max ? ' · Crowd favorite' : ''}`; });
    } else modalContent.querySelectorAll('[data-sweater]').forEach(button => button.onclick = async () => {
      const buttons = [...modalContent.querySelectorAll('[data-sweater]')]; buttons.forEach(item => item.disabled = true);
      try { if (practice) localSet('hf-practice-sweater', button.dataset.sweater); else await api(`calendars/${calendar.id}/sweaters`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ choice: button.dataset.sweater }) }); paint(button.dataset.sweater); modalContent.querySelector('.sweater-status').textContent = practice ? 'Practice vote saved here. A real party reveals results on its chosen date.' : 'Your vote is tucked away. Invite friends to pick theirs!'; }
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
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A SEPARATE ADVENTURE · FREE</p><h2>The Star We Made</h2><p class="modal-subtitle">An original cozy mystery in 24 small chapters. Read one each day in December, then choose together what happens next. Yesterday’s group choice changes today’s opening. Ties follow the first path. This creates a separate calendar; your friends’ notes stay in their own calendar.</p><form id="create-story"><label class="field-label" for="story-name">Your name</label><input class="text-input" id="story-name" maxlength="40" required placeholder="e.g. Charlie"><p>One chapter opens each December day in your time zone. Past chapters open right away.</p><button class="button button-primary button-wide">Create our story calendar →</button></form>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('form').onsubmit = async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('button'); button.disabled = true;
    try {
      const secret = randomToken(), recovery = randomToken().slice(0, 16);
      const result = await api('calendars', { method: 'POST', body: JSON.stringify({ ownerName: document.querySelector('#story-name').value, theme: 'snowy', mode: 'story', year: calendarYear(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ownerToken: secret, ownerPassword: recovery }) });
      localSet(`hf-owner-${result.id}`, result.ownerToken); localSet(`hf-recovery-${result.id}`, recovery); modal.close(); history.pushState({}, '', `/calendar/${result.id}`); await loadCalendar(result.id);
    } catch (error) { showToast(error.message); button.disabled = false; }
  };
}
async function renderStoryCalendar() {
  document.body.className = 'calendar-page story-page'; document.title = `${calendar.ownerName}’s Story Calendar — Advent With Friends`;
  try {
    const result = await api(`calendars/${calendar.id}/story`, { headers: surpriseHeaders() });
    const read = JSON.parse(localGet(`hf-story-read-${calendar.id}`) || '[]');
    app.innerHTML = `<section class="story-calendar"><p class="eyebrow">${calendar.year} · AN ORIGINAL STORY TO SHARE</p><h1>${escapeHTML(result.title)}</h1><p>A cozy mystery for ${escapeHTML(calendar.ownerName)} and friends. Read each day, then choose the next little turn together.</p><div class="story-progress">${read.length} of 24 chapters read on this device</div><div class="story-grid">${result.chapters.map(chapter => `<button class="story-door ${read.includes(chapter.day) ? 'is-read' : ''}" data-chapter="${chapter.day}" ${chapter.unlocked ? '' : 'disabled'}><span>December ${chapter.day}</span><strong>${chapter.unlocked ? escapeHTML(chapter.title) : 'A chapter still wrapped'}</strong><small>${chapter.unlocked ? read.includes(chapter.day) ? 'Read again →' : 'Read chapter →' : 'Opens on its day'}</small></button>`).join('')}</div><div class="story-controls"><button class="button button-primary" id="share-calendar">Invite friends to read &amp; choose →</button><button class="button button-light" id="copy-link">Copy story link</button>${calendar.owner ? '<button class="button button-light" id="daily-reminder">Add daily reminder</button><button class="text-button" id="owner-help">Save my recovery code</button><button class="text-button danger-text" id="delete-calendar">Delete story calendar</button>' : '<button class="text-button" id="owner-help">I made this story calendar</button>'}</div><p class="external-note">Choices close when the next chapter opens in the maker’s time zone. One vote per browser, changeable until then. A tie or no votes follows the first path. This is original fiction, separate from your private notes.</p><a class="text-button" href="/">Make a friends’ notes calendar →</a></section>`;
    app.querySelectorAll('[data-chapter]').forEach(button => button.onclick = () => showStoryChapter(result.chapters.find(chapter => chapter.day === Number(button.dataset.chapter))));
    document.querySelector('#share-calendar').onclick = shareCalendar; document.querySelector('#copy-link').onclick = copyCalendarLink;
    document.querySelector('#daily-reminder')?.addEventListener('click', downloadReminder);
    document.querySelector('#owner-help').onclick = () => calendar.owner ? recoveryInfo() : ownerLogin();
    document.querySelector('#delete-calendar')?.addEventListener('click', deleteCalendar);
  } catch (error) { showToast(error.message); }
}
function showStoryChapter(chapter, practice = false) {
  if (!chapter.unlocked) return;
  if (!practice) {
    const key = `hf-story-read-${calendar.id}`, read = JSON.parse(localGet(key) || '[]'); if (!read.includes(chapter.day)) { read.push(chapter.day); localSet(key, JSON.stringify(read)); }
    document.querySelector('.story-progress').textContent = `${read.length} of 24 chapters read on this device`; document.querySelector(`[data-chapter="${chapter.day}"]`)?.classList.add('is-read');
  }
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">${practice ? 'SAMPLE CHAPTER · PRACTICE ONLY' : `THE STAR WE MADE · DECEMBER ${chapter.day}`}</p><h2>${escapeHTML(chapter.title)}</h2><article class="story-text">${chapter.lead ? `<p class="story-lead">${escapeHTML(chapter.lead)}</p>` : ''}<p>${escapeHTML(chapter.body)}</p></article>${chapter.choices.length ? `<section class="story-choice-panel"><h3>Which little turn should we take?</h3><p>${chapter.choiceOpen || practice ? 'Choose together. The group’s winning choice becomes tomorrow’s opening.' : 'This choice is now closed. Read the next chapter to see the path your group took.'}</p><div class="story-choices">${chapter.choices.map((choice, index) => `<button class="button button-light ${chapter.mine === index ? 'selected' : ''}" data-story-choice="${index}" ${chapter.choiceOpen || practice ? '' : 'disabled'} aria-pressed="${chapter.mine === index}">${escapeHTML(choice)}</button>`).join('')}</div><p class="story-vote-status" role="status"></p></section>` : '<p class="story-ending">24 chapters. One Christmas made together. Your story is here to reread.</p>'}${practice ? '<button class="button button-primary button-wide" data-start-story>Start our real story calendar →</button>' : ''}`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close(); bindSurpriseHub();
  modalContent.querySelectorAll('[data-story-choice]').forEach(button => button.onclick = async () => {
    const buttons = [...modalContent.querySelectorAll('[data-story-choice]')]; buttons.forEach(item => item.disabled = true);
    try {
      if (!practice) await api(`calendars/${calendar.id}/story`, { method: 'POST', headers: surpriseHeaders(), body: JSON.stringify({ episode: chapter.day, choice: Number(button.dataset.storyChoice) }) });
      buttons.forEach(item => { item.classList.toggle('selected', item === button); item.setAttribute('aria-pressed', String(item === button)); }); chapter.mine = Number(button.dataset.storyChoice);
      modalContent.querySelector('.story-vote-status').textContent = practice ? 'Sample choice made. In a real calendar, tomorrow’s opening follows your group’s vote.' : 'Your choice is saved. Come back tomorrow to see where it leads.';
    } catch (error) { showToast(error.message); }
    finally { buttons.forEach(item => item.disabled = false); }
  });
}

function renderPlayground() {
  calendar = null; document.body.className = 'playground-page'; document.title = 'Christmas Playground | Advent With Friends';
  app.innerHTML = `<section class="playground"><p class="eyebrow">A LITTLE CHRISTMAS PRACTICE</p><h1>Try a little surprise.</h1><p>Sample gifts, no calendar required. Practice recordings and votes stay on this device. Real calendars save your gifts privately and unlock them on their dates.</p><div class="playground-grid"><button class="play-card" data-demo="voice">${uiIcon('mail')}<strong>A voice behind the ribbon</strong><span>Record up to 30 seconds. Hear how a personal hello feels.</span></button><button class="play-card" data-demo="playlist">${uiIcon('gift')}<strong>A soundtrack for a friend</strong><span>See how a playlist waits behind a gift.</span></button><button class="play-card" data-demo="kindness">${uiIcon('heart')}<strong>A little good together</strong><span>A kindness invitation with no obligation to spend.</span></button><button class="play-card" data-demo="sweaters"><img src="/art/sweaters/reindeer.svg" alt="" width="100" height="100"><strong>The sweater party</strong><span>Choose your wonderfully ridiculous favorite.</span></button><button class="play-card" data-demo="story">${uiIcon('star')}<strong>The Star We Made</strong><span>Read the first chapter and try a story choice.</span></button></div><a class="button button-primary" href="/#make-calendar">Make a real friends’ calendar →</a><button class="button button-light" data-start-story>Start a separate story calendar</button></section>`;
  bindSurpriseHub();
  app.querySelectorAll('[data-demo]').forEach(button => button.onclick = async () => {
    const demo = button.dataset.demo;
    if (demo === 'sweaters') return showSweaterParty(true);
    if (demo === 'story') {
      try { const features = await getSurpriseFeatures(); return showStoryChapter(features.storyPreview, true); } catch (error) { return showToast(error.message); }
    }
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">SAMPLE GIFT · PRACTICE ONLY</p><h2>${demo === 'voice' ? 'A voice to make their day.' : demo === 'playlist' ? 'Press play on a memory.' : 'A little kindness goes a long way.'}</h2><div class="demo-gift"></div>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close(); const mount = modalContent.querySelector('.demo-gift');
    if (demo === 'voice') mountVoiceRecorder(mount, true);
    if (demo === 'playlist') mount.innerHTML = `<div class="letter-paper"><p>For our next cocoa night. Here’s a playlist to put on together.</p>${playlistMarkup('https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV')}</div><p class="external-note">In a real gift, this link stays sealed until its day. Music opens on the provider’s site; we do not host songs.</p>`;
    if (demo === 'kindness') mount.innerHTML = '<section class="kindness-gift"><p class="eyebrow">A FREE LITTLE GOOD DEED</p><h3>Send someone a thoughtful thank-you.</h3><p>Tell a friend one small thing they did that you still remember.</p><button class="button button-primary" id="practice-kindness">I made someone smile</button><p class="voice-status" role="status"></p></section>';
    mount.querySelector('#practice-kindness')?.addEventListener('click', event => { event.currentTarget.disabled = true; event.currentTarget.textContent = 'A kind moment to keep'; celebratePromise(); });
  });
}
