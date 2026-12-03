const calendarGuide = [
  {image:'create',cropH:700,title:'Create your calendar',description:'Enter your name, choose a Christmas theme, and create your free calendar.',action:'Start my calendar',alt:'Close view of the create form: name field, the three Christmas themes and the create button',altFull:'Our actual mobile create screen with a name, theme selection and create button'},
  {image:'share',cropH:700,title:'Share your link',description:'Share your link in a favorite chat. Friends open your calendar and pick an empty gift.',action:'See the invitation',alt:'Close view of the sharing panel with invite and copy-link buttons',altFull:'Our actual calendar sharing screen with invite and copy-link buttons'},
  {image:'write',cropH:700,title:'Friends leave notes',description:'Pick a sticker, add up to 200 characters, and sign your note or stay anonymous.',action:'Try writing a note',alt:'Close view of the note form: sticker row, message box, character count and signature field',altFull:'Our actual friend form with a sticker, a message and a handwritten signature'},
  {image:'open',cropH:700,title:'Open one gift a day',description:'Open a gift each day, December 1–24. Past days unlock right away; future notes stay secret.',action:'Peek inside a gift',alt:'Close view of an opened door one showing a friend’s note with love and laugh reactions',altFull:'Our actual opened gift showing a private note from a friend'}
];
function renderHowItWorks() {
  return `<section class="visual-guide" id="how-it-works" aria-labelledby="guide-heading">
    <div class="guide-heading"><p class="eyebrow">HOW IT WORKS</p><h2 id="guide-heading">Four simple steps to<br>your Christmas calendar.</h2><p class="guide-tagline">Every screen below is the real thing, not a mockup.</p><p class="guide-caption"><small>Real screens, cropped to the part that matters.</small></p></div>
    <ol class="guide-steps">${calendarGuide.map((step,index)=>`<li class="guide-step"><button class="guide-screen-button" data-guide-screen="${index}" aria-label="Enlarge step ${index+1}: ${step.title}"><span class="guide-phone"><img src="/guide/c-${step.image}.webp" alt="${step.alt}" width="728" height="${step.cropH}" loading="lazy" decoding="async"></span><span class="enlarge-hint">See the full screen ↗</span></button><div class="guide-step-heading"><span class="guide-number" aria-hidden="true">${index+1}</span><h3>${step.title}</h3></div><p>${step.description}</p><button class="guide-action" data-guide-action="${index}">${step.action} <span aria-hidden="true">→</span></button></li>`).join('')}</ol>
    <p class="guide-swipe" aria-hidden="true">Swipe to see each step →</p>
    <div class="guide-finale"><div><p class="eyebrow">YOUR FRIENDS BRING THE MAGIC</p><h3>Your first surprise starts with a name.</h3><p>Free to create. No download, no account — just a little Christmas together.</p></div><button class="button button-primary" id="guide-create-calendar">Make my free calendar <span>↑</span></button></div>
  </section>`;
}
function focusGuideCreate() {
  if (!document.querySelector('#make-calendar')) { history.pushState({}, '', '/#make-calendar'); home(); }
  document.querySelector('#make-calendar').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  document.querySelector('#owner-name').focus({preventScroll:true});
}
function bindCalendarGuide() {
  document.querySelectorAll('[data-guide-screen]').forEach(button=>button.addEventListener('click',()=>{
    const step=calendarGuide[Number(button.dataset.guideScreen)];
    openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A REAL APP SCREEN · EXAMPLE DATA</p><h2>${step.title}</h2><img class="guide-enlarged-image" src="/guide/${step.image}.webp" alt="${step.altFull}" width="390" height="780"><p class="modal-subtitle">${step.description}</p>`);
    modalContent.querySelector('.modal-close').onclick=()=>modal.close();
  }));
  document.querySelectorAll('[data-guide-action]').forEach(button=>button.addEventListener('click',()=>{
    const step=Number(button.dataset.guideAction);
    if(step===0)focusGuideCreate();
    else if(step===1)showGuideInvitation();
    else if(step===2)showPracticeNote();
    else showPracticeGift();
  }));
  document.querySelector('#guide-create-calendar').onclick=focusGuideCreate;
}
function bindGuideModal() {
  modalContent.querySelector('.modal-close').onclick=()=>modal.close();
  modalContent.querySelector('[data-guide-create]')?.addEventListener('click',()=>{modal.close();focusGuideCreate();});
}
function showGuideInvitation() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">ONE LINK. YOUR FAVORITE PEOPLE.</p><h2>A little invitation goes a long way.</h2><div class="invite-example"><span aria-hidden="true">${uiIcon("mail")}</span><strong>You’re invited to a little Christmas surprise.</strong><p>Pick an empty gift and leave me a note. I’ll open a new little surprise each day!</p><small>Example invitation · your real link is created with your calendar</small></div><p class="modal-subtitle">After creating your calendar, use “Invite friends” or “Copy calendar link”. Send the link yourself in your favorite chat app.</p><button class="button button-primary button-wide" data-guide-create>Create my share link →</button>`);
  bindGuideModal();
}
function showPracticeNote() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">TRY IT OUT · NOTHING WILL BE SENT</p><h2>What would you tuck inside?</h2><form id="practice-note-form" class="note-form"><label class="field-label">Pick a sticker</label><div class="sticker-options">${['⭐','☕','❤️','🎁'].map((sticker,i)=>`<label class="sticker-choice"><input type="radio" name="sticker" aria-label="${stickerLabel(sticker)}" value="${sticker}" ${i===0?'checked':''}><span>${renderSticker(sticker)}</span></label>`).join('')}</div><label class="field-label" for="practice-note-body">A little note</label><textarea id="practice-note-body" name="body" rows="4" required placeholder="A memory, a thank-you, or something you love about them…"></textarea><p class="practice-note-hint">Up to 200 characters. This is a practice note, not a message to another person.</p><button class="button button-primary button-wide">Preview my little note →</button></form>`);
  bindGuideModal();
  modalContent.querySelector('#practice-note-form').onsubmit=event=>{
    event.preventDefault();const data=new FormData(event.currentTarget), body=String(data.get('body')||'').trim();
    if(!body)return showToast('Add a little note first.');
    if([...body].length>200)return showToast('Keep your note to 200 characters or fewer.');
    showPracticeGift(body,String(data.get('sticker')));
  };
}
function showPracticeGift(body='Thanks for making the ordinary days feel a little more magical.',sticker='☕') {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A PEEK INSIDE · EXAMPLE GIFT</p><div class="practice-gift-sticker" aria-hidden="true">${renderSticker(sticker)}</div><h2>A few words. A lovely little moment.</h2><div class="letter-paper"><p>${escapeHTML(body).replace(/\n/g,'<br>')}</p><div class="letter-signature">With love,<br><strong>A friend</strong></div></div><p class="modal-subtitle practice-read-caption">This is a preview. In your calendar, only you can open your friends’ notes when their day arrives. The writer can reread their own note.</p><button class="button button-primary button-wide" data-guide-create>Make room for real little notes →</button>`);
  bindGuideModal();
}
