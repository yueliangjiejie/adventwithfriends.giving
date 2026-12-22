import { playlistLink } from './playlist-link.js';

const $ = selector => document.querySelector(selector);
const form = $('#compose'), fields = form.elements;
const notice = $('#notice'), parcel = $('#parcel'), controls = $('#controls');
const draftKey = 'hf-direct-draft';
const query = new URLSearchParams(location.search);
const order = query.get('purchase');
const recipient = location.hash.length > 1;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let recorder, catalog, draft, checkoutKey, purchase, sku = 'wrap_gold', audioURL;
// premiumStage uses this shared helper for its catalog labels.
window.escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function track(name, props = {}) {
  if (!recipient && !navigator.webdriver) window.siteEvents?.track(name, props);
}
// Paid checkout outcomes share the site-wide reporting in paid-shop.js, behind
// this page's own traffic gate: recipient previews and automated browsers
// never check out here, so they never report checkout funnel events.
function checkoutEvent(name, orderId, props = {}) {
  if (!recipient && !navigator.webdriver) reportCheckoutEvent(name, orderId, sku, props);
}
function offer() { return {moment:'direct_gift', offer_id:sku, variant:'preview'}; }
function fail(error) { notice.textContent = error.message || 'Please try again.'; notice.scrollIntoView({block:'nearest'}); }
function walletHeaders() {
  try {
    if (!localStorage.getItem('hf-writer')) localStorage.setItem('hf-writer', Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join(''));
    return {'x-writer-token':localStorage.getItem('hf-writer')};
  } catch { throw new Error('Allow browser storage so your purchase can return to your wallet.'); }
}
async function request(path, method = 'GET', body, headers = {}) {
  const response = await fetch('/api/' + path, {method, headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(body), cache:'no-store'});
  const data = await response.json();
  if (!response.ok) {
    if (data.orderId) localStorage.setItem('hf-wallet-last-order', data.orderId);
    const error = new Error(data.error || 'Please try again.');
    error.orderId = data.orderId;
    throw error;
  }
  return data;
}
function button(parent, label, run, style = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = style; b.textContent = label;
  b.onclick = async () => {
    b.disabled = true; notice.textContent = '';
    try { await run(); } catch (error) { fail(error); }
    finally { b.disabled = false; }
  };
  parent.append(b);
  return b;
}
function voiceBlob(voice) {
  return voice && new Blob([Uint8Array.from(atob(voice.data), c => c.charCodeAt(0))], {type:'audio/wav'});
}
function voiceData(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({type:'audio/wav',data:reader.result.split(',')[1]});
    reader.onerror = () => reject(new Error('Could not prepare this recording. Please try again.'));
    reader.readAsDataURL(blob);
  });
}
function updateText() {
  $('#name').textContent = (fields.to.value.trim() || 'them') + '.';
  $('#count').textContent = fields.body.value.length + ' / 200';
}
function paint() {
  updateText();
  $('#scene-picker').hidden = sku !== 'wrap_deluxe';
  const wrap = {sku, scene:sku === 'wrap_deluxe' ? fields.scene.value : null};
  $('#sample').innerHTML = premiumStage(wrap);
  for (const b of $('#styles').children) b.setAttribute('aria-pressed', b.dataset.sku === sku);
  $('#price').textContent = 'Preview for free. Use a matching wrap credit or buy one for ' + money(catalog.find(x => x.id === sku).amountCents) + '.';
}
function edit() {
  $('#editor').hidden = false; $('#viewer').hidden = true; $('#sent').hidden = false;
  parcel.replaceChildren(); controls.replaceChildren(); notice.textContent = '';
  if (audioURL) URL.revokeObjectURL(audioURL);
  paint(); window.scrollTo(0,0);
}
function unwrap(gift) {
  if (audioURL) URL.revokeObjectURL(audioURL);
  parcel.innerHTML = '<article class="paper"><h2></h2><p></p><div></div></article>';
  const card = parcel.firstChild;
  if (gift.sku) {
    const image = new Image(); image.alt = ''; image.src = premiumArt(gift); card.prepend(image);
  }
  card.querySelector('h2').textContent = 'Dear ' + gift.to + ',';
  card.querySelector('p').textContent = gift.body;
  card.querySelector('div').textContent = '— ' + gift.from;
  if (gift.voice) {
    const audio = document.createElement('audio'); audio.controls = true;
    audio.src = audioURL = URL.createObjectURL(voiceBlob(gift.voice)); card.append(audio);
  }
  const music = playlistLink(gift.playlistUrl);
  if (music) {
    const link = document.createElement('a'); link.href = music;
    link.rel = 'noopener noreferrer'; link.target = '_blank'; link.textContent = 'Play their music ↗'; card.append(link);
  }
  if (gift.sku) button(parcel, 'Wrap it again', () => reveal(gift), 'quiet');
}
function reveal(gift) {
  $('#editor').hidden = true; $('#viewer').hidden = false; $('#sent').hidden = true;
  $('#mode').textContent = recipient ? 'CHRISTMAS POST' : 'RECIPIENT PREVIEW';
  if (!gift.sku) return unwrap(gift);
  parcel.innerHTML = '<h2></h2>' + premiumStage(gift);
  parcel.querySelector('h2').textContent = 'For ' + gift.to;
  button(parcel, (premiumScenes[gift.scene] || premiumStyles[gift.sku]).action, async () => {
    const stage = parcel.querySelector('.premium-stage');
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
      stage.classList.add('is-opening');
      await new Promise(resolve => setTimeout(resolve,1500));
    }
    if (stage.isConnected) { unwrap(gift); track('gift_unwrapped',offer()); }
  });
}
function saveDraft(sending = false) {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({draft,checkoutKey,purchase,sending,saved:Date.now()}));
    $('#clear').hidden = false;
  } catch { throw new Error('Keep this tab open and allow browser storage to save your gift before paying.'); }
}
async function checkout() {
  saveDraft();
  track('cta_click',offer());
  let result;
  controls.inert = true;
  try {
    result = await request('shop/checkout','POST',{sku, source:'gift', calendarId:'', clientKey:checkoutKey},walletHeaders());
  } catch (error) {
    if (uuid.test(error.orderId)) {
      purchase = error.orderId; saveDraft();
      return preview();
    }
    checkoutEvent('checkout_failure', null);
    throw error;
  } finally { controls.inert = false; }
  purchase = result.orderId; saveDraft();
  localStorage.setItem('hf-wallet-last-order', result.orderId);
  const url = new URL(result.checkoutUrl);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.waffo.ai')) {
    checkoutEvent('checkout_failure', purchase);
    throw new Error('Unable to verify this checkout address.');
  }
  checkoutEvent('checkout_start', purchase);
  location.assign(url.href);
}
function sharePanel(id) {
  $('#sent').hidden = false;
  const sent = $('#sent'), url = location.origin + '/gift#' + id;
  sent.innerHTML = '<p>Anyone with this link can open the gift. Share it privately.</p><input readonly aria-label="Gift link">';
  const field = sent.querySelector('input'); field.value = url;
  button(sent,'Copy gift link', async () => {
    try { await navigator.clipboard.writeText(url); notice.textContent = 'Link copied. Paste it into your message.'; track('gift_link_copied'); }
    catch { field.select(); notice.textContent = 'Copy the selected link to share your gift.'; }
  });
  if (navigator.share) button(sent,'Share gift',async () => {
    try { await navigator.share({title:'A Christmas gift for you',url}); track('gift_shared'); }
    catch (error) { if (error.name !== 'AbortError') throw error; }
  });
  button(sent,'Withdraw this gift',async () => {
    if (!confirm('Disable this link and delete this gift? This cannot restore a used wrap credit.')) return;
    await request('gifts','DELETE',undefined,{...walletHeaders(),'x-gift-id':id});
    localStorage.removeItem('hf-sent-'+id);
    sent.replaceChildren(); notice.textContent = 'Gift withdrawn. Its link no longer works.';
  },'quiet');
}
async function send() {
  saveDraft(true);
  controls.inert = true;
  try {
    const {id} = await request('gifts','POST',draft,walletHeaders());
    finish(id);
  } finally { controls.inert = false; }
}
function finish(id) {
  sessionStorage.removeItem(draftKey);
  history.replaceState(null,'','/gift');
  $('#editor').hidden = true; $('#viewer').hidden = true; parcel.replaceChildren(); controls.replaceChildren();
  if (audioURL) URL.revokeObjectURL(audioURL);
  surpriseCleanup(); form.reset(); draft = null;
  sharePanel(id);
  notice.textContent = 'Your gift is ready!';
  track('first_paid_use',{...offer(),plan_id:sku});
  $('#sent').insertAdjacentHTML('beforeend','<a href="/gift">Make another gift</a><a href="mailto:hello@adventwithfriends.giving?subject=Gift%20feedback">Give feedback on your gift</a>');
  try { localStorage.setItem('hf-sent-'+id,new Date().toLocaleDateString()); }
  catch { notice.textContent = 'Keep a copy of this link. Your browser could not save it.'; }
  window.scrollTo(0,0);
}
async function preview() {
  notice.textContent = ''; controls.replaceChildren(); reveal(draft); window.scrollTo(0,0);
  const current = draft;
  button(controls,'Edit gift',edit,'quiet');
  const [status,wallet] = await Promise.all([request('shop/status'),request('shop/wallet','GET',undefined,walletHeaders())]);
  if (current !== draft || $('#viewer').hidden) return;
  if (wallet.wraps[sku] > 0) {
    controls.insertAdjacentHTML('afterbegin','<p>Use one '+premiumStyles[sku].name+' credit. No additional charge.</p>');
    button(controls,'Create gift link →',send,'action');
    return;
  }
  if (uuid.test(purchase)) {
    const result = await request('shop/orders/'+purchase,'GET',undefined,walletHeaders());
    if (current !== draft || $('#viewer').hidden) return;
    if (result.status === 'paid') checkoutEvent('checkout_success', purchase, { environment: result.environment });
    else if (result.status === 'expired' && !result.replaced) checkoutEvent('checkout_failure', purchase, { environment: result.environment, retryable: Boolean(result.canRetry) });
    else if (result.status === 'checkout' && checkoutStartReported(purchase)) checkoutEvent('checkout_cancel', purchase, { environment: result.environment });
    if (!result.canRetry) {
      const payment = document.createElement('p');
      payment.setAttribute('role','status');
      payment.textContent = result.status === 'paid' ? 'Payment received. Check your wallet for the matching credit.' :
        'Payment status · '+result.status+'. Check again before paying. Order reference '+purchase;
      controls.prepend(payment);
      button(controls,'Check payment status',preview,'action');
      if (result.status === 'checkout' && result.source === 'gift' && result.sku === sku) {
        button(controls,'Reopen secure checkout',checkout,'quiet');
      }
      controls.insertAdjacentHTML('beforeend','<a href="/wallet">Check your wallet or get help</a>');
      return;
    }
  }
  if (!status.salesOpen || !status.availableSkus.includes(sku)) {
    notice.textContent = 'Preview only. Checkout is unavailable for this style right now.';
    return;
  }
  track('paywall_shown',offer());
  const cost = money(catalog.find(item => item.id === sku).amountCents);
  controls.insertAdjacentHTML('beforeend','<p>One wrap credit · One payment through Waffo.<br>Return here to create your link. No subscription.</p>');
  button(controls,(status.environment === 'test' ? 'Test checkout · ' : 'Buy this wrap · ')+cost,checkout,'action');
  controls.insertAdjacentHTML('beforeend','<a href="/wallet">Check previous payments</a>');
}
async function start() {
  notice.textContent = '';
  if (recipient) {
    const id = location.hash.slice(1);
    if (!uuid.test(id)) throw new Error('This gift link is incomplete. Ask the sender for the full link.');
    const gift = await request('gifts','GET',undefined,{'x-gift-id':id});
    reveal(gift);
    controls.innerHTML = '<a href="/gift">Send a Christmas gift of your own →</a>';
    return;
  }
  track('page_view',{entrance:!document.referrer || new URL(document.referrer).origin !== location.origin});
  catalog = (await getPaidCatalog()).noteStyles;
  const style = query.get('style');
  if (!uuid.test(order) && catalog.some(item => item.id === style)) sku = style;
  for (const [key,scene] of Object.entries(premiumScenes)) fields.scene.add(new Option(scene.name,key));
  for (const item of catalog) {
    const b = button($('#styles'),'',()=>{sku=item.id; paint();});
    b.dataset.sku = item.id;
    b.innerHTML = '<img alt="" src="'+premiumStyles[item.id].art+'"><strong>'+item.name.replace(' gift styles','')+'</strong>'+money(item.amountCents);
  }
  let sending = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey));
    if (saved && Date.now()-saved.saved < 86400000) {
      draft = saved.draft; sku = draft.sku; checkoutKey = saved.checkoutKey; sending = saved.sending;
      purchase = uuid.test(order) ? order : saved.purchase;
      for (const key of ['to','from','body','playlistUrl','scene']) if (draft[key]) fields[key].value = draft[key];
      $('#extras').open = Boolean(draft.voice || draft.playlistUrl);
    } else sessionStorage.removeItem(draftKey);
    for (const key of Object.keys(localStorage).filter(k => k.startsWith('hf-sent-'))) {
      const id = key.slice(8);
      if (uuid.test(id)) button($('#sent'),'Manage gift · '+localStorage.getItem(key),()=>sharePanel(id),'quiet');
    }
  } catch { /* Preview remains available without storage. */ }
  recorder = mountVoiceRecorder($('#voice'),voiceBlob(draft?.voice));
  form.addEventListener('input',()=>track('task_start',{operation:'direct_gift'}),{once:true});
  fields.to.oninput = fields.body.oninput = updateText;
  $('#clear').hidden = !draft;
  $('#clear').onclick = () => {
    if (!confirm('Discard this draft and any recording? Your wallet balance will stay the same.')) return;
    sessionStorage.removeItem(draftKey);
    surpriseCleanup(); location.replace('/gift');
  };
  fields.scene.onchange = paint;
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]'); submit.disabled = true;
    try {
      if (recorder.busy) throw new Error('Finish your recording before previewing.');
      const music = playlistLink(fields.playlistUrl.value.trim());
      if (music === false) throw new Error('Use a Spotify or Apple Music playlist, VoiceToSong gift or BeatMaker link.');
      const content = Object.fromEntries(['to','from','body'].map(k=>[k,fields[k].value.trim()]));
      if (Object.values(content).some(value=>!value)) throw new Error('Add both names and a note.');
      if (draft?.sku !== sku) {
        checkoutKey = crypto.randomUUID();
        purchase = null;
        if (uuid.test(order)) history.replaceState(null,'','/gift');
      }
      draft = {id:crypto.randomUUID(), ...content,sku,scene:sku==='wrap_deluxe'?fields.scene.value:null,playlistUrl:music};
      if (recorder.blob) draft.voice = await voiceData(recorder.blob);
      if (!$('#clear').hidden) saveDraft();
      $('#voice audio').pause();
      track('task_complete',{operation:'direct_gift'});
      await preview();
    } catch (error) { fail(error); }
    finally { submit.disabled = false; }
  };
  edit();
  if (draft) {
    // A response can be lost after the credit has been spent. Recover the original link.
    if (sending) {
      const exists = await fetch('/api/gifts',{headers:{'x-gift-id':draft.id},cache:'no-store'});
      if (exists.ok) return finish(draft.id);
      if (exists.status !== 404) throw new Error('We could not check the last gift. Refresh before creating another link.');
    }
    await preview();
  }
  else if (uuid.test(order)) notice.innerHTML = 'Open your <a href="/wallet">wallet</a> to check payment. Your draft was in the original tab. Recreate it here to use your credit.';
}
window.addEventListener('hashchange',()=>location.reload());
start().catch(fail);
