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
function rememberNoteDraft(form, door, restore = true) {
  const id=calendar.id;
  const save=()=>{
    if(!form.isConnected)return;
    const fields=Object.fromEntries(new FormData(form));
    if(!String(fields.body||'').trim()&&!fields.promise&&!fields.playlistUrl)return;
    localSet(draftKey(id),JSON.stringify({door,fields,wrapping:form.hfWrapping?.selection(),savedAt:Date.now()}));
    const status=form.querySelector('.note-draft-status');if(status)status.textContent='Your text draft is saved on this device. Voice recordings stay in this visit.';
  };
  form.addEventListener('input',save);form.addEventListener('change',save);
  form.querySelector('#discard-note-draft').onclick=()=>{
    localSet(draftKey(id),'');form.reset();form.querySelector('#anonymous').dispatchEvent(new Event('change'));form.querySelector('#note-body').value='';
    form.querySelector('#note-count').textContent='0';form.hfWrapping?.set({sku:'free'});
    form.querySelector('#remove-draft-voice:not([hidden])')?.click();form.querySelector('.note-draft-status').textContent='Text draft cleared.';
  };
  if (!restore) return;
  try {
    const draft=JSON.parse(localGet(draftKey(id))||'null');
    if(!draft||draft.door!==door)return;
    if(Date.now()-draft.savedAt>86400000){localSet(draftKey(id),'');return;}
    for(const name of ['body','authorName','promise','playlistUrl','kindnessId'])if(form.elements[name]&&draft.fields[name]!==undefined)form.elements[name].value=draft.fields[name];
    form.querySelector('#anonymous').checked=Boolean(draft.fields.anonymous);form.querySelector('#anonymous').dispatchEvent(new Event('change'));
    form.querySelector('#note-count').textContent=[...form.querySelector('#note-body').value].length;
    const sticker=[...form.querySelectorAll('[name="sticker"]')].find(input=>input.value===draft.fields.sticker);if(sticker)sticker.checked=true;
    form.hfWrapping.ready.then(()=>{form.hfWrapping.set(draft.wrapping);save();});
    form.querySelector('.note-draft-status').textContent='Your saved text draft is back. You can finish it whenever you like.';
  }catch{/* A malformed local draft does not block a new gift. */}
}
function savePaidDraft(door) {
  const form = document.querySelector('#note-form');
  if (!form || !calendar) return true;
  if (form.hfVoice?.blob || form.hfVoice?.busy) { showToast('Buy your wrapping first, then record your voice gift. Remove this draft recording before checkout.'); return false; }
  const fields = Object.fromEntries(new FormData(form));
  const selection = form.hfWrapping?.selection();
  localSet(draftKey(calendar.id), JSON.stringify({ door, fields, wrapping: selection, savedAt: Date.now() }));
  return true;
}
async function restorePaidDraft(id) {
  let draft;
  try { draft = JSON.parse(localGet(draftKey(id)) || 'null'); } catch { return false; }
  if (!draft || Date.now() - draft.savedAt > 86400000) { localSet(draftKey(id), ''); return false; }
  if (!calendar || calendar.id !== id || calendar.owner || calendar.review) return false;
  const chosen = calendar.doors.find(door => door.number === draft.door && !door.filled) || nextEmptyDoor();
  if (!chosen || calendar.doors.filter(door => door.mine).length >= 3) { showToast('Your wrapping is safe in your wallet. This calendar cannot accept another note from you.'); return false; }
  showNoteForm(chosen.number);
  const form = modalContent.querySelector('#note-form');
  for (const name of ['body', 'authorName', 'promise', 'playlistUrl', 'kindnessId']) { const field = form.elements[name]; if (field && draft.fields[name] !== undefined) field.value = draft.fields[name]; }
  const sticker = [...form.querySelectorAll('[name="sticker"]')].find(input => input.value === draft.fields.sticker); if (sticker) sticker.checked = true;
  form.querySelector('#anonymous').checked = Boolean(draft.fields.anonymous); form.querySelector('#anonymous').dispatchEvent(new Event('change'));
  form.querySelector('#note-body').dispatchEvent(new Event('input'));
  await form.hfWrapping.ready;
  form.hfWrapping.set(draft.wrapping);
  showToast(chosen.number === draft.door ? 'Your text draft is back. Choose how to use your wrapping, then send.' : 'That door filled while you were away. Your draft is ready behind another empty door.');
  return true;
}
function mountWrappingPicker(form, door) {
  const mount = form.querySelector('.wrapping-picker');
  let catalog, wallet, selection = { sku: 'free' }, status;
  const apiObject = { selection: () => selection, set(value) { if (catalog && value && (value.sku === 'free' || premiumStyles[value.sku])) { selection = { sku:value.sku, payment:['credit','snowflakes'].includes(value.payment)?value.payment:'credit', scene:Object.hasOwn(premiumScenes,value.scene)?value.scene:'snow_globe' }; paint(); } } };
  async function paint() {
    const picked = catalog.noteStyles.find(item => item.id === selection.sku);
    mount.innerHTML = `<label class="field-label" for="note-wrapping">Gift wrapping <span>Classic free · Premium paid</span></label><select class="text-input" id="note-wrapping"><option value="free">Classic Christmas · Free</option><optgroup label="Optional paid wrapping">${catalog.noteStyles.map(item => `<option value="${item.id}">${item.name} · ${money(item.amountCents)}${item.snowflakeCost ? ` or ${item.snowflakeCost} snowflakes` : ''}</option>`).join('')}</optgroup></select>${picked ? `<div class="wrapping-detail"><img class="wrapping-thumbnail" src="${picked.id === 'wrap_deluxe' ? '/art/gifts/plum.webp' : premiumArt({sku:picked.id})}" alt="${escapeHTML(picked.name)}" width="100" height="100"><p>For this note only. Wrapping never opens a future note early.</p>${picked.id === 'wrap_deluxe' ? `<label class="field-label" for="deluxe-scene">Choose your little world</label><select class="text-input" id="deluxe-scene">${Object.entries(premiumScenes).map(([id, scene]) => `<option value="${id}">${scene.name}</option>`).join('')}</select>` : ''}<label class="field-label" for="wrapping-payment">Use your wallet</label><select class="text-input" id="wrapping-payment"><option value="credit">One ${escapeHTML(picked.name)} wrap · ${wallet.wraps[picked.id] || 0} available</option>${picked.snowflakeCost ? `<option value="snowflakes">${picked.snowflakeCost} snowflakes · balance ${wallet.snowflakes}</option>` : ''}</select><p class="wrapping-status" role="status"></p><div class="wrapping-buy-tools"><button class="button button-primary" type="button" id="buy-note-wrap" ${status.availableSkus.includes(picked.id) ? '' : 'disabled'}>${status.environment === 'test' ? 'Test checkout' : 'Buy 1 wrap'} · ${money(picked.amountCents)}</button>${picked.snowflakeCost ? '<button class="button button-light" type="button" id="buy-note-snowflakes">Get snowflakes</button>' : ''}</div>${!status.availableSkus.includes(picked.id) ? '<p class="external-note">Purchases are not open for this item. Classic Christmas wrapping is free.</p>' : ''}<div class="wrapping-inline-preview"></div></div>` : '<p class="external-note">Classic Christmas wrapping is free. Optional paid styles are listed above with their prices. Choosing a style does not spend credits.</p>'}`;
    mount.querySelector('#note-wrapping').value = selection.sku;
    mount.querySelector('#note-wrapping').onchange = event => { const item = catalog.noteStyles.find(item => item.id === event.target.value); selection = { sku: event.target.value, payment: item?.snowflakeCost && wallet.snowflakes >= item.snowflakeCost ? 'snowflakes' : 'credit', ...(item?.id === 'wrap_deluxe' ? { scene: 'snow_globe' } : {}) }; paint(); };
    if (!picked) return;
    if (picked.id === 'wrap_deluxe') { selection.scene ||= 'snow_globe'; mount.querySelector('#deluxe-scene').value = selection.scene; mount.querySelector('#deluxe-scene').onchange = event => { selection.scene = event.target.value; paint(); }; }
    selection.payment ||= 'credit'; mount.querySelector('#wrapping-payment').value = selection.payment;
    const describe = () => {
      const enough = selection.payment === 'snowflakes' ? wallet.snowflakes >= picked.snowflakeCost : wallet.wraps[picked.id] > 0;
      mount.querySelector('.wrapping-status').textContent = enough ? `Ready. ${selection.payment === 'snowflakes' ? `${picked.snowflakeCost} snowflakes` : 'One wrap credit'} will be used only when your note is successfully sent.` : 'Buy wrapping or snowflakes first, or choose free classic wrapping. Nothing is deducted by choosing a style.';
    };
    mount.querySelector('#wrapping-payment').onchange = event => { selection.payment = event.target.value; describe(); }; describe();
    mount.querySelector('#buy-note-wrap').onclick = () => { if (savePaidDraft(door)) beginPaidCheckout(picked.id, calendar.id); };
    mount.querySelector('#buy-note-snowflakes')?.addEventListener('click', () => { if (savePaidDraft(door)) showSnowflakeWallet(); });
    mount.querySelector('.wrapping-inline-preview').innerHTML = '<p class="external-note">The maker sees the full reveal when this gift opens. Your message stays sealed until its date.</p>';
  }
  apiObject.ready = Promise.all([getPaidCatalog(), api('shop/wallet', { headers: paymentHeaders() }), api('shop/status')]).then(result => { [catalog, wallet, status] = result; paint(); }).catch(() => { mount.innerHTML = '<p class="external-note">Extra wrapping could not load. Your free classic gift is ready to send.</p>'; });
  form.hfWrapping = apiObject;
  return apiObject;
}
async function beginPaidCheckout(sku, calendarId = calendar?.id || '') {
  try {
    const token = writerToken();
    if (localStorage.getItem('hf-writer') !== token) return showToast('Enable browser storage before checkout so your purchase can return to this wallet.');
    const status = await api('shop/status');
    if (!status.availableSkus.includes(sku)) return showToast('Purchases are not open for this item yet.');
    const pendingKey = `hf-checkout-${sku}`, clientKey = localGet(pendingKey) || crypto.randomUUID(); localSet(pendingKey, clientKey);
    const response = await fetch('/api/shop/checkout', { method: 'POST', headers: { 'content-type': 'application/json', ...paymentHeaders() }, body: JSON.stringify({ sku, calendarId, clientKey }) });
    const data = await response.json();
    if (data.orderId) { localSet(`hf-purchase-${calendarId || 'wallet'}`, data.orderId); localSet('hf-wallet-last-order', data.orderId); }
    if (!response.ok) { if (data.orderId) return showPurchaseStatus(data.orderId); throw new Error(data.error || 'Checkout is not available.'); }
    const destination = new URL(data.checkoutUrl);
    if (destination.protocol !== 'https:' || !(destination.hostname === 'pancake.waffo.ai' || destination.hostname.endsWith('.waffo.ai'))) throw new Error('The checkout address could not be verified.');
    location.assign(destination.href);
  } catch (error) { showToast(error.message || 'Checkout could not open. Your wallet is unchanged.'); }
}
async function showSnowflakeWallet() {
  try {
    const [catalog, wallet, status] = await Promise.all([getPaidCatalog(), api('shop/wallet', { headers: paymentHeaders() }), api('shop/status')]);
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">YOUR CHRISTMAS WRAPPING WALLET</p><h2>A little sparkle to send.</h2><div class="wallet-balance"><strong>${wallet.snowflakes}</strong><span>snowflakes · ${wallet.environment === 'test' ? 'test wallet' : 'no expiry'}</span></div><p class="modal-subtitle">Snowflakes buy special wrapping: Gold foil 5, Frosted 8, Northern lights 12. Your balance is used only when a note is sent. Classic gifts are always free.</p><div class="wallet-packs">${catalog.snowflakePacks.map(item => `<button class="button button-primary" data-buy-pack="${item.id}" ${status.availableSkus.includes(item.id) ? '' : 'disabled'}>${item.quantity} snowflakes · ${money(item.amountCents)}</button>`).join('')}</div>${!status.salesOpen ? '<p class="external-note">Purchases are not open yet. No payment is collected here.</p>' : status.environment === 'test' ? '<p class="external-note">Waffo test checkout only. No real paid ownership is granted in production.</p>' : ''}<h3>Your unused wraps</h3><ul class="wallet-wraps">${catalog.noteStyles.map(item => `<li><span>${escapeHTML(item.name)}</span><strong>${wallet.wraps[item.id] || 0}</strong></li>`).join('')}</ul><details class="wallet-recovery"><summary>Save or restore my private wallet key</summary><p>This browser holds your wallet and writing identity. Save the private key before switching devices or clearing browser data. Anyone with it can spend the wallet and reread your original notes.</p><input class="text-input" type="password" id="wallet-key" value="${writerToken()}" readonly aria-label="Private wallet recovery key"><button class="button button-light" id="copy-wallet-key">Copy private key</button><form id="restore-wallet"><label class="field-label" for="restore-wallet-key">Restore on this device</label><p>Restoring switches your writing identity. Save the current wallet key first.</p><input class="text-input" id="restore-wallet-key" type="password" minlength="64" maxlength="64" autocomplete="off" required><button class="button button-light">Restore wallet</button></form></details>${wallet.orders.length ? `<h3>Recent purchases</h3><div class="wallet-orders">${wallet.orders.map(order => `<button class="text-button" data-wallet-order="${order.id}">${escapeHTML([...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts].find(item => item.id === order.sku)?.name || order.sku)} · ${money(order.amountCents)} · ${escapeHTML(order.status)}</button>`).join('')}</div>` : ''}<p class="external-note">One-time purchases, no subscription. One wrap credit decorates one note when you send it. <a href="/terms">Terms and refund policy</a> · <a href="mailto:hello@adventwithfriends.giving">Get help</a></p>`);
    modalContent.querySelector('.modal-close').onclick = () => modal.close();
    if(calendar&&!calendar.owner&&localGet(draftKey(calendar.id))) {
      const back=document.createElement('button');back.className='button button-light button-wide';back.textContent='Back to my saved note draft';back.id='return-to-note-draft';
      back.onclick=()=>restorePaidDraft(calendar.id);modalContent.append(back);
    }
    modalContent.querySelectorAll('[data-buy-pack]').forEach(button => button.onclick = () => beginPaidCheckout(button.dataset.buyPack));
    modalContent.querySelectorAll('[data-wallet-order]').forEach(button => button.onclick = () => showPurchaseStatus(button.dataset.walletOrder));
    modalContent.querySelector('#copy-wallet-key').onclick = async () => { try { await navigator.clipboard.writeText(writerToken()); showToast('Private wallet key copied. Keep it somewhere safe.'); } catch { modalContent.querySelector('#wallet-key').select(); showToast('Select and copy your private key.'); } };
    modalContent.querySelector('#restore-wallet').onsubmit = async event => {
      event.preventDefault(); const key = modalContent.querySelector('#restore-wallet-key').value.trim();
      if (!/^[a-f0-9]{64}$/.test(key)) return showToast('Paste the 64-character private wallet key.');
      try { const restored = await api('shop/wallet', { headers: { 'x-writer-token': key } }); if (!restored.exists) return showToast('No purchases were found for that key. Check it and try again.'); localSet('hf-writer', key); await showSnowflakeWallet(); showToast('Your wallet and writing identity are restored.'); } catch (error) { showToast(error.message); }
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
