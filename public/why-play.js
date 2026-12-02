const christmasBenefits = [
  {key:'free',icon:'gift',title:'Free little gifts. No app needed.',copy:'Create your calendar and leave notes for free, right in the browser on your phone or computer. No account to make.',action:'Make my free calendar'},
  {key:'share',icon:'link',title:'One link, your favorite people.',copy:'Send a single link to your group chat. Friends choose empty gifts, with up to three notes each. Every note gets its own place.',action:'See the invitation'},
  {key:'privacy',icon:'lock-heart',title:'A surprise worth waiting for.',copy:'Future notes and promises stay secret until their day. The maker opens them; the writer can always reread their own note.',action:'How privacy works'},
  {key:'ritual',icon:'star',title:'A little ritual to return to.',copy:'Unwrap a gift, draw its saved Christmas wish, and add a treasure to your tree. Every filled gift lights up your village.',action:'Peek inside a gift'},
  {key:'promise',icon:'heart-handshake',title:'Keep a little promise together.',copy:'Make a small shared plan. When both of you confirm it, collect a memory stamp. Three completed promises unlock a gold badge.',action:'Explore the shared adventure'},
  {key:'keepsake',icon:'photo',title:'A Christmas you can keep.',copy:'From December 25, the maker can revisit every note and save a village poster. Private messages and promises stay off the picture.',action:'Preview a keepsake'}
];
function renderWhyPlay() {
  return `<section class="why-play" id="why-play" aria-labelledby="why-play-heading"><div class="why-play-heading"><p class="eyebrow">THE LITTLE THINGS THAT MAKE IT SPECIAL</p><h2 id="why-play-heading">A little closer,<br>one gift at a time.</h2><p>Simple to share, with little surprises and memories to keep.</p></div><div class="benefit-grid">${christmasBenefits.map(item=>`<article class="benefit-card"><span class="benefit-icon benefit-icon-${item.key}" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="/vendor/tabler/sprite.svg#${item.icon}"/></svg></span><h3>${item.title}</h3><p>${item.copy}</p><button class="benefit-action" data-benefit="${item.key}">${item.action} <span aria-hidden="true">→</span></button></article>`).join('')}</div><div class="why-play-footer"><p>Your browser remembers your calendar. Add a recovery password when creating it to open it on another device.</p><button class="button button-primary" id="benefits-create">Start a little Christmas together <span>↑</span></button></div></section>`;
}
function bindWhyPlay() {
  document.querySelectorAll('[data-benefit]').forEach(button=>button.addEventListener('click',()=>{
    switch(button.dataset.benefit){
      case 'free': focusGuideCreate(); break;
      case 'share': showGuideInvitation(); break;
      case 'privacy': showPrivacyPreview(); break;
      case 'ritual': showPracticeGift(); break;
      case 'promise': showPromiseExplanation(); break;
      case 'keepsake': showKeepsakePreview(); break;
    }
  }));
  document.querySelector('#benefits-create').onclick=focusGuideCreate;
}
function showPrivacyPreview() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A LITTLE SECRET, UNTIL ITS DAY</p><h2>Who can read your notes?</h2><ul class="privacy-explainer"><li><strong>Other visitors</strong><span>See which gifts are filled, their stickers and signatures. Anonymous notes show “A friend”.</span></li><li><strong>The calendar maker</strong><span>Reads a note and its promise when that door’s date arrives, in the maker’s saved time zone.</span></li><li><strong>The note writer</strong><span>Can reread their own note in the browser they used to write it, even before its date.</span></li></ul><p class="modal-subtitle">Anyone with the calendar link can visit. Keep your owner password private.</p><a class="privacy-more" href="/privacy.html">Read privacy & help →</a><button class="button button-primary button-wide" data-guide-create>Make my calendar →</button>`);
  bindGuideModal();
}
function showPromiseExplanation() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">SMALL PLANS. LOVELY SHARED MEMORIES.</p><h2>From “let’s do this” to “we did it”.</h2><ol class="promise-explainer"><li><strong>Leave a little plan</strong><p>Add something you would enjoy doing together to your note. The promise stays secret until the gift’s day.</p></li><li><strong>Make it a real moment</strong><p>After the maker opens the gift and you do the activity, each of you confirms your own side.</p></li><li><strong>Keep the memory</strong><p>Both confirmations bring a celebration and a stamp. Three completed shared promises unlock a gold badge you can craft.</p></li></ol><p class="example-promise">For example: “Hot cocoa and a favorite holiday movie, together.”</p><p class="modal-subtitle">This explains the real calendar feature. No promise or badge is created here.</p><button class="button button-primary button-wide" data-guide-create>Make room for shared adventures →</button>`);
  bindGuideModal();
}
function showKeepsakePreview() {
  openModal(`<button class="modal-close" aria-label="Close">×</button><p class="eyebrow">A CHRISTMAS TO KEEP · EXAMPLE POSTER</p><h2>The little moments, all together.</h2><img class="keepsake-example" src="/guide/keepsake.webp" alt="Example keepsake poster showing a Christmas village and progress, without private notes" width="540" height="720"><p class="modal-subtitle">From December 25, the calendar maker can save a PNG poster of their village and progress. Your note text, promises and friends’ signatures are left out.</p><button class="button button-primary button-wide" data-guide-create>Start my Christmas memories →</button>`);
  bindGuideModal();
}
