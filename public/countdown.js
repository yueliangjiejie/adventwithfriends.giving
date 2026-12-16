const $ = selector => document.querySelector(selector);
const recipient = Boolean(location.hash);
const notice = $('#notice');
const query = new URLSearchParams(location.search);
let id = query.get('calendar') || '';
let owner, active, previewing = false;
const messages = [
  'It’s December. I’m glad I get to share a little of it with you.',
  'If I could send a smell, today would be cinnamon toast.',
  'I hope you get five quiet minutes with your favorite song today.',
  'You make a pretty great teammate, even on the messy days.',
  'Today’s little wish for you is an unexpectedly good piece of news.',
  'Some days I hear a joke and save it just to tell you.',
  'I’d pick you to help untangle a whole box of Christmas lights.',
  'Here’s to the stories we tell each other over and over.',
  'If we were out for a walk, I’d take the long way home with you.',
  'Thank you for listening when I needed to think out loud.',
  'I hope you notice one tiny, beautiful thing on your way home.',
  'I like how even doing nothing together feels like a plan.',
  'There’s a place for you at my table, wherever we are this Christmas.',
  'You’re the person I’d save the last warm cookie for.',
  'I keep thinking about all the little things we still get to do.',
  'I’m glad I can tell you the small stuff, too.',
  'I hope your favorite holiday song finds you today.',
  'This one’s a coupon for picking the movie next time.',
  'I hope today feels a little lighter than yesterday.',
  'If it snows, imagine me drawing a very crooked star in it for you.',
  'Thank you for being in my corner this year.',
  'Let’s make time for a long catch-up after the holidays.',
  'One more sleep until Christmas Eve. I saved you a last little letter.',
  'Merry Christmas! Having you in my life is one of my favorite gifts.'
];
function track(name) {
  if (!recipient && !navigator.webdriver) window.siteEvents?.track(name, {
    moment:'countdown',offer_id:'calendar_gold',variant:'letters',operation:'countdown',
    ...(name==='page_view' && !id && (!document.referrer || new URL(document.referrer).origin!==location.origin) ? {entrance:true} : {})
  });
}
function error(e) { notice.textContent=e.message; notice.scrollIntoView({block:'nearest'}); }
async function api(path,method='GET',body) {
  const headers = {'Content-Type':'application/json'};
  if (recipient) headers['x-countdown-key'] = location.hash.slice(1);
  else if (id) headers.authorization = 'Bearer ' + localStorage.getItem('hf-owner-'+id);
  const response=await fetch('/api/'+path,{method,headers,body:JSON.stringify(body),cache:'no-store'});
  const data=await response.json();
  if (!response.ok) throw new Error(data.error || 'Try again in a moment.');
  return data;
}
function selectDay(index) {
  active=index;
  [...$('#dates').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',i===index));
  const label='December '+(25-owner.length+index);
  $('#day').textContent=$('#date-label').textContent=label;
  $('#message').value=owner.notes[index];
  $('#count').textContent=owner.notes[index].length+' / 200';
  $('#letter').textContent=owner.notes[index];
  if (recipient) $('#panel').hidden=false;
}
function draw() {
  $('#editor').hidden=false;
  $('#compose').hidden=previewing;
  $('#read').hidden=!previewing;
  $('#actions').hidden=recipient;
  $('#caption').textContent=recipient?'CHRISTMAS POST':previewing?'RECIPIENT PREVIEW':'A PRIVATE COUNTDOWN';
  $('#title').textContent=previewing?'for '+owner.to+'.':'from you.';
  $('#greeting').textContent='Dear '+owner.to+',';
  $('#signature').textContent='— '+owner.from;
  $('#timing').textContent='Dec '+(25-owner.length)+'–24, '+owner.year+' · Midnight in '+owner.timezone+'. Past dates open right away.';
  $('#subtitle').textContent=recipient?'Choose a bright gift to read your letter.':previewing?'Check every letter before sharing.':'Write every note yourself. No group chat needed.';
  $('#dates').replaceChildren();
  owner.notes.forEach((note,i)=>{
    const button=document.createElement('button'), day=25-owner.length+i;
    button.disabled=note===null;
    button.setAttribute('aria-label','December '+day+(button.disabled?', locked':''));
    button.innerHTML='<img alt="" src="/art/gifts/'+(owner.gold===false?'cranberry':'velvet-gold')+'.webp"><span>'+day+'</span>';
    button.onclick=()=>selectDay(i);
    $('#dates').append(button);
  });
  const first=owner.notes.findIndex(note=>note!==null);
  if (first===-1) {
    $('#panel').hidden=true;
    notice.textContent='The first letter opens on December '+(25-owner.length)+'. Come back then!';
  } else if (recipient) $('#panel').hidden=true;
  else selectDay(active??first);
  if (recipient) return;
  $('#continue').textContent=owner.gold?'Create private link →':'Continue to Velvet & Gold · $7.99 →';
  $('#price').textContent=owner.gold?'Included with your Velvet & Gold calendar':'Free preview · $7.99 once with Velvet & Gold';
  $('#explain').textContent=owner.gold?'One link for this calendar. Anyone with the link can read unlocked notes.':'Next, review your purchase on your calendar. Come back to this tab after checkout to create the link.';
}
function manage(key) {
  $('#editor').hidden=false;
  $('#compose').hidden=$('#read').hidden=true;
  $('#manage').hidden=false;
  $('#title').textContent='from you.';
  $('#subtitle').textContent='Your countdown is ready.';
  $('#dates').replaceChildren();
  $('#timing').textContent='';
  $('#share-link').hidden=$('#copy').hidden=!key;
  if (key) $('#share-link').value=location.origin+'/countdown#'+key;
  else notice.textContent='Only the original browser saved this link. You can still withdraw it here.';
  $('#copy').onclick=async()=>{
    try { await navigator.clipboard.writeText($('#share-link').value); notice.textContent='Link copied. Send it privately.';track('link_copied'); }
    catch { $('#share-link').select(); notice.textContent='Copy the selected link.'; }
  };
  $('#withdraw').onclick=async()=>{
    if (!confirm('Withdraw this countdown and delete all its letters? The old link will stop working.')) return;
    try {
      await api('calendars/'+id+'/countdown','DELETE');
      localStorage.removeItem('hf-countdown-link-'+id);
      location.replace('/calendar/'+id);
    } catch(e) { error(e); }
  };
}
async function publish() {
  $('#continue').disabled=true;
  try {
    if (!owner.gold) {
      const status=await api('shop/status');
      if (!status.salesOpen || !status.availableSkus.includes('calendar_gold')) throw new Error('Checkout is unavailable. You can still preview and edit your letters.');
    }
    if (!id) {
      const token=crypto.randomUUID()+crypto.randomUUID();
      const recovery=crypto.randomUUID().slice(0,16);
      sessionStorage.setItem('hf-countdown-start','1');
      localStorage.setItem('hf-countdown-start','1');
      const data=await api('calendars','POST',{ownerName:owner.from,theme:'snowy',length:owner.length,year:owner.year,timezone:owner.timezone,ownerToken:token,ownerPassword:recovery});
      id=data.id;
      localStorage.setItem('hf-owner-'+id,token);
      localStorage.setItem('hf-recovery-'+id,recovery);
      localStorage.removeItem('hf-countdown-start');
      sessionStorage.removeItem('hf-countdown-start');
      history.replaceState({},'', '/countdown?calendar='+id);
      $('#days').disabled=$('#from').disabled=true;
    }
    sessionStorage.setItem('hf-letters-'+id,JSON.stringify(owner));
    if (!owner.gold) {
      track('countdown_upgrade');
      location.assign('/calendar/'+id+'#countdown-upgrade');
      return;
    }
    await api('calendars/'+id+'/countdown','POST',{key:owner.key,to:owner.to,notes:owner.notes});
    try { localStorage.setItem('hf-countdown-link-'+id,owner.key); }
    catch { notice.textContent='Save the link now. Your browser could not keep a copy.'; }
    sessionStorage.removeItem('hf-letters-'+id);
    track('countdown_created');
    manage(owner.key);
  } catch(e) { error(e); }
  finally { $('#continue').disabled=false; }
}
async function start() {
  notice.textContent='';
  if (recipient) {
    if (!/^[a-f0-9-]{36}$/.test(location.hash.slice(1))) throw new Error('Ask the sender for the full countdown link.');
    owner=await api('countdown');
    owner.length=owner.notes.length;
    previewing=true;
    return draw();
  }
  track('page_view');
  const now=new Date();
  owner={from:'',to:'',key:crypto.randomUUID(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    year:now.getFullYear()+Number(now.getMonth()===11&&now.getDate()>=25),length:12,notes:messages.slice(-12)};
  if (id) {
    if (!/^[a-f0-9]{16}$/.test(id)) throw new Error('Open the countdown from your calendar.');
    const cal=await api('calendars/'+id);
    if (!cal.owner || cal.mode!=='friends') throw new Error('Open your calendar as its maker first.');
    $('#back').href='/calendar/'+id;
    $('#back').textContent='My calendar';
    const draft=JSON.parse(sessionStorage.getItem('hf-letters-'+id));
    if (cal.hasCountdown) {
      // A response may have been lost after the link was created.
      let savedKey=localStorage.getItem('hf-countdown-link-'+id);
      if (draft && !savedKey) {
        const response=await fetch('/api/countdown',{headers:{'x-countdown-key':draft.key},cache:'no-store'});
        if (response.ok) {
          savedKey=draft.key;
          localStorage.setItem('hf-countdown-link-'+id,savedKey);
        } else if (response.status!==404) throw new Error('Refresh to recover the saved link.');
      }
      sessionStorage.removeItem('hf-letters-'+id);
      return manage(savedKey);
    }
    if (cal.review) throw new Error('This Christmas has ended. Start a new countdown.');
    owner={...owner,from:cal.ownerName,timezone:cal.timezone,year:cal.year,length:cal.length,gold:cal.appearance.goldCalendar,
      notes:draft?.notes||messages.slice(-cal.length),key:draft?.key||owner.key,to:draft?.to||''};
    $('#from').value=owner.from; $('#to').value=owner.to; $('#days').value=owner.length;
    $('#from').disabled=$('#days').disabled=true;
    previewing=Boolean(draft);
  }
  $('#days').onchange=()=>{
    messages.splice(-owner.length,owner.length,...owner.notes);
    owner.length=Number($('#days').value);owner.notes=messages.slice(-owner.length);
    active=0;draw();
  };
  $('#message').oninput=()=>{
    owner.notes[active]=$('#message').value;
    $('#count').textContent=owner.notes[active].length+' / 200';
  };
  $('#compose').addEventListener('input',()=>track('task_start'),{once:true});
  $('#compose').onsubmit=event=>{
    event.preventDefault();
    owner.to=$('#to').value.trim();owner.from=$('#from').value.trim();
    if (!owner.to||!owner.from) return error(new Error('Add both names first.'));
    const empty=owner.notes.findIndex(note=>!note.trim());
    if (empty>=0) {selectDay(empty);$('#message').focus();return error(new Error('Write a note for this date.'));}
    notice.textContent='';previewing=true;draw();track('task_complete');
    if (!owner.gold) track('paywall_shown');
  };
  $('#edit').onclick=()=>{previewing=false;draw();};
  $('#continue').onclick=publish;
  draw();
}
window.addEventListener('hashchange',()=>location.reload());
start().catch(error);
