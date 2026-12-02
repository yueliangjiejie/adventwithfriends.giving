const giftColors = ['gold','blue','green','plum','cranberry'];
// Five illustrations cycling every five doors read as a repeating template, and five colours at
// once read as a jumble. The shapes stay (24 doors still look like 24 different parcels); the
// colour is pulled back to two families, and doors 6/12/18/24 are gold so the last door lands as
// the end of the countdown instead of looking like door 23.
const goldDoors = new Set([6, 12, 18, 24]);
const cranberryDoors = new Set([1, 3, 5, 8, 10, 13, 15, 17, 20, 22]);
let boardPreviewStyle = 'classic';
function giftVariant(number) { return giftColors[(number - 1 + Math.floor((number - 1)/6)) % giftColors.length]; }
function giftTone(number) { return goldDoors.has(number) ? 'gold' : cranberryDoors.has(number) ? 'cran' : 'emer'; }
function renderGift(number, {preview=false, door=null}={}) {
  const opened = !preview && calendar?.owner && calendar.opened.includes(number);
  const filled = Boolean(door?.filled);
  const mine = Boolean(door?.mine);
  const authorName = door && door.author && door.author !== 'A friend' ? door.author : 'a friend';
  const description = preview ? `Preview Christmas gift ${number}` : `Door ${number}, ${filled ? mine ? 'your note' : `from ${door.author}` : 'empty gift'}${opened?', opened':''}`;
  // The 6px caption inside the gift was unreadable and is gone; the native title carries the
  // author on hover and on a long press, which is the only place a phone can show it.
  const hint = preview ? 'Tap to peek inside a sample gift' : filled ? (mine ? `Door ${number} — your note` : `Door ${number} — a note from ${authorName}`) : `Door ${number} — empty, tap to leave a note`;
  const tone = giftTone(number);
  // The four milestone doors use the gold parcel outright. A gold ring around a blue box still
  // reads as a blue box, and door 24 has to look like the end of the countdown.
  const variant = tone === 'gold' ? 'gold' : giftVariant(number);
  return `<button class="door-button festive-gift gift-${variant} tone-${tone} ${filled?'has-note':''} ${opened?'is-opened':''} ${mine?'is-mine':''}" ${preview?`data-preview-door="${number}"`:`data-door="${number}"`} aria-label="${escapeHTML(description)}" title="${escapeHTML(hint)}"><img class="gift-art" src="/art/gifts/${variant}.webp" alt="" width="256" height="256" decoding="async"><span class="gift-veil" aria-hidden="true"></span><span class="gift-tag"><small>DEC</small>${number}</span>${filled?`<span class="gift-note-seal" aria-label="${mine?'Your note':'Note inside'}">${opened?uiIcon('check'):renderSticker(door.sticker)}</span>`:''}</button>`;
}
function boutiqueCard() {
  return `<section class="boutique-card" aria-label="Gift boutique"><div class="boutique-art" aria-hidden="true"><span>✦</span></div><div class="boutique-copy"><p class="eyebrow">THE GIFT BOUTIQUE</p><h3>A little extra sparkle.</h3><p>Velvet wrapping. Gilded details.<br>A style made for someone special.</p><button class="boutique-button" data-boutique>Preview the collection <span>↗</span></button><small>$7.99 / calendar · planned · preview only</small><a class="boutique-pricing-link" href="/pricing" data-pricing-link>Pricing &amp; what’s included →</a></div></section>`;
}
function bindBoutique() {
  if (calendar?.appearance?.goldCalendar) { document.querySelector('.gift-board')?.classList.add('owned-gold'); boardPreviewStyle='classic'; }
  if (boardPreviewStyle === 'velvet') { document.querySelector('.gift-board')?.classList.add('preview-velvet'); showStylePreviewNotice(); }
  document.querySelectorAll('[data-boutique]').forEach(button=>button.addEventListener('click',showBoutique));
}
function showBoutique() {
  if (document.body.classList.contains('pricing-page')) return startPricingPreview();
  if (calendar?.appearance?.goldCalendar) {
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">YOUR GIFT BOUTIQUE</p><h2>Your calendar owns this look.</h2><p class="modal-subtitle">The gold decoration is saved with this calendar. Your friends can see it too.</p><button class="button button-primary button-wide" id="owned-gold-done">Back to my calendar</button>`);
    modalContent.querySelector('.modal-close').onclick=()=>modal.close();modalContent.querySelector('#owned-gold-done').onclick=()=>modal.close();return;
  }
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">THE GIFT BOUTIQUE · STYLE PREVIEW</p><h2>Wrapped in a little wonder.</h2><p class="modal-subtitle">A first look at our Velvet & Gold collection. Your free calendar, notes and shared adventures stay free.</p><div class="boutique-preview-art"><span>✦</span></div><div class="boutique-benefits"><span>✦ Embossed emerald wrapping</span><span>✦ Gold ribbon & keepsake details</span><span>✦ A coordinated calendar look</span></div><p class="boutique-disclosure">This collection is coming soon. You can preview the style; purchases are not open yet.</p><button class="button button-primary button-wide" id="try-velvet">Preview this look on my gifts</button><button class="text-button centered" id="restore-classic">Keep the colorful gift collection</button><button class="button button-light button-wide" id="buy-gold-calendar" disabled>Online purchase not open · $7.99</button>${calendar?.owner?'<small class="purchase-note">One calendar · one-time USD payment</small>':'<small class="purchase-note">Create or open your calendar as its maker to upgrade.</small>'}`);
  modalContent.querySelector('.modal-close').onclick=()=>modal.close();
  bindBoutiqueCheckout();
  modalContent.querySelector('#try-velvet').onclick=()=>{boardPreviewStyle='velvet';document.querySelector('.gift-board')?.classList.add('preview-velvet');modal.close();showStylePreviewNotice();};
  modalContent.querySelector('#restore-classic').onclick=()=>{boardPreviewStyle='classic';document.querySelector('.gift-board')?.classList.remove('preview-velvet');document.querySelector('.style-preview-notice')?.remove();modal.close();showToast('Your colorful gift collection is back.');};
}
function showStylePreviewNotice() {
  document.querySelector('.style-preview-notice')?.remove();
  const board=document.querySelector('.gift-board');if(!board)return;
  const notice=document.createElement('div');notice.className='style-preview-notice';notice.innerHTML='Velvet & Gold · style preview only <button class="text-button">Back to colorful gifts ×</button>';
  notice.querySelector('button').onclick=()=>{boardPreviewStyle='classic';board.classList.remove('preview-velvet');notice.remove();};board.after(notice);
}
function previewGift(number) {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A LITTLE PEEK · GIFT ${number}</p><div class="sample-gift-art"><img src="/art/gifts/${giftVariant(number)}.webp" alt="A colorful Christmas gift"></div><h2>Imagine a note from your favorite person.</h2><p class="sample-note">“Thanks for making the ordinary days feel a little more magical.”</p><p class="modal-subtitle">This is a sample. Make your calendar, send your link, and let your friends fill it with real little surprises.</p><button class="button button-primary button-wide" id="preview-create">Make my calendar →</button>`);
  modalContent.querySelector('.modal-close').onclick=()=>modal.close();
  modalContent.querySelector('#preview-create').onclick=()=>{modal.close();document.querySelector('#make-calendar').scrollIntoView({behavior:'smooth',block:'center'});document.querySelector('#owner-name').focus({preventScroll:true});};
}

document.querySelector('[data-global-boutique]').addEventListener('click', showBoutique);
