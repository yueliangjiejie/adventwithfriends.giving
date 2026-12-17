async function renderPricing() {
  calendar = null;
  document.body.className = 'pricing-page';
  document.title = 'Advent With Friends Pricing | Free Calendar & Gifts From $2.99';
  document.querySelector('.top-nav [data-pricing-link]')?.setAttribute('aria-current', 'page');
  const [catalog, shopStatus] = await Promise.all([
    fetch('/shop-catalog.json').then(response => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); }).catch(() => null),
    fetch('/api/shop/status').then(response => response.ok ? response.json() : null).catch(() => null)
  ]);
  const liveSales = shopStatus?.salesOpen === true && shopStatus.environment === 'prod';
  const canBuy = sku => liveSales && Array.isArray(shopStatus.availableSkus) && shopStatus.availableSkus.includes(sku);
  if (!/^\/pricing\/?$/.test(location.pathname)) return;
  const price = cents => `$${(cents / 100).toFixed(2)}`;
  const previewLabel = sku => {
    const item = catalog && [...catalog.noteStyles, ...catalog.calendarGifts].find(item => item.id === sku);
    return item && canBuy(sku) ? price(item.amountCents) + ' →' : 'Preview only';
  };
  const freeFeatures = [
    'Your own calendar with 12 or 24 colorful gifts',
    'Gingerbread, Snowy and Candy cane themes',
    'One link to invite your favorite people',
    'Stickers, private notes, 30-second voice gifts and hidden promises',
    'Spotify / Apple Music playlists, BeatMaker links, kindness invitations and short replies',
    'Daily unwrapping, wishes and love or laughter responses',
    'A growing village, shared memory stamps and gold badges',
    'Optional sweater voting and a separate 24-chapter story calendar',
    'All-note review and a keepsake poster from December 25'
  ];
  const questions = [
    ['Is the calendar really free?', 'Yes. Creating a calendar, sharing it, leaving notes and playing the shared adventures are free. No card or account is needed. Each friend can fill up to three gifts per browser identity on each calendar.'],
    ['Can I send just one gift?', 'Yes. Choose a single gift, add your note and try the reveal. Use a matching wrap credit or buy one through Waffo, then create a link. Anyone with the link can open it immediately. No calendar needed.'],
    ['How do purchases work?', liveSales ? 'Pay through Waffo. Snowflakes and single-wrap credits arrive in your browser wallet after confirmed payment. Choose a wrap when sending a note or add one to a classic note before it is opened. Makers and friends with an unopened note can buy Velvet & Gold for that calendar. Only the maker controls it.' : 'Online purchases are not open yet. When checkout opens, confirmed purchases will be delivered automatically through Waffo; there are no manual codes. Full reveal scenes stay wrapped until the gift is opened.'],
    ['How do snowflakes and single-wrap credits work?', 'Claim 5 welcome snowflakes once per wallet. On linked calendars, earn 3 for leaving a note and 1 for opening a gift from a friend, up to three of each per day (UTC). Snowflakes have no expiry. The costs are Gold foil 5, Frosted 8, Northern lights 12. A cash purchase buys one wrap credit. A credit is used when you wrap a note or create a gift link. Deluxe buys one of six scenes for one note. Snowflakes are not money, cannot be cashed out or transferred, and do not add more notes.'],
    ['How do I keep my purchases on another device?', 'Save your private wallet recovery key before clearing browser data or changing devices. Restore it in Snowflake wallet. Anyone with this key can spend the wallet and reread notes written with that identity, so keep it private. A calendar maker code is separate.'],
    ['What if there is a payment or delivery problem?', 'Contact hello@adventwithfriends.giving with your order reference. We investigate duplicate charges, missing delivery and items that materially differ from their description. Change-of-mind refunds are not offered after digital extras are delivered and usable; applicable legal rights remain. Read the Terms and refund policy for details.'],
    ['Will the extras unlock more messages or private notes?', 'Velvet & Gold lets you write a separate private countdown. The three-note limit on the shared calendar stays the same. All 12 or 24 doors, text and voice notes, playlists, promises, replies, shared play and the keepsake poster stay free. A decoration never opens a future note early.'],
    ['Is there a subscription?', 'No. Every listed price is a one-time amount in US dollars. Nothing renews. Check each item’s checkout availability before buying.'],
    ['Can I keep my notes after Christmas?', 'New notes close from December 25 in the maker’s saved time zone. Reopen your gifts and save a free keepsake poster. The maker can preview an A4 keepsake booklet. ' + (canBuy('calendar_book') ? 'Printing costs $4.99 once.' : 'Booklet checkout is unavailable.') + ' VoiceToSong handles song creation and its own pricing. Check the original calendar for availability before purchasing. Save the maker recovery code or your chosen password to use another device. Your private snowflake wallet has its own separate recovery key.']
  ];
  app.innerHTML = `<section class="pricing-intro" aria-labelledby="pricing-title"><p class="eyebrow">PRICING · A CHRISTMAS MADE TOGETHER</p><h1 id="pricing-title">A free calendar <em>or a gift for one?</em></h1><p>Friends fill 12 or 24 doors for free. No card or account needed.</p>
        <button class="button button-primary" data-pricing-create>Make my free calendar <span aria-hidden="true">→</span></button>
        <p>Writing it yourself? Preview a gift for free. Prices are one-time in USD.</p><nav class="gift-options" aria-label="Preview a gift before buying">
          <a class="direct-entry" data-gift-choice="wrap_gold" href="/gift?style=wrap_gold"><strong>One gold foil gift</strong><span>One letter with voice or music</span><b>${previewLabel('wrap_gold')}</b></a>
          <a data-gift-choice="wrap_frosted" href="/gift?style=wrap_frosted"><strong>One frosted gift</strong><span>One letter with a frosted reveal</span><b>${previewLabel('wrap_frosted')}</b></a>
          <a data-gift-choice="calendar_gold" href="/countdown"><strong>Private countdown</strong><span>Write all 12 or 24 letters</span><b>${previewLabel('calendar_gold')}</b></a>
        </nav></section>
    <div class="pricing-plans">
      <section class="price-card price-card-free" aria-labelledby="free-plan-title"><span class="plan-label">THE WHOLE CHRISTMAS ADVENTURE</span><h2 id="free-plan-title">A Christmas with friends</h2><div class="plan-price"><strong>$0</strong><span>Free to create &amp; enjoy</span></div><p class="plan-summary">Your friends bring the magic.<br>We make room for all of it.</p><ul class="plan-features">${freeFeatures.map(feature=>`<li>${uiIcon('check')}<span>${feature}</span></li>`).join('')}</ul><button class="button button-primary button-wide" data-pricing-create>Make my free calendar <span aria-hidden="true">→</span></button><small class="plan-footnote"><a href="/demo">Try the sample calendar</a> and open door 1 to read a note.</small></section>
      <section class="price-card price-card-boutique" aria-labelledby="boutique-plan-title"><span class="plan-label">OPTIONAL · THE GIFT BOUTIQUE</span><h2 id="boutique-plan-title">Velvet &amp; Gold</h2><div class="plan-availability">$7.99<span>${canBuy('calendar_gold') ? 'One-time purchase · one calendar' : 'One-time price · one calendar · checkout not open'}</span></div><p class="plan-summary">Write every letter yourself.<br>Share one private link and let someone open a letter each day.</p><ul class="plan-features"><li>${uiIcon('check')}<span>One private link with 12 or 24 letters written by you</span></li><li>${uiIcon('check')}<span>Embossed emerald wrapping</span></li><li>${uiIcon('check')}<span>Gold ribbon and embossed Christmas patterns</span></li><li>${uiIcon('check')}<span>Five extra village scenes for this calendar and its posters</span></li></ul><div class="pricing-disclosure"><strong>${canBuy('calendar_gold') ? 'One payment for this calendar and its private countdown.' : 'Waffo live checkout is not open yet.'}</strong><p>${canBuy('calendar_gold') ? 'Pay through Waffo. All the gifts get emerald-and-gold wrapping after confirmed payment. Individual premium note wraps keep their own look.' : 'No real payment is collected here. Special scenes stay wrapped until the gift opens.'}</p></div>${canBuy('calendar_gold') ? `<button class="button button-wide boutique-buy-cta" data-pricing-buy>${uiIcon('gift')}<span>Get Velvet &amp; Gold · $7.99</span><span class="cta-arrow" aria-hidden="true">→</span></button>` : '<p class="boutique-sale-status" role="status">Online checkout is not open yet.</p>'}<small class="plan-footnote">One friends calendar with a separate personal countdown. <a href="/terms">Terms &amp; refund policy</a></small></section>
    </div>
    <section class="shop-catalog" aria-labelledby="shop-catalog-title"><p class="eyebrow">OPTIONAL CHRISTMAS EXTRAS</p><h2 id="shop-catalog-title">A little sparkle, clearly priced.</h2><p class="shop-sales-status">${liveSales ? 'One-time digital extras. Only items with an enabled checkout button can be purchased.' : 'Online checkout is not open yet. All listed extras are optional; no payment is collected here.'}</p>${catalog ? `<h3>Snowflake packs</h3><p>Snowflakes buy special wrapping, have no expiry and stay in your private browser wallet. Save its recovery key. They cannot be transferred or cashed out.</p><table><thead><tr><th>Pack</th><th>One-time USD</th></tr></thead><tbody>${catalog.snowflakePacks.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong><small>${Math.floor(item.quantity / 5)} Gold foil wraps at 5 snowflakes each</small></td><td>${price(item.amountCents)}${canBuy(item.id) ? `<button class="text-button" data-shop-buy="${item.id}">Get this pack →</button>` : '<small>Checkout not open</small>'}</td></tr>`).join('')}</tbody></table><h3>Special wrapping for one note</h3><p>Use one wrap credit on a calendar note or <a href="/gift">send a standalone gift</a>. On a shared calendar you can also spend snowflakes for Gold foil, Frosted or Northern lights. A standalone gift needs a matching wrap credit.</p><table><thead><tr><th>Style</th><th>Price per note</th></tr></thead><tbody>${catalog.noteStyles.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong>${item.snowflakeCost ? `<small>Or ${item.snowflakeCost} snowflakes</small>` : '<small>Choose a snow globe, gingerbread house, royal gift, flying reindeer, hot cocoa or candle wreath</small>'}</td><td>${price(item.amountCents)}${canBuy(item.id) ? `<button class="text-button" data-shop-buy="${item.id}">Buy 1 wrap →</button>` : '<small>Checkout not open</small>'}</td></tr>`).join('')}</tbody></table><h3>A gift for the whole calendar</h3><table><thead><tr><th>Calendar gift</th><th>One-time USD</th></tr></thead><tbody>${catalog.calendarGifts.map(item => `<tr data-shop-product="${item.id}"><td><strong>${item.name}</strong><small>${item.description} One calendar, not per day.</small></td><td>${price(item.amountCents)}</td></tr>`).join('')}</tbody></table>` : '<p role="status">The price list could not be loaded. Please refresh to try again.</p>'}<div class="shop-payment-flow"><h3>Online payment. Your extras, delivered.</h3><p>Waffo processes one-time payments. For a standalone gift, return to the same tab after payment and select “Create gift link”. Share it yourself when you’re ready.</p><small>${liveSales ? 'Packs and wraps go to your browser wallet. Velvet & Gold applies to one calendar. Save your recovery details before changing devices.' : 'Online sales are in preparation. No real purchase is available yet.'}</small><p>You can leave checkout before confirming payment. <a href="/terms#refunds">Check refund eligibility</a> for delivered gifts or billing issues.</p></div></section>
    <section class="pricing-included" aria-labelledby="included-title"><div>${uiIcon('lock-heart')}<h2 id="included-title">The surprise stays yours.</h2><p>The shared countdown, notes and hidden promises are free. A private countdown written entirely by you is included with Velvet &amp; Gold.</p></div><a href="/#how-it-works">See how the four steps work <span aria-hidden="true">→</span></a></section>
    <section class="pricing-faq" aria-labelledby="pricing-faq-title"><p class="eyebrow">A FEW LITTLE ANSWERS</p><h2 id="pricing-faq-title">Good to know before you begin.</h2>${questions.map(([title,body])=>`<details class="help-question" name="pricing-faq"><summary><span>${title}</span><span class="help-toggle" aria-hidden="true"></span></summary><div class="help-answer"><p>${body}</p></div></details>`).join('')}</section>
    <div class="pricing-finale"><h2>A lovely little Christmas starts here.</h2><p>Create your calendar, share a link, and let your friends fill the gifts.</p><button class="button button-primary" data-pricing-create>Make my free calendar <span aria-hidden="true">→</span></button>${history.state?.pricingCalendar ? '<button class="text-button pricing-return" data-pricing-return>Back to my calendar →</button>' : ''}</div>`;
  for (const link of app.querySelectorAll('[data-gift-choice]')) {
    if (link.dataset.giftChoice==='calendar_gold' && history.state?.pricingCalendar && ownerToken(history.state.pricingCalendar)) {
      link.href='/countdown?calendar='+encodeURIComponent(history.state.pricingCalendar);
    }
    link.onclick=()=>reportSiteEvent('gift_selected',{offer_id:link.dataset.giftChoice,moment:'pricing'});
  }
  if ('IntersectionObserver' in window) {
    const visible = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const choice=entry.target.dataset.giftChoice;
        reportSiteEvent(choice?'gift_shown':'paywall_shown', {moment:'pricing', offer_id:choice || entry.target.dataset.shopBuy || 'calendar_gold', variant:choice?'preview':'catalog'});
        visible.unobserve(entry.target);
      }
    });
    app.querySelectorAll('[data-shop-buy],[data-pricing-buy],[data-gift-choice]').forEach(button => visible.observe(button));
  }
  app.querySelectorAll('[data-shop-buy]').forEach(button => button.onclick = () => { reportSiteEvent('cta_click', {moment:'pricing',offer_id:button.dataset.shopBuy,variant:'catalog'}); beginPaidCheckout(button.dataset.shopBuy, ''); });
  app.querySelectorAll('[data-pricing-create]').forEach(button => button.onclick = () => {
    reportSiteEvent('free_calendar_selected', {moment:'pricing'});
    history.pushState({}, '', '/#make-calendar'); home(); focusGuideCreate();
  });
  app.querySelector('[data-pricing-buy]')?.addEventListener('click', startPricingPurchase);
  app.querySelector('[data-pricing-return]')?.addEventListener('click', () => returnToPricingCalendar());
  window.scrollTo({top:0, behavior:'instant'});
}

async function returnToPricingCalendar() {
  const id = history.state?.pricingCalendar;
  if (id) { history.pushState({}, '', `/calendar/${encodeURIComponent(id)}`); await loadCalendar(id); }
  else { history.pushState({}, '', '/'); home(); }
  window.scrollTo({top:0, behavior:'instant'});
}

async function startPricingPurchase() {
  reportSiteEvent('gift_selected', {moment:'pricing',offer_id:'calendar_gold',variant:'calendar_setup'});
  const id = history.state?.pricingCalendar;
  if (id && ownerToken(id)) {
    await returnToPricingCalendar();
    if (calendar?.owner) showBoutique();
    else showToast('Open your calendar as its maker to add Velvet & Gold.');
    return;
  }
  pricingGoldIntent = true;
  history.pushState({}, '', '/#make-calendar');
  home();
  focusGuideCreate();
  showToast('Make your calendar first, then add Velvet & Gold.');
}

let pricingGoldIntent = false;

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
  reportPageView();
  renderPricing();
});
