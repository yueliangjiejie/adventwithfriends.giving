const premiumStyles = {
  wrap_gold: { name: 'Gold foil', art: '/art/premium/gold.webp', action: 'Pull the golden ribbon' },
  wrap_frosted: { name: 'Frosted', art: '/art/premium/frosted.webp', action: 'Brush away the snow' },
  wrap_aurora: { name: 'Northern lights', art: '/art/premium/aurora.webp', action: 'Follow the northern lights' },
  wrap_deluxe: { name: 'Deluxe gift scene', art: '/art/gifts/velvet-gold.webp', action: 'Open this little world' }
};
const premiumScenes = {
  snow_globe: { name: 'Snow globe', art: '/art/premium/snow_globe.webp', action: 'Shake the snow globe' },
  gingerbread_house: { name: 'Gingerbread house', art: '/art/premium/gingerbread_house.webp', action: 'Knock on the cookie door' },
  royal_gift: { name: 'Royal gift', art: '/art/gifts/velvet-gold.webp', action: 'Untie the royal ribbon' },
  flying_reindeer: { name: 'Flying reindeer', art: '/art/premium/flying_reindeer.webp', action: 'Follow the reindeer' },
  hot_cocoa: { name: 'Hot cocoa', art: '/art/premium/hot_cocoa.webp', action: 'Share a warm little wish' },
  candle_wreath: { name: 'Candle wreath', art: '/art/premium/candle_wreath.webp', action: 'Make a Christmas wish' }
};
let paidCatalogPromise;
const money = cents => `$${(cents / 100).toFixed(2)}`;
function getPaidCatalog() { return paidCatalogPromise ||= fetch('/shop-catalog.json').then(response => { if (!response.ok) throw new Error('The shop could not load.'); return response.json(); }).catch(error => { paidCatalogPromise = null; throw error; }); }
function paymentHeaders() { return { 'x-writer-token': writerToken(), ...(calendar?.owner ? { authorization: `Bearer ${ownerToken(calendar.id)}` } : {}) }; }
function premiumArt(wrapping) { return wrapping?.sku === 'wrap_deluxe' ? premiumScenes[wrapping.scene]?.art : premiumStyles[wrapping?.sku]?.art; }
function premiumShellArt(wrapping) { return wrapping?.sku==='wrap_deluxe'?'/art/gifts/plum.webp':premiumArt(wrapping); }
function premiumStage(wrapping) {
  const style = premiumStyles[wrapping?.sku]; if (!style) return '';
  const scene = wrapping.sku === 'wrap_deluxe' ? premiumScenes[wrapping.scene] : null;
  return `<div class="premium-stage style-${wrapping.sku} ${scene ? `scene-${wrapping.scene}` : ''}"><div class="premium-aurora"></div><div class="premium-glow"></div><div class="premium-world"><img src="${premiumArt(wrapping)}" alt="${escapeHTML(scene?.name || style.name)}" width="320" height="320"></div><div class="premium-flurries" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="--flake:${i}"></i>`).join('')}</div><div class="premium-steam" aria-hidden="true"><i></i><i></i><i></i></div><div class="premium-stars" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i style="--star:${i}"></i>`).join('')}</div></div>`;
}
function playPremiumReveal(door, finish) {
  if (!premiumStyles[door.wrapping?.sku]) return false;
  const wrapping = door.wrapping, scene = premiumScenes[wrapping.scene], style = premiumStyles[wrapping.sku];
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">DECEMBER ${decemberDay(door.number)} · ${escapeHTML(scene?.name || style.name)}</p>${premiumStage(wrapping)}<h2>A little world, just for you.</h2><button class="button button-primary button-wide" id="premium-open">${scene?.action || style.action}</button><button class="text-button centered" id="premium-skip">Read my note now</button>`);
  let timer, done = false;
  const cleanup = surpriseCleanup;
  surpriseCleanup = () => { cleanup(); clearTimeout(timer); done = true; };
  const reveal = () => { if (done) return; done = true; clearTimeout(timer); finish(); };
  modalContent.querySelector('.modal-close').onclick = () => modal.close();
  modalContent.querySelector('#premium-skip').onclick = reveal;
  modalContent.querySelector('#premium-open').onclick = event => {
    event.currentTarget.disabled = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return reveal();
    modalContent.querySelector('.premium-stage').classList.add('is-opening');
    timer = setTimeout(reveal, 1500);
  };
  return true;
}
function draftKey(id) { return `hf-paid-draft-${id}`; }
const checkoutVoiceKey = 'hf-checkout-voice';
const checkoutVoiceTTL = 30 * 60 * 1000;
let checkoutVoiceTimer;
function clearCheckoutVoice(id) {
  try {
    if (id && JSON.parse(sessionStorage.getItem(checkoutVoiceKey))?.id !== id) return;
    sessionStorage.removeItem(checkoutVoiceKey);
    clearTimeout(checkoutVoiceTimer);
  } catch { /* Storage may be unavailable in this browser. */ }
}
function scheduleVoiceCleanup(savedAt) {
  clearTimeout(checkoutVoiceTimer);
  checkoutVoiceTimer = setTimeout(clearCheckoutVoice, savedAt + checkoutVoiceTTL - Date.now());
}
function checkoutVoice(id, savedAt) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(checkoutVoiceKey));
    if (!saved) return;
    if (!Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt >= checkoutVoiceTTL) return clearCheckoutVoice();
    if (!id) return scheduleVoiceCleanup(saved.savedAt);
    if (saved.id !== id || saved.savedAt !== savedAt) return;
    const bytes = Uint8Array.from(atob(saved.audio), c => c.charCodeAt(0));
    return new Blob([bytes], {type:'audio/wav'});
  } catch { clearCheckoutVoice(); }
}
checkoutVoice(); // Discard an expired backup on the first visit after checkout.
window.addEventListener('pageshow', event => {
  if (!event.persisted || typeof calendar === 'undefined' || !calendar || calendar.owner) return;
  const order = new URLSearchParams(location.search).get('purchase');
  if (order) return showPurchaseStatus(order);
  if (document.querySelector('#note-form')?.hfVoice?.blob) clearCheckoutVoice(calendar.id);
  else if (new URLSearchParams(location.search).has('door')) restorePaidDraft(calendar.id);
});
function rememberNoteDraft(form, door, restore = true) {
  const id=calendar.id;
  const save=()=>{
    if(!form.isConnected)return;
    const fields=Object.fromEntries(new FormData(form));
    if(!String(fields.body||'').trim()&&!fields.promise&&!fields.playlistUrl)return;
    localSet(draftKey(id),JSON.stringify({door,fields,wrapping:form.hfWrapping?.selection(),savedAt:Date.now()}));
    const status=form.querySelector('.note-draft-status');if(status)status.textContent='Your text draft is saved on this device. Voice stays in this tab until you send.';
  };
  form.addEventListener('input',save);form.addEventListener('change',save);
  form.querySelector('#discard-note-draft').onclick=()=>{
    clearCheckoutVoice(id);form.hfPendingVoice=null;
    localSet(draftKey(id),'');form.reset();form.querySelector('#anonymous').dispatchEvent(new Event('change'));form.querySelector('#note-body').value='';
    form.querySelector('#note-count').textContent='0';form.hfWrapping?.set({sku:'free'});
    form.querySelector('#remove-draft-voice:not([hidden])')?.click();form.querySelector('.note-draft-status').textContent='Draft cleared.';
  };
  if (!restore) return;
  try {
    const draft=JSON.parse(localGet(draftKey(id))||'null');
    if(!draft||draft.door!==door)return;
    if(Date.now()-draft.savedAt>86400000){localSet(draftKey(id),'');return;}
    form.hfPendingVoice=checkoutVoice(id,draft.savedAt);
    if(form.hfPendingVoice) {
      form.querySelector('#voice-details').open=true;
      form.addEventListener('submit',event=>{
        if(!form.hfPendingVoice)return;
        event.preventDefault();event.stopImmediatePropagation();
        showToast('Wait for your recording to load before sending.');
      },true);
    }
    for(const name of ['body','authorName','promise','playlistUrl','kindnessId'])if(form.elements[name]&&draft.fields[name]!==undefined)form.elements[name].value=draft.fields[name];
    form.querySelector('#anonymous').checked=Boolean(draft.fields.anonymous);form.querySelector('#anonymous').dispatchEvent(new Event('change'));
    form.querySelector('#note-count').textContent=[...form.querySelector('#note-body').value].length;
    const sticker=[...form.querySelectorAll('[name="sticker"]')].find(input=>input.value===draft.fields.sticker);if(sticker)sticker.checked=true;
    form.hfWrapping.ready.then(()=>{form.hfWrapping.set(draft.wrapping);save();});
    form.querySelector('.note-draft-status').textContent='Your saved text draft is back. You can finish it whenever you like.';
  }catch{/* A malformed local draft does not block a new gift. */}
}
async function savePaidDraft(form, door) {
  if (form.hfVoice?.busy || form.hfPendingVoice) {
    showToast('Stop recording and wait for the preview first.');
    return false;
  }
  const id = calendar.id, blob = form.hfVoice?.blob;
  try {
    // The recorder caps PCM at 30 seconds (960,044 bytes). Keep audio out of persistent text drafts.
    const audio = blob && await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    if (!modal.open || !form.isConnected || form.hfVoice?.blob !== blob || form.hfVoice?.busy) return false;
    const savedAt = Date.now(), fields = Object.fromEntries(new FormData(form));
    const text = JSON.stringify({ door, fields, wrapping:form.hfWrapping.selection(), savedAt });
    localSet(draftKey(id), text);
    if (localStorage.getItem(draftKey(id)) !== text) throw new Error('Draft storage unavailable');
    if (audio) {
      sessionStorage.setItem(checkoutVoiceKey, JSON.stringify({ id, savedAt, audio }));
      scheduleVoiceCleanup(savedAt);
    }
    return true;
  } catch {
    showToast('This tab could not save your draft for checkout. Your gift is still here. You can send it with free wrapping.');
    return false;
  }
}
async function restorePaidDraft(id) {
  let draft;
  try { draft = JSON.parse(localGet(draftKey(id)) || 'null'); } catch { return false; }
  if (!draft || Date.now() - draft.savedAt > 86400000) { localSet(draftKey(id), ''); return false; }
  if (!calendar || calendar.id !== id || calendar.owner || calendar.review) return false;
  const chosen = calendar.doors.find(door => door.number === draft.door && !door.filled) || nextEmptyDoor();
  if (!chosen || calendar.doors.filter(door => door.mine).length >= 3) { showToast('Your wrapping is safe in your wallet. This calendar cannot accept another note from you.'); return false; }
  if (chosen.number !== draft.door) localSet(draftKey(id), JSON.stringify({ ...draft, door: chosen.number }));
  showNoteForm(chosen.number);
  const form = modalContent.querySelector('#note-form');
  await form.hfWrapping.ready;
  showToast(chosen.number === draft.door ? 'Your draft is back. Check your wrapping, then send.' : 'That door filled while you were away. Your draft is ready behind another empty door.');
  return true;
}
function reportWrapEvent(name, offer_id, moment='note_wrap') {
  reportSiteEvent(name, { moment, offer_id, variant:'inline_preview' });
}
function reportCheckoutEvent(name, orderId, sku, props = {}) {
  // checkout_start reports every real entry into provider checkout, so a retry
  // emits a new start. Success, failure and cancel are marked once per order
  // before they are reported, so repeat polls, replays and duplicate callbacks
  // can never inflate them. Success is only ever reported by callers that hold
  // the server-confirmed paid status, never from optimistic UI.
  if (name !== 'checkout_start' && orderId) {
    try {
      const key = `hf-checkout-event-${orderId}-${name}`;
      if (localGet(key) === '1') return;
      localSet(key, '1');
    } catch { /* A blocked store still reports; it may just repeat later. */ }
  }
  try { window.siteEvents?.track(name, { offer_id: sku, order_id: orderId, ...props }); } catch { /* Measurement must never disturb checkout. */ }
}
function checkoutStartReported(orderId) {
  try { return Boolean(orderId) && localGet(`hf-checkout-event-${orderId}-checkout_start`) === '1'; } catch { return false; }
}
function watchWrapOffers(moment) {
  if (!window.IntersectionObserver) return () => {};
  const seen = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const offer = entry.target.dataset.offer;
      if (entry.intersectionRatio < .25 || !entry.target.isConnected || seen.has(offer)) continue;
      seen.add(offer);
      reportWrapEvent('paywall_shown', offer, moment);
    }
  }, { threshold: .25 });
  modal.addEventListener('close', () => observer.disconnect(), {once:true});
  return container => {
    observer.disconnect();
    container.querySelectorAll('[data-offer]').forEach(item => observer.observe(item));
  };
}
function mountWrappingPicker(form, door, sentNote = null) {
  const mount = form.querySelector('.wrapping-picker');
  const moment = sentNote ? 'sent_note' : 'note_wrap';
  const observe = watchWrapOffers(moment);
  let catalog, wallet, status, selection = { sku: 'free' };
  const picker = {
    selection: () => selection,
    set(value) {
      if (!catalog || !value || (value.sku !== 'free' && !Object.hasOwn(premiumStyles, value.sku))) return;
      const item = catalog.noteStyles.find(item => item.id === value.sku);
      selection = { sku: value.sku };
      if (item) {
        const canUseSnow = item.snowflakeCost && wallet.snowflakes >= item.snowflakeCost;
        selection.payment = canUseSnow && (value.payment === 'snowflakes' || !wallet.wraps[item.id]) ? 'snowflakes' : 'credit';
        if (item.id === 'wrap_deluxe') selection.scene = Object.hasOwn(premiumScenes, value.scene) ? value.scene : 'snow_globe';
      }
      paint(item);
    }
  };
  function preview() {
    const panel = mount.querySelector('.wrapping-inline-preview');
    panel.innerHTML = premiumStage(selection) + '<span class="wrap-example">Sample note · You made my year a little brighter.</span>';
    if (sentNote) {
      const letter = panel.querySelector('.wrap-example');
      letter.setAttribute('data-clarity-mask','true');
      letter.textContent = sentNote.body;
    }
    panel.querySelector('img').classList.add('wrapping-thumbnail');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) panel.querySelector('.premium-stage').classList.add('is-opening');
  }
  async function buy(item, packs) {
    if (form.inert) return;
    form.inert = true;
    reportWrapEvent('cta_click', packs ? 'snowflake_packs' : item.id, moment);
    try {
      if (sentNote) {
        const postSend = {noteId:sentNote.id, wrapSku:item.id, scene:selection.scene};
        return packs ? await showSnowflakeWallet(postSend) : await beginPaidCheckout(item.id, calendar.id, postSend);
      }
      if (!await savePaidDraft(form, door)) return;
      const id = calendar.id;
      const leaving = packs ? await showSnowflakeWallet() : await beginPaidCheckout(item.id, id);
      if (!leaving && form.isConnected) clearCheckoutVoice(id);
    } finally { form.inert = false; }
  }
  function paint(item) {
    const select = mount.querySelector('#note-wrapping'), detail = mount.querySelector('.wrapping-detail');
    select.value = selection.sku;
    if (!item) {
      detail.innerHTML = `<div class="wrap-samples">${catalog.noteStyles.map(style => `
        <button type="button" data-offer="${style.id}" aria-label="Try ${escapeHTML(style.name)} · ${money(style.amountCents)}">
          <img src="${premiumArt({sku:style.id,scene:'snow_globe'})}" alt="" loading="lazy" width="58" height="58">
          <span>${style.id === 'wrap_deluxe' ? 'Deluxe' : escapeHTML(style.name)}</span>
          <strong>${money(style.amountCents)}</strong>
        </button>`).join('')}</div><p>Tap to try a paid style. Previewing is free.</p>`;
      detail.querySelectorAll('[data-offer]').forEach(button => button.onclick = () => {
        select.value = button.dataset.offer;
        select.dispatchEvent(new Event('change', { bubbles:true }));
        mount.querySelector('#preview-note-wrap').focus({ preventScroll:true });
      });
      observe(detail);
      return;
    }
    const available = status.availableSkus.includes(item.id);
    detail.innerHTML = `
      ${item.id === 'wrap_deluxe' ? `<label class="field-label" for="deluxe-scene">Choose a scene</label>
        <select class="text-input" id="deluxe-scene">${Object.entries(premiumScenes).map(([id, scene]) => `<option value="${id}">${scene.name}</option>`).join('')}</select>` : ''}
      <div class="wrapping-inline-preview"></div>
      <div class="wrap-preview-actions">
        <button class="text-button" type="button" id="preview-note-wrap">Replay opening</button>
        <button class="text-button" type="button" id="use-free-wrap">Use free wrapping</button>
      </div>
      <label class="field-label" for="wrapping-payment">Use your wallet</label>
      <select class="text-input" id="wrapping-payment">
        <option value="credit">1 wrap · ${wallet.wraps[item.id] || 0} available</option>
        ${item.snowflakeCost ? `<option value="snowflakes">${item.snowflakeCost} snowflakes · ${wallet.snowflakes} left</option>` : ''}
      </select>
      <p class="wrapping-status" role="status"></p>
      <div class="wrapping-buy-tools">
        ${sentNote ? '<button class="button button-primary" type="button" id="apply-note-wrap">Apply to this note</button>' : ''}
        <button class="button button-primary" type="button" id="buy-note-wrap" data-offer="${item.id}" ${available ? '' : 'disabled'}>${status.environment === 'test' ? 'Test checkout' : 'Buy 1 wrap'} · ${money(item.amountCents)}</button>
        ${item.snowflakeCost ? '<button class="button button-light" type="button" id="buy-note-snowflakes" data-offer="snowflake_packs">Get snowflakes</button>' : ''}
      </div>
      <p>${sentNote ? 'Your note is already delivered. If it’s opened before you apply the wrap, your credit stays in your wallet.' : available ? 'One-time purchase for one note. Your message stays sealed until its date.' : 'Checkout is currently unavailable for this style. Classic wrapping is free.'}</p>`;
    const scene = detail.querySelector('#deluxe-scene');
    if (scene) {
      scene.value = selection.scene;
      scene.onchange = () => { selection.scene = scene.value; preview(); };
    }
    preview();
    detail.querySelector('#preview-note-wrap').onclick = preview;
    detail.querySelector('#use-free-wrap').onclick = () => {
      select.value = 'free';
      select.dispatchEvent(new Event('change', {bubbles:true}));
      select.focus();
    };
    const method = detail.querySelector('#wrapping-payment');
    method.value = selection.payment;
    const describe = () => {
      const snow = method.value === 'snowflakes';
      selection.payment = method.value;
      const enough = snow ? wallet.snowflakes >= item.snowflakeCost : wallet.wraps[item.id] > 0;
      const missing = item.snowflakeCost - wallet.snowflakes;
      const cost = snow ? item.snowflakeCost + ' snowflakes' : 'one wrap credit';
      detail.querySelector('.wrapping-status').textContent = enough
        ? `${sentNote ? 'Wrapping this note' : 'Sending this note'} will use ${cost}.`
        : missing > 0 ? `You have ${wallet.snowflakes} snowflakes. You need ${missing} more for this wrap.`
        : item.snowflakeCost ? 'You can use snowflakes instead of a wrap credit.' : 'Deluxe uses one matching wrap credit.';
      if (sentNote) {
        const apply = detail.querySelector('#apply-note-wrap');
        apply.hidden = !enough;
        apply.textContent = 'Apply for ' + cost;
        apply.onclick = () => applySentWrapping(form, sentNote, selection);
      }
      detail.querySelector('#buy-note-wrap').hidden = enough;
      if(item.snowflakeCost)detail.querySelector('#buy-note-snowflakes').hidden = enough || missing <= 0;
    };
    method.onchange = describe;
    describe();
    detail.querySelector('#buy-note-wrap').onclick = () => buy(item, false);
    detail.querySelector('#buy-note-snowflakes')?.addEventListener('click', () => buy(item, true));
    observe(detail);
  }
  picker.ready = Promise.all([getPaidCatalog(), api('shop/wallet', { headers:paymentHeaders() }), api('shop/status')]).then(result => {
    [catalog, wallet, status] = result;
    mount.innerHTML = `<label class="field-label" for="note-wrapping">Wrapping for this note</label>
      <select class="text-input" id="note-wrapping"><option value="free">Classic Christmas · Free</option>
      ${catalog.noteStyles.map(item => `<option value="${item.id}">${escapeHTML(item.name)} · ${money(item.amountCents)}${item.snowflakeCost ? ' or ' + item.snowflakeCost + ' snowflakes' : ''}</option>`).join('')}</select>
      <div class="wrapping-detail"></div>`;
    mount.querySelector('#note-wrapping').onchange = event => picker.set({ sku:event.target.value });
    paint();
  }).catch(() => {
    mount.innerHTML = '<p class="external-note">Extra wrapping could not load. Your free classic gift is ready to send.</p>';
  });
  form.hfWrapping = picker;
  return picker;
}
async function beginPaidCheckout(sku, calendarId = calendar?.id || '', postSend) {
  let orderId = null;
  try {
    const token = writerToken();
    if (localStorage.getItem('hf-writer') !== token) return showToast('Enable browser storage before checkout so your purchase can return to this wallet.');
    const status = await api('shop/status');
    if (!status.availableSkus.includes(sku)) return showToast('Purchases are not open for this item yet.');
    const pendingKey = sku === 'calendar_gold' ? 'hf-checkout-calendar-'+calendarId : `hf-checkout-${sku}`;
    const clientKey = localGet(pendingKey) || crypto.randomUUID();
    localSet(pendingKey, clientKey);
    const response = await fetch('/api/shop/checkout', { method: 'POST', headers: { 'content-type': 'application/json', ...paymentHeaders() }, body: JSON.stringify({ sku, calendarId, clientKey, ...postSend }) });
    const data = await response.json();
    orderId = data.orderId || null;
    if (data.orderId) { localSet(`hf-purchase-${calendarId || 'wallet'}`, data.orderId); localSet('hf-wallet-last-order', data.orderId); }
    if (!response.ok) { if (data.orderId) return showPurchaseStatus(data.orderId); throw new Error(data.error || 'Checkout is not available.'); }
    const destination = new URL(data.checkoutUrl);
    if (destination.protocol !== 'https:' || !(destination.hostname === 'pancake.waffo.ai' || destination.hostname.endsWith('.waffo.ai'))) throw new Error('The checkout address could not be verified.');
    // Back from checkout reuses the calendar's existing door deep link.
    if (postSend) {
      history.replaceState(history.state, '', '/calendar/'+encodeURIComponent(calendarId)+'?purchase='+data.orderId);
    } else if (calendarId && calendar?.id === calendarId && !calendar.owner) {
      const draft = JSON.parse(localGet(draftKey(calendarId)) || 'null');
      if (draft?.door) history.replaceState(history.state, '', location.pathname + '?door=' + draft.door);
    }
    reportCheckoutEvent('checkout_start', orderId, sku, { environment: status.environment });
    location.assign(destination.href);
    return true;
  } catch (error) { reportCheckoutEvent('checkout_failure', orderId, sku); showToast(error.message || 'Checkout could not open. Your wallet is unchanged.'); }
}
async function showSnowflakeWallet(postSend) {
  try {
    const [catalog, wallet, status] = await Promise.all([getPaidCatalog(), api('shop/wallet', { headers: paymentHeaders() }), api('shop/status')]);
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">YOUR CHRISTMAS WRAPPING WALLET</p><h2>A little sparkle to send.</h2><div class="wallet-balance"><strong>${wallet.snowflakes}</strong><span>snowflakes · ${wallet.environment === 'test' ? 'test wallet' : 'no expiry'}</span></div><p class="modal-subtitle">Snowflakes buy special wrapping: Gold foil 5, Frosted 8, Northern lights 12. You spend earned snowflakes first, then purchased ones. You only spend them when sending or wrapping a note. Classic gifts are always free.</p><div class="wallet-packs">${catalog.snowflakePacks.map(item => `<button class="button button-primary" data-buy-pack="${item.id}" ${status.availableSkus.includes(item.id) ? '' : 'disabled'}>${item.quantity} snowflakes · ${money(item.amountCents)}</button>`).join('')}</div>${!status.salesOpen ? '<p class="external-note">Purchases are not open yet. No payment is collected here.</p>' : status.environment === 'test' ? '<p class="external-note">Waffo test checkout only. No real paid ownership is granted in production.</p>' : ''}<h3>Your unused wraps</h3><ul class="wallet-wraps">${catalog.noteStyles.map(item => `<li><span>${escapeHTML(item.name)}</span><strong>${wallet.wraps[item.id] || 0}</strong></li>`).join('')}</ul><details class="wallet-recovery"><summary>Save or restore my private wallet key</summary><p>This browser holds your wallet and writing identity. Save the private key before switching devices or clearing browser data. Anyone with it can spend the wallet and reread your original notes.</p><input class="text-input" type="password" id="wallet-key" value="${writerToken()}" readonly aria-label="Private wallet recovery key"><button class="button button-light" id="copy-wallet-key">Copy private key</button><form id="restore-wallet"><label class="field-label" for="restore-wallet-key">Restore on this device</label><p>Restoring switches your writing identity. Save the current wallet key first.</p><input class="text-input" id="restore-wallet-key" type="password" minlength="64" maxlength="64" autocomplete="off" required><button class="button button-light">Restore wallet</button></form></details>${wallet.orders.length ? `<h3>Recent purchases</h3><div class="wallet-orders">${wallet.orders.map(order => `<button class="text-button" data-wallet-order="${order.id}">${escapeHTML([...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts, ...(catalog.keepsakes || [])].find(item => item.id === order.sku)?.name || order.sku)} · ${money(order.amountCents)} · ${escapeHTML(order.status)}</button>`).join('')}</div>` : ''}<p class="external-note">One-time purchases, no subscription. One credit wraps one note before it’s opened. <a href="/terms">Terms and refund policy</a> · <a href="mailto:hello@adventwithfriends.giving">Get help</a></p>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close();
    if (postSend) {
      const back=document.createElement('button');back.className='button button-light button-wide';back.textContent='Back to my sent note';back.id='return-to-sent-note';
      back.onclick=()=>restoreSentWrapping(postSend);modalContent.querySelector('.wallet-packs').after(back);
    } else if(calendar&&!calendar.owner&&localGet(draftKey(calendar.id))) {
      const back=document.createElement('button');back.className='button button-light button-wide';back.textContent='Back to my saved note draft';back.id='return-to-note-draft';
      back.onclick=()=>restorePaidDraft(calendar.id);modalContent.append(back);
    }
    modalContent.querySelectorAll('[data-buy-pack]').forEach(button => {
      button.dataset.offer = button.dataset.buyPack;
      button.onclick = () => {
        reportWrapEvent('cta_click', button.dataset.buyPack, 'wallet');
        beginPaidCheckout(button.dataset.buyPack,calendar?.id||'',postSend);
      };
    });
    watchWrapOffers('wallet')(modalContent);
    modalContent.querySelectorAll('[data-wallet-order]').forEach(button => button.onclick = () => showPurchaseStatus(button.dataset.walletOrder));
    modalContent.querySelector('#copy-wallet-key').onclick = async () => { try { await navigator.clipboard.writeText(writerToken()); showToast('Private wallet key copied. Keep it somewhere safe.'); } catch { modalContent.querySelector('#wallet-key').select(); showToast('Select and copy your private key.'); } };
    modalContent.querySelector('#restore-wallet').onsubmit = async event => {
      event.preventDefault(); const key = modalContent.querySelector('#restore-wallet-key').value.trim();
      if (!/^[a-f0-9]{64}$/.test(key)) return showToast('Paste the 64-character private wallet key.');
      try { const restored = await api('shop/wallet', { headers: { 'x-writer-token': key } }); if (!restored.exists) return showToast('No purchases were found for that key. Check it and try again.'); localSet('hf-writer', key); if(calendar && calendar.mode !== 'story') await loadCalendar(calendar.id); await showSnowflakeWallet(); showToast('Your wallet and writing identity are restored.'); } catch (error) { showToast(error.message); }
    };
  } catch (error) { showToast(error.message); }
}
function showWalletPage() {
  calendar = null; document.body.className = 'playground-page'; document.title = 'Snowflake Wallet | Advent With Friends';
  app.innerHTML = '<section class="playground"><p class="eyebrow">YOUR DIGITAL CHRISTMAS EXTRAS</p><h1>Your snowflake wallet.</h1><p>Open your balance, save a private recovery key, or check a one-time purchase. Your free notes never need snowflakes.</p><button class="button button-primary" data-wallet>Open my wallet →</button><a class="button button-light" href="/pricing">Prices and wrapping styles</a></section>';
  const order = new URLSearchParams(location.search).get('purchase');
  if (order) showPurchaseStatus(order);
}
document.addEventListener('click', event => { if (event.target.closest('[data-wallet]')) showSnowflakeWallet(); });
