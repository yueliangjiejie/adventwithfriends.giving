async function bindBoutiqueCheckout() {
  const button = modalContent.querySelector('#buy-gold-calendar');
  if (!button) return;
  const giftNote = !calendar?.owner && calendar && !calendar.review && calendar.doors.find(door => door.mine && door.note && !calendar.opened.includes(door.number))?.note;
  if (!calendar?.owner && !giftNote) {
    button.remove();
    return;
  }
  button.textContent = 'Checkout unavailable · $7.99';
  try {
    const status = await api('shop/status');
    if (!button.isConnected) return;
    if (status.salesOpen && status.availableSkus.includes('calendar_gold')) {
      button.disabled=false;
      button.textContent=status.environment==='test'?'Test checkout · $7.99':giftNote?'Gift this upgrade · $7.99':'Buy for $7.99';
      button.onclick=()=>beginGoldCheckout(giftNote);
      button.dataset.offer='calendar_gold';
      watchWrapOffers('calendar')(modalContent);
      if (status.environment === 'prod') {
        const preview = modalContent.querySelector('#try-velvet');
        button.classList.remove('button-light');
        button.classList.add('boutique-buy-cta');
        preview.classList.remove('button-primary');
        preview.classList.add('boutique-preview-secondary');
        preview.textContent = 'Preview before buying';
        preview.before(button);
        modalContent.querySelector('.eyebrow').textContent = 'THE GIFT BOUTIQUE · ONE-TIME GIFT';
        modalContent.querySelector('h2').textContent = giftNote ? 'Give their calendar a gold ribbon.' : 'Dress your calendar in gold.';
        modalContent.querySelector('.modal-subtitle').textContent = giftNote ? 'The maker gets emerald wrapping, five extra village scenes and a private countdown. Only the maker can read their gifts or change the calendar.' : 'Velvet & Gold includes a private countdown you can fill yourself, emerald wrapping and five extra village scenes. Individual gift wraps are sold separately.';
        modalContent.querySelector('.boutique-disclosure').textContent = 'One-time $7.99 purchase through Waffo. The gold look appears after payment is confirmed.';
      }
    }
  } catch { /* The existing free style preview stays usable while sales are closed. */ }
}

async function beginGoldCheckout(giftNote) {
  const button=modalContent.querySelector('#buy-gold-calendar');
  if((!calendar?.owner&&!giftNote)||!button)return;
  button.disabled=true;button.textContent='Opening secure checkout…';
  reportWrapEvent('cta_click','calendar_gold','calendar');
  await beginPaidCheckout('calendar_gold',calendar.id,giftNote ? {noteId:giftNote.id} : undefined);
  if(button.isConnected){button.disabled=false;button.textContent='Try checkout again · $7.99';}
}

async function showPurchaseStatus(orderId) {
  if(!/^[a-f0-9-]{36}$/.test(orderId))return;
  openModal(`<section data-purchase="${orderId}"><button class="modal-close" aria-label="Close">×</button><p class="eyebrow">YOUR CHRISTMAS EXTRA</p><h2>Checking your purchase…</h2><p class="modal-subtitle" id="purchase-message">Waiting for payment confirmation. Returning from checkout alone does not complete the purchase.</p><p class="purchase-reference">Order reference<br><code>${orderId}</code></p><div class="purchase-actions" id="purchase-actions"></div><button class="button button-light button-wide" id="purchase-refresh">Check payment status</button><div class="purchase-help"><button class="text-button" id="purchase-copy">Copy order reference</button><a class="text-button" href="mailto:hello@adventwithfriends.giving?subject=Purchase%20help%20${orderId}">Get help with this order</a></div></section>`);
  modalContent.querySelector('.modal-close').onclick=()=>modal.close();
  modalContent.querySelector('#purchase-copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(orderId);showToast('Order reference copied. Keep it for payment help.');}
    catch{showToast(orderId);}
  };
  let attempts=0,timer;
  async function check() {
    if(!modal.open||!modalContent.querySelector(`[data-purchase="${orderId}"]`))return;
    const refresh=modalContent.querySelector('#purchase-refresh');
    if(refresh.disabled)return;
    clearTimeout(timer);
    refresh.disabled=true;refresh.textContent='Checking…';
    try {
      const result=await api(`shop/orders/${orderId}`,{headers:paymentHeaders()});
      if(!modal.open||!modalContent.querySelector(`[data-purchase="${orderId}"]`))return;
      const message=modalContent.querySelector('#purchase-message');
      if(result.status==='paid') {
        reportCheckoutEvent('checkout_success',orderId,result.sku,{environment:result.environment});
        history.replaceState(history.state,'',result.postSend?'/calendar/'+encodeURIComponent(result.calendarId):location.pathname);
        localSet(result.sku==='calendar_gold'?'hf-checkout-calendar-'+result.calendarId:`hf-checkout-${result.sku}`,'');
        modal.close();
        if(result.sku==='calendar_book') {
          history.replaceState({},'', '/calendar/'+encodeURIComponent(result.calendarId));
          await loadCalendar(result.calendarId);
          if(calendar?.owner) return reviewAll();
          return showToast('Open this calendar as its maker to print your keepsake.');
        }
        if(result.postSend) {
          await loadCalendar(result.calendarId);
          if(result.sku==='calendar_gold')return showToast('You gifted Velvet & Gold. The maker keeps control of the calendar.');
          return restoreSentWrapping(result.postSend);
        }
        if(result.sku==='calendar_gold') {
          try {
            if (sessionStorage.getItem('hf-letters-'+result.calendarId)) return location.replace('/countdown?calendar='+result.calendarId);
          } catch { /* A maker can still open the countdown from the calendar. */ }
          await loadCalendar(result.calendarId);
          showToast(result.environment==='test'?'Test purchase confirmed. Your test calendar is decorated.':'Your calendar is dressed in gold!');
        }
        else {
          if(result.calendarId) { await loadCalendar(result.calendarId); if(await restorePaidDraft(result.calendarId))return; }
          await showSnowflakeWallet();
          showToast(result.environment==='test'?'Test wallet updated. These credits belong to the test environment.':'Your snowflakes or wrapping credit are ready to use.');
        }
        return;
      }
      if(result.status==='expired'&&!result.replaced)reportCheckoutEvent('checkout_failure',orderId,result.sku,{environment:result.environment,retryable:Boolean(result.canRetry)});
      else if(result.status==='checkout'&&checkoutStartReported(orderId))reportCheckoutEvent('checkout_cancel',orderId,result.sku,{environment:result.environment});
      const messages={
        refunded:'This purchase was refunded. Its paid decoration is no longer active.',
        review:'This order needs a payment review. Contact support with the order reference below before paying again.',
        unknown:'We could not confirm whether checkout opened. Check your payment status or contact support with the reference below. Please don’t pay again.',
        creating:'We’re still preparing your checkout. Check again in a moment. If this takes longer, contact support with the reference below.',
        expired:result.replaced?'A newer checkout has already been opened. Check your most recent order before paying again.':result.canRetry?'This link expired before a payment order was created. You can start a new checkout.':'This link has expired. Your payment status is still unconfirmed. Check again or contact support with the reference below before paying again.'
      };
      modalContent.querySelector('h2').textContent=result.status==='expired'?'Checkout link expired':result.status==='refunded'?'Purchase refunded':'Payment pending';
      message.textContent=messages[result.status]||'Your payment has not been confirmed yet. You can close this window and return to check later.';
      const actions=modalContent.querySelector('#purchase-actions');
      actions.innerHTML='';
      if(result.status==='refunded'&&localGet('hf-wallet-last-order')===orderId)localSet(result.sku==='calendar_gold'?'hf-checkout-calendar-'+result.calendarId:`hf-checkout-${result.sku}`,'');
      if(result.status==='checkout'||(result.status==='expired'&&result.canRetry)){
        const reopen=document.createElement('button');reopen.className='button button-primary button-wide';
        reopen.textContent=result.source==='gift'?'Return to your gift':result.status==='expired'?'Start a new checkout':'Reopen secure checkout';
        reopen.onclick=async()=>{
          if(result.source==='gift')return location.assign(`/gift?purchase=${orderId}`);
          reopen.disabled=true;
          await beginPaidCheckout(result.sku,result.calendarId||'',result.postSend);
          reopen.disabled=false;
        };
        actions.append(reopen);
      }
      if(['creating','checkout'].includes(result.status)&&++attempts<20)timer=setTimeout(check,3000);
    } catch(error) {if(modal.open&&modalContent.querySelector(`[data-purchase="${orderId}"]`))modalContent.querySelector('#purchase-message').textContent=error.message;}
    finally {if(refresh.isConnected){refresh.disabled=false;refresh.textContent='Check payment status';}}
  }
  modalContent.querySelector('#purchase-refresh').onclick=check;
  await check();
}
