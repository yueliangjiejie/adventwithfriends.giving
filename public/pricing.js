async function renderPricing() {
  calendar = null;
  document.body.className = 'pricing-page';
  document.title = 'Pricing & Optional Gift Styles | Advent Friends';
  document.querySelector('.top-nav [data-pricing-link]')?.setAttribute('aria-current', 'page');
  const catalog = await fetch('/shop-catalog.json').then(response => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); }).catch(() => null);
  if (!/^\/pricing\/?$/.test(location.pathname)) return;
  const price = cents => `$${(cents / 100).toFixed(2)}`;
  const freeFeatures = [
    'Your own calendar with 24 colorful gifts',
    'Gingerbread, Snowy and Candy cane themes',
    'One link to invite your favorite people',
    'Stickers, private notes and hidden promises',
    'Daily unwrapping, wishes and love or laughter responses',
    'A growing village, shared memory stamps and gold badges',
    'All-note review and a keepsake poster from December 25'
  ];
  const questions = [
    ['Is the calendar really free?', 'Yes. Creating a calendar, sharing it, leaving notes and playing the shared adventures are free. No card or account is needed. Each friend can fill up to three gifts per browser identity on each calendar.'],
    ['How will I buy the extras?', 'Choose a snowflake pack or a special gift style, pay online through Waffo, and receive the matching balance or decoration automatically after payment is confirmed. Sales are not open yet. There is no manual code to request.'],
    ['Will the extras unlock more messages or private notes?', 'The current preview changes the look of your gifts. All 24 doors, notes, shared promises, reactions and keepsake features are included in the free calendar. Future notes and promises still stay secret until their day.'],
    ['Is there a subscription?', 'The listed products are one-time purchases in US dollars. Nothing renews. Online purchasing will open after the Waffo payment and automatic-delivery flow has been verified.'],
    ['Can I keep my notes after Christmas?', 'From December 25 in the maker’s saved time zone, the calendar becomes read-only. The maker can revisit all the notes and save a village poster. Keep your calendar link and browser access safe; a recovery password is optional when creating your calendar.']
  ];
  app.innerHTML = `<section class="pricing-intro" aria-labelledby="pricing-title"><p class="eyebrow">PRICING · A CHRISTMAS MADE TOGETHER</p><h1 id="pricing-title">Your Christmas calendar,<br><em>free to share.</em></h1><p>The core calendar is free. Extra wrapping and effects are optional.<br>One-time prices in US dollars. Nothing renews.</p><span class="pricing-reassurance">No card needed for the free calendar.</span></section>
    <div class="pricing-plans">
      <section class="price-card price-card-free" aria-labelledby="free-plan-title"><span class="plan-label">THE WHOLE CHRISTMAS ADVENTURE</span><div class="plan-gift-art" aria-hidden="true"><img src="/art/gifts/door-01.webp" alt="" width="104" height="104"><img src="/art/gifts/door-09.webp" alt="" width="126" height="126"><img src="/art/gifts/door-24.webp" alt="" width="104" height="104"></div><h2 id="free-plan-title">A Christmas with friends</h2><div class="plan-price"><strong>$0</strong><span>Free to create &amp; enjoy</span></div><p class="plan-summary">Your friends bring the magic.<br>We make room for all of it.</p><ul class="plan-features">${freeFeatures.map(feature=>`<li>${uiIcon('check')}<span>${feature}</span></li>`).join('')}</ul><button class="button button-primary button-wide" data-pricing-create>Make my free calendar <span aria-hidden="true">→</span></button><small class="plan-footnote">Already have a calendar? Keep using it for free.</small></section>
      <section class="price-card price-card-boutique" aria-labelledby="boutique-plan-title"><span class="plan-label">OPTIONAL · THE GIFT BOUTIQUE</span><div class="pricing-velvet-art" aria-hidden="true"><div class="boutique-preview-art"><span>✦</span></div></div><h2 id="boutique-plan-title">Velvet &amp; Gold</h2><div class="plan-availability">$7.99<span>Planned one-time price · one calendar</span></div><p class="plan-summary">A little extra sparkle.<br>Emerald wrapping, gilded details, a special finishing touch.</p><ul class="plan-features"><li>${uiIcon('check')}<span>Embossed emerald wrapping</span></li><li>${uiIcon('check')}<span>Gold ribbon and keepsake details</span></li><li>${uiIcon('check')}<span>A coordinated look for your gift calendar</span></li></ul><div class="pricing-disclosure"><strong>Try the look. No purchase required.</strong><p>Purchases are not open yet. Try the style preview while online payment and automatic delivery are being prepared.</p></div><button class="button button-light button-wide" data-pricing-preview>Try the style preview <span aria-hidden="true">→</span></button><small class="plan-footnote">Free notes and shared adventures stay included.</small></section>
    </div>
    <section class="shop-catalog" aria-labelledby="shop-catalog-title"><p class="eyebrow">OPTIONAL CHRISTMAS EXTRAS</p><h2 id="shop-catalog-title">A little sparkle, clearly priced.</h2><p class="shop-sales-status">Prices for the planned online store. Sales are not open yet; no payment is collected here.</p>${catalog ? `<h3>Snowflake packs</h3><p>Buy snowflakes to use on special gift wrapping.</p><table><thead><tr><th>Pack</th><th>One-time USD</th></tr></thead><tbody>${catalog.snowflakePacks.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong><small>${Math.floor(item.quantity / 5)} Gold foil wraps at 5 snowflakes each</small></td><td>${price(item.amountCents)}</td></tr>`).join('')}</tbody></table><h3>Special wrapping for one note</h3><p>Choose a style when leaving a note. Wrapping never reveals a future message early.</p><table><thead><tr><th>Style</th><th>Price per note</th></tr></thead><tbody>${catalog.noteStyles.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong>${item.snowflakeCost ? `<small>Or ${item.snowflakeCost} snowflakes</small>` : '<small>Premium scene collection · in development</small>'}</td><td>${price(item.amountCents)}</td></tr>`).join('')}</tbody></table><h3>A gift for the whole calendar</h3><table><thead><tr><th>Calendar gift</th><th>One-time USD</th></tr></thead><tbody>${catalog.calendarGifts.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong><small>${item.description} One calendar, not per day.</small></td><td>${price(item.amountCents)}</td></tr>`).join('')}</tbody></table>` : '<p role="status">The price list could not be loaded. Please refresh to try again.</p>'}<div class="shop-payment-flow"><h3>Online payment. Your extras, delivered.</h3><p>Choose an extra → pay through Waffo → return to your calendar with your purchase applied after payment confirmation.</p><small>Online sales are in preparation. Existing previews do not grant paid ownership.</small></div></section>
    <section class="pricing-included" aria-labelledby="included-title"><div>${uiIcon('lock-heart')}<h2 id="included-title">The surprise stays yours.</h2><p>Private notes, hidden promises and the Christmas countdown are part of the free experience. Extra sparkle is optional.</p></div><a href="/#how-it-works">See how the four steps work <span aria-hidden="true">→</span></a></section>
    <section class="pricing-faq" aria-labelledby="pricing-faq-title"><p class="eyebrow">A FEW LITTLE ANSWERS</p><h2 id="pricing-faq-title">Good to know before you begin.</h2>${questions.map(([title,body])=>`<details class="help-question" name="pricing-faq"><summary><span>${title}</span><span class="help-toggle" aria-hidden="true"></span></summary><div class="help-answer"><p>${body}</p></div></details>`).join('')}</section>
    <div class="pricing-finale"><img src="/favicon-96.png?v=20261204-watercolour" alt="" width="56" height="56"><h2>A lovely little Christmas starts here.</h2><p>Create your calendar, share a link, and let your friends fill the gifts.</p><button class="button button-primary" data-pricing-create>Make my free calendar <span aria-hidden="true">→</span></button>${history.state?.pricingCalendar ? '<button class="text-button pricing-return" data-pricing-return>Back to my calendar →</button>' : ''}</div>`;
  app.querySelectorAll('[data-pricing-create]').forEach(button => button.onclick = () => {
    history.pushState({}, '', '/#make-calendar'); home(); focusGuideCreate();
  });
  app.querySelector('[data-pricing-preview]').onclick = () => startPricingPreview();
  app.querySelector('[data-pricing-return]')?.addEventListener('click', () => returnToPricingCalendar());
  window.scrollTo({top:0, behavior:'instant'});
}

async function returnToPricingCalendar() {
  const id = history.state?.pricingCalendar;
  if (id) { history.pushState({}, '', `/calendar/${encodeURIComponent(id)}`); await loadCalendar(id); }
  else { history.pushState({}, '', '/'); home(); }
  window.scrollTo({top:0, behavior:'instant'});
}

async function startPricingPreview() {
  await returnToPricingCalendar();
  if (document.querySelector('.gift-board')) showBoutique();
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-pricing-link]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const pricingCalendar = calendar?.id || history.state?.pricingCalendar || null;
  history.pushState({pricingCalendar}, '', '/pricing');
  renderPricing();
});
