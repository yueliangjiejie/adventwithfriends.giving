function sentDoor(noteId) {
  if (!calendar || calendar.owner || calendar.review || calendar.mode === 'story') return;
  return calendar.doors.find(door => door.mine && door.note?.id === noteId && !calendar.opened.includes(door.number));
}

function mountPostSendOffers(note) {
  if (!note || !sentDoor(note.id)) return;
  const offer = document.createElement('section');
  offer.className = 'sent-extras';
  offer.setAttribute('aria-label','Optional extras for your gift');
  if (!note.wrapping) {
    offer.innerHTML = '<button type="button" id="post-send-wrap"><img src="/art/premium/gold.webp" alt="" width="46" height="46"><span><strong>Preview a wrap for this note</strong><small>Free to try · Add it before they open it</small></span></button>';
    offer.querySelector('button').onclick = () => showSentWrapping(note, {sku:'wrap_gold'});
  }
  if (!calendar.appearance?.goldCalendar) {
    offer.insertAdjacentHTML('beforeend','<button type="button" id="post-send-gold" data-offer="calendar_gold"><img src="/art/gifts/velvet-gold.webp" alt="" width="46" height="46"><span><strong>Gift Velvet &amp; Gold</strong><small>$7.99 once for their whole calendar</small></span></button>');
    offer.querySelector('#post-send-gold').onclick = showBoutique;
  }
  if (!offer.childElementCount) return;
  const next = modalContent.querySelector('#modal-add-another, #modal-make-calendar');
  if (next) next.after(offer);
  else modalContent.append(offer);
  watchWrapOffers('sent_note')(offer);
}

async function showSentWrapping(note, selection) {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">YOUR SENT NOTE · DOOR ${note.door}</p>
    <h2>Try a little extra sparkle.</h2><p class="modal-subtitle">Preview your own note for free. Its message and delivery date stay the same.</p>
    <div id="sent-wrapping"><div class="wrapping-picker">Loading your wallet…</div></div>
    <button type="button" class="text-button centered" id="back-to-note">Back to my note</button>`);
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#back-to-note').onclick = () => showNote(note);
  const form = modalContent.querySelector('#sent-wrapping');
  const picker = mountWrappingPicker(form, note.door, note);
  await picker.ready;
  if (form.isConnected) picker.set(selection);
}

async function restoreSentWrapping(postSend) {
  const door = sentDoor(postSend.noteId);
  if (!door || door.note.wrapping) {
    await showSnowflakeWallet();
    return showToast('This note can no longer be wrapped. Check your wallet for unused credits.');
  }
  await showSentWrapping(door.note, {sku:postSend.wrapSku, scene:postSend.scene});
}

async function applySentWrapping(form, note, wrapping) {
  if (form.inert) return;
  const calendarId = calendar.id;
  form.inert = true;
  try {
    await api('shop/wrap-note', {method:'POST', headers:paymentHeaders(), body:JSON.stringify({calendarId,noteId:note.id,wrapping})});
    reportWrapEvent('sent_note_wrapped',wrapping.sku,'sent_note');
    if (calendar?.id !== calendarId || !form.isConnected) return;
    modal.close();
    await loadCalendar(calendarId);
    const updated = calendar?.doors.find(door => door.mine && door.note?.id === note.id)?.note;
    if (updated) showNote(updated);
    showToast('Your note has a new wrap!');
  } catch (error) {
    showToast(error.message);
  } finally { form.inert = false; }
}
