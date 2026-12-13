const christmasWishes = [
 ['A little courage','Let someone know they made your year brighter.'],['The gift of time','A quiet moment together can become a treasured memory.'],['Small wonders','Notice one lovely thing you would usually walk past.'],['A warm hello','Send a friendly message to someone you miss.'],['Make room for joy','Put on a favorite song and enjoy it together.'],['A little kindness','Make today easier for someone, in a small way.'],['A memory to keep','Tell a friend about a moment you still smile about.'],['Cozy company','Plan a cocoa break with your favorite person.'],['A bright beginning','Try one little thing you have been looking forward to.'],['A golden thank-you','Thank someone for something specific they did.'],['The joy of giving','A thoughtful note can be a beautiful gift.'],['A playful pause','Share a joke or a funny memory.'],['Something homemade','Make something small with your own hands.'],['Let it sparkle','Find a little light in an ordinary day.'],['A peaceful moment','Take a breath. There is no need to rush this moment.'],['A tiny adventure','Explore a familiar place with fresh eyes.'],['You belong','You are welcome in this little Christmas village.'],['Winter wonder','Look for a beautiful detail outdoors or by your window.'],['A promise to keep','Choose a small shared plan you both feel good about.'],['A little celebration','Celebrate something you finished, however small.'],['Good company','Ask someone about their favorite holiday tradition.'],['The next chapter','Think of one thing you would like to do together next year.'],['A gentle reminder','Rest is part of a lovely holiday too.'],['Christmas, together','The best treasures are the moments you share.']
];
function calendarDateSpan() {
  const days = Number(calendar.length || calendar.days || calendar.doors?.length) || 24;
  return days === 12 ? 'December 1–12' : 'December 1–24';
}
function magicHeaders() {
  const headers = { 'x-writer-token': writerToken() };
  if (calendar.owner) headers.authorization = `Bearer ${ownerToken(calendar.id)}`;
  return headers;
}
function renderPromise(note) {
  if (!note.promise) return;
  const complete = note.ownerConfirmed && note.writerConfirmed;
  const mine = calendar.owner ? note.ownerConfirmed : note.writerConfirmed;
  const ready = calendar.doors.some(door => door.number === note.door && door.unlocked) && calendar.opened.includes(note.door);
  const card = modalContent.querySelector('.promise-card');
  card.insertAdjacentHTML('beforeend', `<p class="promise-status">${complete ? '✦ A shared memory, sealed in gold' : `${note.ownerConfirmed ? '✓' : '○'} Calendar maker · ${note.writerConfirmed ? '✓' : '○'} Note writer`}</p><p>When you have done this together, each of you can confirm your own side.</p><button class="button button-primary" id="confirm-promise" ${mine || !ready ? 'disabled' : ''}>${!ready ? 'Waiting for this door to open' : mine ? complete ? 'Commemorative stamp collected' : 'Confirmed — waiting for your friend' : 'We did this together'}</button><button class="text-button" id="refresh-promise">Check for your friend’s confirmation ↻</button>`);
  modalContent.querySelector('#refresh-promise').onclick = async () => {
    try {
      const latest = await api(`calendars/${calendar.id}`, { headers: magicHeaders() });
      const updated = latest.doors.find(door => door.number === note.door)?.note;
      if (!updated) throw new Error("This note is not available.");
      const wasComplete = note.ownerConfirmed && note.writerConfirmed;
      calendar = latest; Object.assign(note, updated); showNote(note); updateMagicCollection();
      if (!wasComplete && note.ownerConfirmed && note.writerConfirmed) celebratePromise();
    } catch (error) { showToast(error.message); }
  };
  modalContent.querySelector('#confirm-promise').onclick = async () => {
    const button = modalContent.querySelector('#confirm-promise'); button.disabled = true;
    try {
      const result = await api(`calendars/${calendar.id}/promise-confirm`, { method: 'POST', headers: magicHeaders(), body: JSON.stringify({ noteId: note.id, role: calendar.owner ? 'owner' : 'writer' }) });
      const wasComplete = note.ownerConfirmed && note.writerConfirmed;
      Object.assign(note, result); calendar.collection = result.collection;
      showNote(note);
      if (!wasComplete && result.ownerConfirmed && result.writerConfirmed) celebratePromise();
      showToast(result.ownerConfirmed && result.writerConfirmed ? 'A shared memory! Your stamp is saved.' : 'Your side is confirmed. Your friend can confirm theirs.');
      updateMagicCollection();
    } catch (error) { button.disabled = false; showToast(error.message); }
  };
}
function celebratePromise() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.confetti) return;
  const canvas = document.createElement('canvas'); canvas.className = 'gift-particles celebration-canvas';
  (modal.open ? modalContent : document.body).append(canvas);
  setTimeout(() => canvas.remove(), 3500);
  const burst = window.confetti.create(canvas, { resize: true });
  burst({ particleCount: 80, spread: 360, startVelocity: 23, gravity: .25, ticks: 100, shapes: ['star', 'circle'], colors: ['#f7d98d', '#edb556', '#fff2d0', '#be4b3a'], origin: { x: .3, y: .55 }, disableForReducedMotion: true });
  burst({ particleCount: 65, spread: 360, startVelocity: 20, gravity: .3, ticks: 110, shapes: ['star', 'circle'], origin: { x: .75, y: .45 }, colors: ['#f7d98d', '#e4a753', '#fff6df'], disableForReducedMotion: true });
}
function updateMagicCollection() {
  const target = document.querySelector('.collection-panel'); if (!target) return;
  const progress = calendar.collection || { medals: 0, gold: false };
  target.innerHTML = `<div class="collection-title"><span class="medallion ${progress.gold ? 'is-gold' : ''}" aria-hidden="true">${progress.gold ? '✦' : '❄'}</span><div><p class="eyebrow">YOUR CHRISTMAS KEEPSAKES</p><h3>${progress.gold ? 'The Togetherness Gold Badge' : 'Little promises. Lasting memories.'}</h3></div></div><div class="stamp-row" aria-label="${progress.medals} completed promises">${Array.from({ length: 3 }, (_, i) => `<span class="memory-stamp ${progress.medals > i ? 'collected' : ''}">${progress.medals > i ? '✦' : '·'}</span>`).join('')}<span>${progress.medals} shared ${progress.medals === 1 ? 'memory' : 'memories'}</span></div><p>Both confirm a promise → celebrate together → collect a stamp. Three stamps unlock your gold badge.</p><button class="button button-light" id="craft-badge" ${progress.medals < 3 || progress.gold ? 'disabled' : ''}>${progress.gold ? '✦ Your gold badge is saved' : `Craft a gold badge · ${Math.min(progress.medals, 3)}/3`}</button>`;
  target.querySelector('#craft-badge').onclick = async event => {
    const button = event.currentTarget; button.disabled = true;
    try { calendar.collection = await api(`calendars/${calendar.id}/craft-badge`, { method: 'POST', headers: magicHeaders(), body: '{}' }); updateMagicCollection(); celebratePromise(); showToast('Your Togetherness Gold Badge is yours to keep!'); }
    catch (error) { button.disabled = false; showToast(error.message); }
  };
}
function renderSnowman() {
  const town = document.querySelector('.town');
  const guide = document.createElement('div'); guide.className = 'snowman-guide';
  const readable = calendar.owner && calendar.doors.find(d => d.filled && d.unlocked && !calendar.opened.includes(d.number));
  guide.innerHTML = `<button class="snowman-character" aria-label="Ask Lumi the snowman for a hint"><img src="/art/lumi-refined.webp" alt="Lumi, your snowman guide" width="95" height="115"></button><div class="snowman-bubble"><strong>Hello, I’m Lumi.</strong><p>${readable ? `Door ${readable.number} has a note for you. Shall we peek inside?` : calendar.owner ? 'Open a door, draw a Christmas wish, and keep a little promise together.' : 'Leave a note and a small plan to do together. Come back to collect your shared memory.'}</p><button class="text-button" id="lumi-hint">${readable ? 'Open my waiting note →' : 'How shared promises work →'}</button></div>`;
  town.append(guide);
  const hint = () => readable ? onDoor(readable.number) : showToast('After a door opens, both people confirm its promise to collect a stamp. Three stamps make a gold badge.');
  guide.querySelector('.snowman-character').onclick = hint; guide.querySelector('#lumi-hint').onclick = hint;
  if (calendar.owner || calendar.doors.some(d => d.mine)) {
    const panel = document.createElement('section'); panel.className = 'collection-panel'; town.after(panel); updateMagicCollection();
  }
}
function offerChristmasWish(door) {
  if (!calendar.owner || !calendar.opened.includes(door)) return;
  const saved = (calendar.fortunes || []).find(item => item.door === door);
  const section = document.createElement('section'); section.className = 'christmas-wish';
  section.innerHTML = `<span class="eyebrow">A CHRISTMAS WISH · DOOR ${door}</span><button class="wish-card" id="draw-wish">${saved ? '✦ Read your Christmas wish' : '✦ Draw a little Christmas wish'}</button><div class="wish-result" aria-live="polite"></div>`;
  modalContent.append(section);
  section.querySelector('#draw-wish').onclick = async event => {
    const button = event.currentTarget; button.disabled = true;
    try {
      const result = saved || await api(`calendars/${calendar.id}/fortune`, { method: 'POST', headers: magicHeaders(), body: JSON.stringify({ door }) });
      calendar.fortunes ||= [];
      if (!calendar.fortunes.some(item => item.door === door)) calendar.fortunes.push(result);
      const wish = christmasWishes[result.fortuneIndex];
      section.querySelector('.wish-result').innerHTML = `<strong>${escapeHTML(wish[0])}</strong><p>${escapeHTML(wish[1])}</p><small>Saved for this door. Come back whenever you like.</small><button type="button" class="button button-light button-wide" id="share-wish-card">Share or save this wish card →</button>`;
      section.querySelector('#share-wish-card').onclick = () => shareChristmasWish(wish, door);
      button.textContent = '✦ Your wish is saved';
      section.querySelector('.wish-result').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    } catch (error) { button.disabled = false; showToast(error.message); }
  };
}

async function shareChristmasWish(wish, door) {
  const invite = calendar.owner && !calendar.review;
  const destination = invite ? calendarLink() : `${location.origin}/`;
  const code = invite ? calendarCode() : '';
  const year = calendar.year;
  try {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const backdrop = new Image(); backdrop.src = '/art/emerald-christmas-background.webp';
    const gift = new Image(); gift.src = '/art/gifts/green.webp';
    await Promise.all([backdrop.decode(), gift.decode()]);
    ctx.drawImage(backdrop, 0, 0, 1080, 1350);
    ctx.fillStyle = '#103c30'; ctx.beginPath(); ctx.roundRect(60, 60, 960, 1230, 32); ctx.fill();
    ctx.strokeStyle = '#d7b86f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(80, 80, 920, 1190, 24); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#edd397'; ctx.font = 'bold 30px Arial'; ctx.fillText('A LITTLE CHRISTMAS WISH', 540, 180);
    ctx.drawImage(gift, 400, 235, 280, 280);
    ctx.fillStyle = '#fff1cc'; ctx.font = 'bold 70px Georgia'; ctx.fillText(wish[0], 540, 635, 820);
    ctx.font = '38px Georgia';
    const lines = []; let line = '';
    for (const word of wish[1].split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > 800) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    lines.forEach((text, index) => ctx.fillText(text, 540, 745 + index * 56));
    ctx.fillStyle = '#dfc58c'; ctx.font = '30px Arial'; ctx.fillText('A little kindness, passed on.', 540, 1010);
    const span = calendarDateSpan();
    ctx.font = '28px Arial'; ctx.fillText(invite ? (span === 'December 1–12' ? 'Leave a note behind a gift on my calendar — doors open December 1–12.' : 'Leave a note behind a gift on my calendar.') : (span === 'December 1–12' ? 'Make a 12-day Christmas calendar with your friends.' : 'Make a Christmas calendar with your friends.'), 540, 1080);
    ctx.font = 'bold 34px Georgia'; ctx.fillText(code || location.host, 540, 1150, 820);
    ctx.font = '25px Arial'; ctx.fillText(invite ? `${location.host} · Enter calendar code` : 'Advent With Friends', 540, 1210, 850);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The wish card could not be saved. Please try again.');
    const file = new File([blob], `christmas-wish-${year}-door-${door}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: wish[0], text: `${wish[1]} A little Christmas wish for you.`, url: destination }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('Wish card saved. Send the image to someone you care about.');
  } catch (error) { showToast(error.message); }
}
