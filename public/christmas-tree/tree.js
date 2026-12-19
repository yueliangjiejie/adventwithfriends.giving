const $ = selector => document.querySelector(selector);
if(location.protocol==='file:') $('#back').hidden=true;
const stage = $('#stage');
const scene = createScene(stage);
const shapes = document.querySelectorAll('[data-shape]');
const wishes = {
  whale:['I’d cross every ocean for one winter evening with you.'],
  deer:['Of all the paths through the snow, I’m glad ours crossed.'],
  lanterns:['One light for every wish I hope comes true for you.'],
  rose:['Even in the depths of winter, you make things bloom.'],
  castle:['Wherever you wander, I’ll leave a light on for you.'],
  swans:['Through every season, I choose you.'],
  moon:['Wherever we are tonight, we’re looking at the same moon.', 'Two little wings, all the way across winter to you.'],
  tree:['May your home be full of laughter and your mug full of cocoa.', 'I saved you the best seat by the tree.', 'May your Christmas morning last all afternoon.'],
  heart:['My favorite part of Christmas is getting to share it with you.', 'If I could wrap up a hug, it would look like this.', 'I’m glad we got another year of inside jokes.'],
  flower:['May something beautiful surprise you this Christmas.', 'A flower for the person who got me through winter.', 'I hope the little thing you’ve been hoping for finally blooms.'],
  saturn:['Of all the people in the universe, I’m glad I found you.', 'I’d go all the way around Saturn for one of your cookies.', 'Same sky, same stars. Missing you this Christmas.'],
  scatter:['A sky full of wishes, and the brightest one is yours.', 'One light for every time you made me laugh this year.', 'Here’s a pocketful of stars for the long nights.']
};
const visits = new Map();
let mode='tree', turn=0, greeting=wishes.tree[0];
const stories={moon:'Moonlit butterflies',whale:'Aurora whale',deer:'Starlit deer',lanterns:'Wishing lanterns',rose:'Everlasting rose',castle:'Snow castle',swans:'Starlight swans'};
for(const [key,title] of Object.entries(stories)) $('#story').add(new Option(title,key));
const surprises=['whale','deer','lanterns','rose','castle','swans','moon','heart','flower','saturn','tree'];
const writer=$('#writer'), fields=[$('#recipient'),$('#sender'),$('#note')];
let writing=location.hash==='#write' || location.hash.startsWith('#write=');
let letter, opened=false;
// The fragment stays in the browser. Possession of the link grants access.
if(location.hash.startsWith('#letter=')){
  try{
    const payload=location.hash.slice(8);
    if(payload.length>1600) throw Error();
    const raw=atob(payload.replaceAll('-','+').replaceAll('_','/'));
    const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
    if(!Array.isArray(data) || !(data.length===3 || (data.length===4 && typeof data[3]==='string' && Object.hasOwn(stories,data[3]))) || !fields.every((el,i)=>
      typeof data[i]==='string' && data[i].trim() && data[i].length<=el.maxLength)) throw Error();
    letter=data;
  }catch{
    $('#wish').textContent='This letter link looks incomplete. Ask the sender for the full link.';
  }
}
function showWriter(chosen){
  document.body.classList.add('writing');
  $('#reading').hidden=true; writer.hidden=false;
  $('#back').href='../'; $('#back').textContent='← Home'; $('#back').ariaLabel='Back home';
  $('#share').hidden=!navigator.share;
  if(Object.hasOwn(stories,chosen)){
    $('#story').value=chosen;
    choose(chosen);
  }
}
if(writing) showWriter(location.hash.slice(7));
window.addEventListener('hashchange',event=>{
  if(!opened || location.hash!=='#write') return location.reload();
  closeCamera();
  // Keep the names in this tab only. A reply starts with a blank message.
  $('#recipient').value=letter[1];
  $('#sender').value=letter[0];
  const original=letter[3] || 'moon';
  const choices=Object.keys(stories);
  const next=Object.hasOwn(stories,mode) && mode!==original ? mode : choices[(choices.indexOf(original)+1)%choices.length];
  letter=null; opened=false; writing=true;
  document.body.classList.remove('letter','opened');
  $('.selector').hidden=true;
  showWriter(next);
  $('#back').href=event.oldURL; $('#back').textContent='← Letter'; $('#back').ariaLabel='Back to your letter';
  $('#writer h1').textContent='Send a wish back';
  $('#writer p').textContent='Choose a scene and write a few words. They’ll find your reply in the star.';
  $('#stage canvas').ariaLabel='Reply preview. Drag to rotate or pinch to zoom.';
});
function giftLink(){
  const values=fields.map(el=>el.value.trim().replace(/\s+/g,' '));
  fields.forEach((el,i)=>el.setCustomValidity(values[i]?'':'Please fill in this field.'));
  if(!writer.reportValidity()) return;
  values.push($('#story').value);
  const bytes=new TextEncoder().encode(JSON.stringify(values));
  const token=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return location.href.split('#')[0]+'#letter='+token;
}
writer.oninput=e=>{
  e.target.setCustomValidity('');
  $('#sent').textContent=''; $('#manual-link').hidden=true;
};
$('#story').onchange=()=>choose($('#story').value,true);
writer.onsubmit=async e=>{
  e.preventDefault();
  const url=giftLink();
  if(!url) return;
  try{
    await navigator.clipboard.writeText(url);
    $('#sent').textContent='Link copied. Paste it into a message to your friend.';
  }catch{
    $('#sent').textContent='Select and copy your gift link below.';
    const input=$('#manual-link');
    input.value=url; input.hidden=false; input.select();
  }
};
$('#preview').onclick=()=>{ const url=giftLink(); if(url) window.open(url,'_blank','noopener,noreferrer') };
$('#share').onclick=async()=>{
  const url=giftLink();
  if(url) try{ await navigator.share({title:'A letter in the Christmas tree',url}) }
  catch(err){ if(err.name!=='AbortError') $('#sent').textContent='Try Copy gift link instead.' }
};
if(letter){
  document.body.classList.add('letter');
  $('#reading h1').textContent='For '+letter[0];
  $('#wish').textContent='A letter from '+letter[1]+'. Tap the star or turn on Gestures and make a heart.';
  $('#unwrap').textContent='✦   Open my letter';
  $('#card').hidden=true;
  $('.write').textContent='Send a wish back to '+letter[1]+' →';
  $('.write').href='#write';
  $('.write').hidden=true;
  $('#stage canvas').ariaLabel='Tap the star to open your letter';
}
function choose(next, reveal=false){
  if(letter && !opened && next==='heart') next=letter[3] || 'moon';
  mode=next;
  scene.shape(mode,reveal);
  if(!writing && !letter){
    const story=Object.hasOwn(stories,next);
    $('.write').href=story?'#write='+next:'#write';
    $('.write').textContent=story?'Write a letter with this scene →':'Hide a letter in the star →';
  }
  for(const b of shapes) b.setAttribute('aria-pressed',b.dataset.shape===mode);
  if(letter){
    if(!opened && next===(letter[3] || 'moon')){
      opened=true;
      document.body.classList.add('opened');
      $('#wish').textContent=letter[2]+'\n— '+letter[1];
      $('#card').hidden=$('.write').hidden=false;
      $('#card').classList.add('gold');
      $('#card').textContent='Save animated card';
    }else if(!opened){
      $('#wish').textContent=next==='scatter'?'Make a fist to bring the stars back, or tap to open your letter.'
        :'Tap to open your letter, or make a heart with Gestures on.';
    }
    return;
  }
  const index=visits.get(mode) || 0;
  greeting=wishes[mode][index];
  visits.set(mode,(index+1)%wishes[mode].length);
  $('#wish').textContent=greeting;
  $('#unwrap').textContent='✦   Another wish';
}
function unwrap(){
  if(writing) return;
  if(letter && !opened) return choose(letter[3] || 'moon',true);
  if (surprises[turn%surprises.length]===mode) turn++;
  choose(surprises[turn++%surprises.length],true);
}
$('.selector').hidden=writing;
$('.write').hidden=!!letter || writing;
$('#unwrap').disabled=$('#card').disabled=false;
$('#unwrap').onclick=unwrap;
for(const b of shapes) b.onclick=()=>choose(b.dataset.shape);
if(Object.hasOwn(stories,location.hash.slice(1))){
  $('#back').href='../'; $('#back').textContent='← Home'; $('#back').ariaLabel='Back home';
  choose(location.hash.slice(1));
}

const pointers=new Map();
let dragged=false;
const distance=()=>{
  const [a,b]=pointers.values();
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
};
stage.onpointerdown=e=>{
  if(e.target!==stage || e.button!==0) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,e);
  dragged=pointers.size>1;
};
stage.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev) return;
  const dx=e.clientX-prev.clientX, dy=e.clientY-prev.clientY;
  if(!dragged && Math.hypot(dx,dy)<5) return;
  dragged=true;
  const old=pointers.size===2 && distance();
  pointers.set(e.pointerId,e);
  if(old) scene.magnify(distance()/old);
  else if(pointers.size===1) scene.rotate(dx,dy);
};
stage.onpointerup=e=>{ if(pointers.delete(e.pointerId) && !dragged) unwrap() };
stage.onlostpointercapture=e=>pointers.delete(e.pointerId);
stage.onwheel=e=>{ e.preventDefault(); scene.magnify(Math.exp(-e.deltaY*.001)) };
$('#plus').onclick=()=>scene.magnify(1.15);
$('#minus').onclick=()=>scene.magnify(1/1.15);

const dialog=$('dialog'), card=$('dialog canvas'), message=$('#message');
function paintCard(c=card.getContext('2d'),phase=.5){
  const g=c.createRadialGradient(540,520,48,540,520,810);
  const palette=getComputedStyle(document.body);
  g.addColorStop(0,palette.getPropertyValue('--sky')); g.addColorStop(1,palette.getPropertyValue('--night'));
  c.fillStyle=g; c.fillRect(0,0,1080,1350);
  c.fillStyle='#fff3d89c';
  for(let i=1;i<=230;i++){
    c.beginPath(); c.arc(48+(i*331)%984,55+(i*i*19+phase*910)%910,.6+(i%6)*.3,0,2*Math.PI); c.fill();
  }
  c.strokeStyle='#b79462'; c.lineWidth=1.6; c.strokeRect(35,35,1010,1280);
  const gap=letter?189:32;
  c.beginPath(); c.moveTo(416-gap,985); c.lineTo(540-gap,985); c.moveTo(540+gap,985); c.lineTo(664+gap,985); c.stroke();
  scene.renderCard(c,phase*2000*Math.PI/1.7);
  c.textAlign='center'; c.fillStyle='#ffdc92'; c.font='34px Georgia, serif';
  c.fillText(letter?'Merry Christmas':'✦',540,996);
  c.font='italic 76px "Playfair Display", Georgia, serif';
  c.fillText(letter?'For '+letter[0]:'Merry Christmas',540,1090,920);
  c.font='40px Georgia, serif'; c.fillStyle='#fff6e0';
  const text=letter ? letter[2] : message.value.trim() || greeting;
  const rows=Math.ceil(c.measureText(text).width/914);
  const target=rows>1 ? Math.min(914,c.measureText(text).width/rows+38) : 914;
  const lines=[''];
  for(const letter of text){
    const line=lines.at(-1)+letter;
    if(c.measureText(line).width<=target || /^[，。！？、,.!?]$/.test(letter)) lines[lines.length-1]=line;
    else {
      const boundary=Math.max(line.lastIndexOf(' '),line.lastIndexOf('，')+1);
      const cut=boundary>line.length/2 ? boundary : line.length-letter.length;
      lines[lines.length-1]=line.slice(0,cut);
      lines.push(line.slice(cut).trimStart());
    }
  }
  const lineHeight=Math.min(48,(letter?132:172)/lines.length);
  c.font=(lineHeight*.83)+'px Georgia, serif';
  lines.forEach((line,i)=>c.fillText(line,540,1106+(i+1)*lineHeight,920));
  if(letter){
    c.font='italic 36px Georgia, serif'; c.fillStyle='#ffdc92';
    c.fillText('— '+letter[1],540,1280,920);
  }
}
$('#card').onclick=()=>{
  message.parentElement.hidden=!!letter;
  $('#export-status').textContent='';
  if(!message.dataset.edited || !message.value.trim()) message.value=greeting;
  paintCard();
  dialog.showModal();
};
message.oninput=()=>{message.dataset.edited='yes';paintCard()};
$('dialog .close').onclick=()=>dialog.close();
function download(url,ext){
  const link=document.createElement('a');
  link.href=url;
  link.download='christmas-wish.'+ext;
  link.click();
}
$('#save').onclick=()=>download(card.toDataURL('image/png'),'png');
$('#animate').onclick=async()=>{
  const progress=$('#export-status');
  $('#animate').disabled=message.disabled=true;
  progress.textContent='Preparing your card…';
  try{
    const {GIFEncoder,quantize,applyPalette}=await import('../vendor/gifenc-1.0.3/gifenc.esm.js');
    const gif=GIFEncoder(), frame=document.createElement('canvas');
    frame.width=544; frame.height=680;
    const c=frame.getContext('2d',{willReadFrequently:true});
    c.scale(frame.width/1080,frame.height/1350);
    let palette;
    for(let i=0;i<40;i++){
      if(!dialog.open) return;
      paintCard(c,(.5+i/40)%1);
      const pixels=c.getImageData(0,0,frame.width,frame.height).data;
      palette??=quantize(pixels,256);
      gif.writeFrame(applyPalette(pixels,palette),frame.width,frame.height,{palette,delay:100,repeat:0});
      progress.textContent='Creating animation · '+Math.round((i+1)*2.5)+'%';
      await new Promise(requestAnimationFrame);
    }
    if(!dialog.open) return;
    gif.finish();
    const url=URL.createObjectURL(new Blob([gif.bytes()],{type:'image/gif'}));
    download(url,'gif');
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    progress.textContent='Your animated GIF is ready.';
  }catch{
    progress.textContent='Couldn’t create the animation. Try again or save a PNG.';
  }finally{ $('#animate').disabled=message.disabled=false }
};

// Schedule a soft music-box arrangement on its own clock, independent of gestures.
const music=$('#music'), volume=$('#volume');
const melody='E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D0.5 E4 F1 F1 F1.5 F0.5 F1 E1 E1 E0.5 E0.5 E1 D1 D1 E1 D2 G2 E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D0.5 E4 F1 F1 F1 F1 F1 E1 E1 E0.5 E0.5 G1 G1 F1 D1 C4'.split(' ');
let audio, master, timer, note=0, next;
function schedule(){
  while(next<audio.currentTime+.35){
    const [key,...beats]=melody[note++%melody.length];
    const tone=audio.createOscillator(), level=audio.createGain();
    tone.frequency.value=({C:523,D:587,E:659,F:698,G:784})[key];
    level.gain.setValueAtTime(0,next);
    level.gain.linearRampToValueAtTime(.22,next+.02);
    level.gain.exponentialRampToValueAtTime(.0001,next+1.05);
    tone.connect(level).connect(master);
    tone.start(next); tone.stop(next+1.06);
    next+=Number(beats.join(''))*.33;
  }
}
music.onclick=async()=>{
  if(!audio){
    audio=new AudioContext(); master=audio.createGain();
    master.connect(audio.destination); master.gain.value=Number(volume.value);
    next=audio.currentTime;
  }
  if(timer){
    clearInterval(timer); timer=null; await audio.suspend();
  }else{
    await audio.resume(); next=Math.max(next,audio.currentTime);
    schedule(); timer=setInterval(schedule,120);
  }
  volume.hidden=!timer;
  music.setAttribute('aria-pressed',!!timer);
  music.textContent=timer ? 'Ⅱ  Pause' : '♫  Music';
};
volume.oninput=()=>master.gain.setTargetAtTime(Number(volume.value),audio.currentTime,.04);

const panel=$('#camera-panel'), video=$('video'), cam=$('#camera'), start=$('#start');
const gestures={
  Open_Palm:['scatter','Open palm · Scatter'], Closed_Fist:['tree','Fist · Tree'],
  Victory:['heart','V sign · Heart'], Pointing_Up:['flower','Index up · Flower'],
  Thumb_Up:['saturn','Thumbs up · Saturn']
};
const pairs={
  'scatter+tree':['whale','Palm + fist · Whale'],
  'heart+heart':['deer','Two V signs · Deer'],
  'scatter+scatter':['lanterns','Two palms · Lanterns'],
  'tree+tree':['rose','Two fists · Rose'],
  'flower+flower':['castle','Two index fingers up · Castle'],
  'saturn+saturn':['swans','Two thumbs up · Swans'],
  'saturn+scatter':['moon','Thumb up + palm · Moon']
};
$('#gesture-guide').textContent=[...Object.values(pairs),'',...Object.values(gestures)]
  .map(item=>item[1] || '').join('\n')+'\n\nOpen a letter with a V or a two-hand heart. Touch index tips above thumb tips.';
function handPose(top,hand){
  if(top && top.score>.58 && gestures[top.categoryName]) return gestures[top.categoryName];
  if(!hand || !['None','Open_Palm'].includes(top?.categoryName)) return [];
  const reach=i=>Math.hypot(hand[i].x-hand[0].x,hand[i].y-hand[0].y);
  return [8,12,16,20].every(tip=>reach(tip)>1.18*reach(tip-2)) ? gestures.Open_Palm : [];
}
function readGesture(result){
  // Both index tips meet above the touching thumbs. Scale by the palms in frame.
  const [a,b]=result.landmarks || [];
  if(a && b){
    const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
    const palm=(dist(a[0],a[9])+dist(b[0],b[9]))/2;
    if(dist(a[8],b[8])<.6*palm && dist(a[4],b[4])<.6*palm &&
       a[4].y-a[8].y>.48*palm && b[4].y-b[8].y>.48*palm &&
       Math.abs(a[5].x-b[5].x)>1.2*palm) return ['heart','Two hands · Heart'];
    const poses=[handPose(result.gestures[0]?.[0],a)[0],handPose(result.gestures[1]?.[0],b)[0]];
    return pairs[poses.sort().join('+')] || [];
  }
  return handPose(result.gestures[0]?.[0],a);
}
let session=0, recognizer, detection;
function stopCamera(){
  session++;
  clearTimeout(detection);
  video.srcObject?.getTracks().forEach(track=>track.stop());
  video.srcObject=null; video.hidden=true;
  recognizer?.close(); recognizer=null;
  start.hidden=false;
  panel.classList.remove('live');
  $('#guide').open=true;
  cam.setAttribute('aria-pressed','false');
}
function closeCamera(){
  stopCamera(); panel.hidden=true;
}
cam.onclick=()=>{
  if(!panel.hidden) return closeCamera();
  panel.hidden=false;
  $('#status').textContent='Use your camera to change shapes. Video stays on this device.';
};
$('aside .close').onclick=closeCamera;
start.onclick=async()=>{
  start.hidden=true;
  const id=++session;
  const status=$('#status');
  if(!navigator.mediaDevices?.getUserMedia){
    status.textContent='Camera unavailable here. Try HTTPS or use the shape buttons.';
    return;
  }
  if(location.protocol==='file:'){
    status.textContent='Open the website over HTTPS or localhost to use the camera.';
    return;
  }
  status.textContent='Allow camera access to begin.';
  let timeout;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640},audio:false});
    if(session!==id) return stream.getTracks().forEach(t=>t.stop());
    stream.getVideoTracks()[0].onended=()=>{ if(session===id) closeCamera() };
    video.srcObject=stream; video.hidden=false;
    panel.classList.add('live');
    $('#guide').open=false;
    status.textContent='Starting camera…';
    timeout=setTimeout(()=>{
      if(session===id){
        stopCamera();
        status.textContent='Gesture setup timed out. Try again or use the buttons.';
      }
    },60000);
    await video.play();
    if(session!==id) return;
    status.textContent='Loading gestures…';
    const root='/vendor/mediapipe-0.10.14';
    const vision=await import(root+'/vision_bundle.mjs');
    const files=await vision.FilesetResolver.forVisionTasks(root+'/wasm');
    if(session!==id) return;
    const model=await vision.GestureRecognizer.createFromOptions(files,{
      baseOptions:{modelAssetPath:root+'/gesture_recognizer.task'},
      runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.32
    });
    if(session!==id) return model.close();
    recognizer=model;
    clearTimeout(timeout);
    cam.setAttribute('aria-pressed','true');
    status.textContent='Keep each hand fully in view.';
    let candidate, last, frames=0, lastTime=-1;
    function detect(){
      if(id!==session) return;
      try{
        if(video.currentTime===lastTime || video.readyState<2 || dialog.open){
          detection=setTimeout(detect,110);
          return;
        }
        lastTime=video.currentTime;
        const result=model.recognizeForVideo(video,performance.now());
        const [shape,label]=readGesture(result);
        frames=shape===candidate ? frames+1 : 1;
        candidate=shape;
        if(frames===(shape ? (result.landmarks.length===2 ? 3 : 5) : 4)){
          if(shape && last!==shape) choose(shape);
          last=shape;
          status.textContent=label || 'Keep each hand fully in view.';
        }
        detection=setTimeout(detect,110);
      }catch{
        stopCamera(); status.textContent='Tracking stopped. Try again or use the buttons.';
      }
    }
    detect();
  }catch(err){
    if(session!==id) return;
    stopCamera();
    status.textContent=err.name==='NotAllowedError' ? 'Camera access denied. You can still tap any shape.'
      : !timeout ? 'Camera unavailable. Check the device and try again.' : 'Couldn’t load gestures. Check your connection or use the buttons.';
  }finally{ clearTimeout(timeout) }
};
window.addEventListener('pagehide',()=>{
  closeCamera();
  if(timer) music.click();
});
document.addEventListener('visibilitychange',()=>{ if(document.hidden) closeCamera() });
