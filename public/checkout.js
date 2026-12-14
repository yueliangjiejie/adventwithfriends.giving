async function bindBoutiqueCheckout() {
  const button = modalContent.querySelector('#buy-gold-calendar');
  if (!button) return;
  if (!calendar?.owner) {
    button.remove();
    return;
  }
  button.textContent = 'Checkout unavailable · $7.99';
  try {
    const status = await api('shop/status');
    if (!button.isConnected) return;
    if (status.salesOpen && status.availableSkus.includes('calendar_gold') && calendar?.owner) {
      button.disabled=false;
      button.textContent=status.environment==='test'?'Test checkout · $7.99':'Buy for $7.99';
      button.onclick=beginGoldCheckout;
      if (status.environment === 'prod') {
        const preview = modalContent.querySelector('#try-velvet');
        button.classList.remove('button-light');
        button.classList.add('boutique-buy-cta');
        preview.classList.remove('button-primary');
        preview.classList.add('boutique-preview-secondary');
        preview.textContent = 'Preview before buying';
        preview.before(button);
        modalContent.querySelector('.eyebrow').textContent = 'THE GIFT BOUTIQUE · ONE-TIME GIFT';
        modalContent.querySelector('h2').textContent = 'Dress your calendar in gold.';
        modalContent.querySelector('.modal-subtitle').textContent = 'Velvet & Gold adds emerald wrapping and five extra scenes to this calendar and its Story posters. Individual gift wraps are sold separately.';
        modalContent.querySelector('.boutique-disclosure').textContent = 'One-time $7.99 purchase through Waffo. The gold look appears after payment is confirmed.';
      }
    }
  } catch { /* The existing free style preview stays usable while sales are closed. */ }
}

async function beginGoldCheckout() {
  const button=modalContent.querySelector('#buy-gold-calendar');
  if(!calendar?.owner||!button)return;
  button.disabled=true;button.textContent='Opening secure checkout…';
  await beginPaidCheckout('calendar_gold',calendar.id);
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
  let attempts=0;
  async function check() {
    if(!modal.open||!modalContent.querySelector(`[data-purchase="${orderId}"]`))return;
    const refresh=modalContent.querySelector('#purchase-refresh');
    refresh.disabled=true;refresh.textContent='Checking…';
    try {
      const result=await api(`shop/orders/${orderId}`,{headers:paymentHeaders()});
      if(!modal.open||!modalContent.querySelector(`[data-purchase="${orderId}"]`))return;
      const message=modalContent.querySelector('#purchase-message');
      if(result.status==='paid') {
        history.replaceState(history.state,'',location.pathname);
        localSet(`hf-checkout-${result.sku}`,'');
        modal.close();
        if(result.sku==='calendar_gold') { await loadCalendar(result.calendarId); showToast(result.environment==='test'?'Test purchase confirmed. Your test calendar is decorated.':'Your calendar is dressed in gold!'); }
        else {
          if(result.calendarId) { await loadCalendar(result.calendarId); if(await restorePaidDraft(result.calendarId))return; }
          await showSnowflakeWallet();
          showToast(result.environment==='test'?'Test wallet updated. These credits belong to the test environment.':'Your snowflakes or wrapping credit are ready to use.');
        }
        return;
      }
      message.textContent=result.status==='refunded'?'This purchase was refunded. Its paid decoration is no longer active.':result.status==='review'?'This order needs a payment review. Keep your order reference.':result.status==='unknown'?'Checkout creation could not be confirmed. Keep this order reference. You can start a new checkout below once you know the old one was not paid.':'Your payment has not been confirmed yet. You can close this window and return to check later.';
      const actions=modalContent.querySelector('#purchase-actions');
      actions.innerHTML='';
      const nextSku=result.sku,nextCalendar=result.calendarId||'';
      if(result.status==='checkout'){
        const reopen=document.createElement('button');reopen.className='button button-primary button-wide';reopen.textContent='Reopen secure checkout';
        reopen.onclick=()=>beginPaidCheckout(nextSku,nextCalendar);actions.append(reopen);
      } else if(['creating','unknown','review'].includes(result.status)){
        const retry=document.createElement('button');retry.className='button button-primary button-wide';retry.textContent='Start a new checkout';
        retry.onclick=()=>{
          if(!confirm('Only continue if the earlier checkout was not paid. A new order will be created; keep the order reference above for help.'))return;
          localSet(`hf-checkout-${nextSku}`,'');localSet('hf-wallet-last-order','');modal.close();beginPaidCheckout(nextSku,nextCalendar);
        };
        actions.append(retry);
      }
      if(['creating','checkout'].includes(result.status)&&++attempts<20)setTimeout(check,3000);
    } catch(error) {if(modal.open&&modalContent.querySelector(`[data-purchase="${orderId}"]`))modalContent.querySelector('#purchase-message').textContent=error.message;}
    finally {if(refresh.isConnected){refresh.disabled=false;refresh.textContent='Check payment status';}}
  }
  modalContent.querySelector('#purchase-refresh').onclick=check;
  await check();
}
