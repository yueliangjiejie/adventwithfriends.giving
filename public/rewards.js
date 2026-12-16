async function mountSnowflakeRewards() {
  const panel = document.querySelector('#snowflake-rewards');
  if (!panel) return;
  const current = calendar;
  const headers = {'x-writer-token':writerToken(),'x-calendar-id':current.id};
  let status;
  try { status = await api('rewards',{headers}); }
  catch { return; } // A wallet outage must not block the calendar.
  if (!panel.isConnected || current !== calendar) return;
  const claim = current.owner && (!status.linked || (status.mine && !status.claimed));
  const restore = current.owner && status.linked && !status.mine;
  panel.innerHTML = `<div class="rewards-row">
    <button type="button" data-wallet><span aria-hidden="true">❄</span> <strong></strong></button>
    ${claim ? `<button type="button" id="claim-snowflakes">${status.claimed ? 'Link my wallet' : 'Claim 5 free snowflakes'}</button>` : ''}
    </div>
    ${restore ? 'Open your wallet above to restore the key you used for this calendar.' : ''}
    <details><summary>How to earn snowflakes</summary>
    Earn 3 for each new note you leave on a friend’s calendar and 1 for each friend’s gift you open.
    You can earn rewards for up to 3 notes and 3 gifts a day. The limits reset at midnight UTC. Use 5 snowflakes to wrap a note in gold foil.
    ${status.linked ? '' : 'The maker needs to link this calendar to a wallet to turn on rewards.'}</details>`;
  panel.querySelector('strong').textContent = status.snowflakes + (status.snowflakes === 1 ? ' snowflake' : ' snowflakes');
  const button = panel.querySelector('#claim-snowflakes');
  if (button) button.onclick = async () => {
    button.disabled = true;
    try {
      const result = await api('rewards',{method:'POST',headers:{...headers,authorization:'Bearer '+ownerToken(current.id)},body:JSON.stringify({calendarId:current.id})});
      if (!panel.isConnected) return;
      if (result.reward) showSnowflakeReward(result.reward);
      else showToast('Your wallet is linked. You’ve already received your welcome snowflakes.');
      await mountSnowflakeRewards();
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  };
}

function showSnowflakeReward(units) {
  if (units) showToast('You earned '+units+(units === 1 ? ' snowflake!' : ' snowflakes!'));
}
