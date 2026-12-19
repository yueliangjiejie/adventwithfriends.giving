// A perspective point cloud. Projecting onto a 2D canvas keeps the tree playable without WebGL.
function createScene(stage) {
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const {sin, cos, sqrt, PI} = Math;
  // Each motif shares a particle count for morphing. Fine contours follow the same
  // 3D surfaces as the particles, so they move together when the viewer turns them.
  const tau=2*PI;
  let seed=2412;
  function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
  const angle=()=>random()*tau;
  const jitter=()=>random()-.5;
  const pick=palette=>palette[Math.floor(random()*palette.length)];
  const gold=['#ffbd68','#f3cc91','#ffe8bb','#fff9e1'];
  const pine=['#33776c','#5eafa0','#8bd9b7','#1f956f','#7fc29a'];
  const lamps=['#ef8271','#f9cf72','#84cfff','#e3b0fa','#fff6d6'];
  const rose=['#ca5560','#ff968c','#ffb19b','#ffdebb'];
  const count=innerWidth<780 ? 3600 : 4800;
  const shapes={tree:[],scatter:[],heart:[],saturn:[],flower:[],moon:[]};
  const lines={tree:[],scatter:[],heart:[],saturn:[],flower:[],moon:[]};
  function thread(shape,fn,color,alpha,weight,steps=60,ribbon=false){
    const path=[];
    for(let i=0;i<=steps;i++) path.push(fn(i/steps));
    lines[shape].push({path,color,alpha,weight,ribbon});
  }
  function dot([x,y,z],color,r,light=false,alpha=1){return {x,y,z,color,r,light,alpha}}

  // The heart is a twisting bundle of fine strands around a hollow core.
  function heart(a,t){
    const twist=2*a+tau*t;
    const radius=.82+.14*cos(twist)+.046*sin(3*a+tau*t);
    const x=sin(a)**3*radius;
    const y=-(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a)+2)*radius/16;
    return [x+.075*y,y+.09*sin(a)*sin(twist),.21*sin(twist)+.09*sin(2*a)];
  }
  for(let i=0;i<58;i++){
    thread('heart',t=>heart(t*tau,i/58),i%6 ? '#fa7974' : '#ffdc9d',i%6 ? .14 : .46,i%6 ? .48 : .78,180);
  }

  // Individual lobed petals, folded at the margins, with finer veins toward the tip.
  const petals=[];
  for(const [n,r,offset,lift] of [[7,.94,.14,-.14],[6,.7,.59,.03],[5,.46,.31,.21],[4,.29,.8,.31]]){
    for(let i=0;i<n;i++){
      const a=tau*i/n+offset+jitter()*.105, length=r*(1+jitter()*.14);
      const petal=(u,v)=>{
        const wave=sin(v*5+a*7);
        const radial=length*u*(1-.42*v*v+.045*wave);
        const wide=length*(2.22/n)*v*u**.8*(1+.38*sin(PI*u));
        const curl=a+.44*u+.06*v*u;
        const z=lift+.21*u*u+.105*v*v*u+.07*wave*u**5;
        return [radial*sin(curl)+wide*cos(curl),-radial*cos(curl)+wide*sin(curl),z];
      };
      petals.push(petal);
      for(let j=0;j<=38;j++) thread('flower',u=>petal(u,j/19-1),'#ff907e',j%38?.16:.67,.64,24);
      for(let j=0;j<11;j++) thread('flower',v=>petal(1-(j/15)**3.2,2*v-1),j ? '#ff8779' : '#ffe2ac',j ? .17 : .79,j ? .57 : 1,40);
    }
  }
  for(let i=0;i<58;i++){
    const a=i*2.39996, r=.04+.136*sqrt(i/58);
    thread('flower',u=>[r*u*cos(a+.28*u),r*u*sin(a+.28*u),.37+.09*u],'#ffce73',.6,.64,10);
  }

  // Ring and latitude coordinates share Saturn's tilted axis.
  function axis(x,y,z){
    const h=.94*y+.341*z;
    return [.93*x+.367*h,.93*h-.367*x,.94*z-.341*y];
  }
  function orbit(a,r){return axis(r*cos(a),0,r*sin(a))}
  const bands=[.63,.65,.69,.71,.75,.76,.79,.8,.84,.9,.94,.985,1.01,1.06];
  for(const r of bands) thread('saturn',t=>orbit(t*tau,r),'#ffdfac',r===.9?.9:.39,.69,140);
  for(let i=-32;i<=32;i++){
    const h=i/33, r=.494*sqrt(1-h*h);
    thread('saturn',t=>axis(r*cos(t*tau),.474*h,r*sin(t*tau)),'#ffcd8b',.16+.12*cos(17*h),.65,84);
  }
  function galaxy(a,r,z){
    const x=r*cos(a), y=r*sin(a)*.62+z;
    return [.91*x+.4*y,.91*y-.4*x,.76*r*sin(a)-z];
  }
  for(let i=0;i<26;i++){
    const start=i*PI+.12*sin(i*4);
    thread('scatter',r=>galaxy(start+5*sqrt(r)+.22*sin(i*1.6+r*5),r,0),'#96d4e4',.125,.58,120);
  }

  // Feathery branches and a spiral with three overlapping threads.
  const boughs=[];
  for(let row=0;row<11;row++){
    const t=(row+1)/11;
    for(let j=0;j<12;j++){
      const a=j*tau/12+row*2.4;
      const branch=(u,s=0)=>{
        const radius=(.065+.64*t)*u;
        const y=-.91+1.38*t+(.1+.21*t)*sin(u*1.91)-.065*u**5;
        return [cos(a)*radius-sin(a)*s,y+Math.abs(s)*.5,sin(a)*radius+cos(a)*s];
      };
      boughs.push(branch);
      thread('tree',u=>branch(u),'#68bc8b',.27,.65,18);
      for(let h=1;h<=8;h++){
        const side=h%2 ? 1 : -1;
        thread('tree',u=>branch(.08*h+u*.25,side*(.024+t*.059)*u),'#62d5a0',.28,.59,4);
      }
    }
  }
  function garland(t,offset){
    const a=tau*(3.85*t+.07),r=.041+.725*t;
    return [r*cos(a),-.815+t*1.48+offset*(.64+.36*sin(2*a)),r*sin(a)];
  }
  for(let i=-3;i<=3;i++) thread('tree',t=>garland(t,i*.011),'#ffcc79',i===0?.88:.26,i===0?1.1:.48,240,true);

  for(let i=0;i<count;i++){
    const a=angle(), u=random(), v=2*jitter();
    const size=.36+1.02*random()**3;
    const lamp=i%71===0;
    if(i<count*.021) shapes.tree.push(dot([.045*cos(a),.62+.26*u,.045*sin(a)],'#90603c',1.25));
    else if(i%5===0) shapes.tree.push({...dot(garland(sqrt(u),v*.044),pick(gold),size*1.35,i%85===0),ribbon:true});
    else{
      const branch=boughs[Math.floor(sqrt(random())*boughs.length)];
      const p=branch(.16+.84*sqrt(u),v*.055);
      p[1]+=jitter()*.077;
      shapes.tree.push(dot(p,lamp?pick(lamps):pick(pine),lamp?2.55:size*1.55,lamp));
    }
    const heartPoint=heart(a,random());
    const mist=i%6===0?.24:.038;
    shapes.heart.push(dot(heartPoint.map(n=>n+jitter()*mist),i%7?pick(rose):pick(gold),size,i%93===0));
    if(i%14===0){
      const r=.157*sqrt(u);
      shapes.flower.push(dot([r*cos(a),r*sin(a),.45],pick(gold),size*1.1,i%154===0,.74));
    }else{
      const petal=petals[Math.floor(random()**1.42*petals.length)];
      const p=petal(i%4 ? sqrt(u) : .98+.02*u,v);
      shapes.flower.push(dot(p,i%4 ? pick(rose):pick(gold),size*.9,i%107===0,.89));
    }
    const r=.495*sqrt(1-v*v);
    const belt=i%5<3;
    const q=belt ? axis(r*cos(a),.475*v,r*sin(a)) : orbit(a,pick(bands)+jitter()*.039);
    shapes.saturn.push(dot(q,belt ? (cos(24*v)>.2 ? '#eca973':'#bd805c') : pick(gold),size,!belt&&i%87===0,belt?.59:.96));
    const radius=1.08*u**.76, haze=i%5===0;
    const theta=5*sqrt(radius)+PI*(i%2)+jitter()*(haze ? tau : .66);
    shapes.scatter.push(dot(galaxy(theta,radius,v*(haze?.29:.067)),i%3 && radius>.28 ? pick(['#96c7f2','#8b98e3','#f1ecff']):pick(gold),size,i%91===0));
  }

  // A crescent between two intersecting arcs. The butterflies fold around their bodies.
  function moon(u,v){
    const a=(u-.5)*2, b=Math.acos(.25);
    const x=.8*(v*(.5-cos(a*b))-(1-v)*cos(a*(PI-b)));
    const y=.8*((1-v)*sin(a*(PI-b))+v*sin(a*b));
    return [.92*x+.39*y+.12,.92*y-.39*x-.065,.14*sin(v*PI)*sin(u*PI)];
  }
  for(let j=0;j<=52;j++) thread('moon',u=>moon(u,j/52),j%13?'#edac63':'#fff3ba',j%13?.22:.94,j%13?.5:1.2,100);
  const butterflies=[[.26,-.17,.42,-.48,'#81edff'],[.64,-.56,.21,.59,'#ffac99']];
  function wing(side,lower,t,v){
    const a=lower ? .18+1.23*t : -1.27+1.45*t;
    const r=v*(lower ? .51+.25*sin(PI*t) : .56+.62*sin(PI*t)**.58)*(1+.045*sin(t*PI*9));
    return [side*r*cos(a),r*sin(a),r*.2*sin(t*PI)];
  }
  for(const [x,y,s,tilt,color] of butterflies){
    const first=lines.moon.length;
    for(const side of [-1,1]){
      for(const lower of [true,false]){
        for(let j=1;j<=38;j++) thread('moon',t=>wing(side,lower,t,j/38),j===38?'#fff3cf':color,j===38?.94:.25,.85,50);
        for(let j=0;j<=24;j++) thread('moon',r=>wing(side,lower,j/24,r),color,j%4?.25:.86,.76,14);
      }
      thread('moon',t=>[side*.2*t*t,-.24-.34*t,0],'#fff3cf',.95,1,16);
    }
    thread('moon',t=>[0,t*.74-.29,0],'#fff3cf',1,2.4);
    for(const line of lines.moon.slice(first)) line.butterfly={x,y,s,tilt};
  }
  for(let i=0;i<count;i++){
    const u=random(), v=random();
    const p=moon(u,v);
    if(i%5===0){
      p[0]+=jitter()*.32; p[1]+=jitter()*.3; p[2]+=jitter()*.42;
    }
    if(i%6===0){
      p[0]=-.29+u*1.2;
      p[1]=.38-.2*sin(5*u)-.74*u*u+jitter()*.12;
    }
    shapes.moon.push(dot(p,i%6?pick(gold):'#b9efff',.45+random()**3*1.15,i%77===0));
  }

  // Small cached sprites give the lamps soft halos without blurring the entire scene.
  const sprites=new Map();
  function sprite(color) {
    if (!sprites.has(color)) {
      const tile=document.createElement('canvas');
      tile.width=tile.height=80;
      const c=tile.getContext('2d'), g=c.createRadialGradient(40,40,0,40,40,40);
      for(const [p,tint] of [[0,'#ffffff'],[.09,'#ffffdf'],[.14,color],[.24,color+'88'],[.52,color+'30'],[1,color+'00']]) g.addColorStop(p,tint);
      c.fillStyle=g;
      c.fillRect(0,0,80,80);
      sprites.set(color,tile);
    }
    return sprites.get(color);
  }
  const snow=Array.from({length:215},()=>({x:random(),y:random(),v:.2+random(),phase:angle()}));
  let mode='tree', yaw=0, pitch=0, zoom=1, changed=-2000, spread=false;
  const points=shapes.tree.map(p=>({...p}));
  let from=points.slice(), width,height,cx,cy,scale;
  function resize(){
    const box=stage.getBoundingClientRect(), parent=stage.parentElement.getBoundingClientRect();
    const ratio=Math.min(devicePixelRatio,2);
    width=parent.width; height=parent.height;
    cx=box.left-parent.left+box.width/2; cy=box.top-parent.top+box.height/2;
    scale=Math.min(box.height*.47,box.width*.52);
    canvas.width=width*ratio; canvas.height=height*ratio;
    Object.assign(canvas.style,{width:width+'px',height:height+'px',left:(parent.left-box.left)+'px',top:(parent.top-box.top)+'px'});
    ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  function draw(c, ox, oy, size, time, card=false) {
    const sec=reduced && !card ? 0 : time/1000;
    const progress=card || reduced ? 1 : Math.max(0,Math.min(1,(time-changed)/(spread ? 1350 : 850)));
    const k=progress**2*(3-2*progress);
    const burst=spread ? sin(PI*k)*.84 : 0;
    const angleY=card ? 0 : yaw+.12*sin(sec*.54)+(mode==='tree'?sec*.085:0);
    const ca=cos(angleY), sa=sin(angleY), cb=cos(card?0:pitch), sb=sin(card?0:pitch);
    if(mode==='saturn') size*=.81;
    if(mode==='flower') size*=.82;
    if(mode==='heart') size*=.87;
    if(mode==='moon') size*=.89;
    if(mode==='scatter') size*=.91;
    const unit=Math.max(.75,size/265);
    function halo(x,y,color,r){
      c.drawImage(sprite(color),x-r,y-r,r*2,r*2);
    }
    function spark(x,y,r){
      c.beginPath();
      c.moveTo(x,y-r);
      c.quadraticCurveTo(x+r*.04,y-r*.05,x+r*.68,y);
      c.quadraticCurveTo(x+r*.04,y+r*.05,x,y+r);
      c.quadraticCurveTo(x-r*.04,y+r*.05,x-r*.68,y);
      c.quadraticCurveTo(x-r*.04,y-r*.05,x,y-r);
      c.fillStyle='#fff9d8';
      c.fill();
    }
    // Keep the illuminated edge separate from the diffuse halo.
    const opacity=card ? 1 : Math.max(0,(k-.72)/.28);
    function aura(x,y,r,color,alpha){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color); g.addColorStop(1,color+'00');
      c.globalAlpha=opacity*alpha;
      c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
    }
    const haze={tree:'#047455',flower:'#df5141',heart:'#da3859',saturn:'#d69158',scatter:'#555bd8',moon:'#4475fd'};
    const story=!shapes[mode];
    if(story){
      const phase=card ? time*1.7/(tau*1000) : reduced ? .5 : (Math.max(0,time-changed-480)/7400)%1;
      c.save();
      c.translate(ox,oy); c.scale(size/510,size/510);
      drawWinterStory(c,mode,phase,sa,sb,k);
      c.restore();
      if(k===1){ c.globalAlpha=1; return }
    }else aura(ox,oy,size*1.12,haze[mode],.16);
    if(mode==='saturn'){
      const r=.494*size;
      c.globalCompositeOperation='source-over';
      const shade=c.createRadialGradient(ox-r*.76,oy-r*.74,r*.05,ox-r*.76,oy-r*.74,r*1.86);
      shade.addColorStop(0,'#fff1bd'); shade.addColorStop(.25,'#dc9c60');
      shade.addColorStop(.55,'#85503c'); shade.addColorStop(.67,'#462c32');
      shade.addColorStop(.84,'#161323'); shade.addColorStop(1,'#473032');
      c.fillStyle=shade; c.globalAlpha=opacity;
      c.beginPath(); c.arc(ox,oy,r,0,tau); c.fill();
      c.strokeStyle='#ffc48c'; c.lineWidth=unit*.95; c.stroke();
      c.globalCompositeOperation='lighter';
      aura(ox-r*.68,oy-r*.72,r*.65,'#ffc160',.25);
    }
    if(mode==='scatter' || mode==='flower'){
      const z=mode==='flower'?.4:0;
      const x=ox+size*z*sa, y=oy-size*z*ca*sb;
      aura(x,y,.32*size,'#ff992f',.5);
      aura(x,y,.135*size,'#ffd876',.62);
    }
    // Draw a filament only after the particles have almost reached the new shape.
    for(const line of lines[mode] || []){
      if(!opacity) break;
      c.globalAlpha=opacity*line.alpha;
      c.strokeStyle=line.color;
      c.lineWidth=Math.max(.32,unit*line.weight);
      c.beginPath();
      let gap=true;
      const butterfly=line.butterfly;
      const fold=butterfly ? .58+.47*sin(3.4*sec+butterfly.tilt*2) : 0;
      for(const point of line.path){
        let [px,py,pz]=point;
        if(butterfly){
          const {x,y,s,tilt}=butterfly;
          pz=.2+s*(pz+Math.abs(px)*sin(fold));
          const dx=px*cos(fold);
          px=x+s*(dx*cos(tilt)-py*sin(tilt));
          py=y+s*(dx*sin(tilt)+py*cos(tilt))+.04*sin(sec*1.7+tilt);
        }
        const z=pz*ca-px*sa, depth=z*cb+py*sb;
        const f=1/(1-depth*.15), x=(px*ca+pz*sa)*f, y=(py*cb-z*sb)*f;
        if(depth<0 && ((mode==='saturn' && x*x+y*y<.245) || line.ribbon)){
          gap=true; continue;
        }
        if(gap) c.moveTo(ox+size*x,oy+size*y);
        else c.lineTo(ox+size*x,oy+size*y);
        gap=false;
      }
      c.stroke();
    }
    const target=shapes[mode] || shapes.scatter;
    for(let i=0;i<count;i++){
      const p=target[i], q=from[i], cloud=shapes.scatter[i];
      const pos=card ? p : points[i];
      if(!card){
        pos.x=q.x+(p.x-q.x)*k+cloud.x*burst;
        pos.y=q.y+(p.y-q.y)*k+cloud.y*burst;
        pos.z=q.z+(p.z-q.z)*k+cloud.z*burst;
      }
      const z=pos.z*ca-pos.x*sa, depth=z*cb+pos.y*sb;
      const f=1/(1-depth*.15);
      const dx=(pos.x*ca+pos.z*sa)*f, dy=(pos.y*cb-z*sb)*f;
      if(mode==='saturn' && depth<0 && dx*dx+dy*dy<.245 && opacity>.6) continue;
      const x=ox+size*(dx+.002*sin(sec*1.5+i)), y=oy+size*dy;
      const intensity=.73+.27*sin(sec*1.7+i*4.77);
      const r=p.r*unit*(1+depth*.26);
      c.globalAlpha=Math.min(1,(.63+depth*.43)*intensity+.14)*p.alpha;
      if(story) c.globalAlpha*=1-k;
      if(p.ribbon && depth<0) c.globalAlpha*=.24;
      if(p.light){
        const s=unit*intensity*(mode==='tree'?1.16:1);
        halo(x,y,p.color,s*14);
        if(i%3===0) spark(x,y,s*7);
      }else{
        c.fillStyle=p.color;
        c.beginPath(); c.arc(x,y,r,0,tau); c.fill();
      }
    }
    if(mode==='tree'){
      const y=oy-.86*size*cb/(1+.86*sb*.15);
      aura(ox,y,size*.26,'#ffad34',.38);
      c.globalAlpha=opacity;
      halo(ox,y,'#ffb246',size*.17);
      c.save(); c.translate(ox,y); c.rotate(.08*sin(sec*1.4));
      for(let i=0;i<8;i++){
        c.rotate(PI/4);
        const r=size*(i%2 ? .124 : .052);
        c.beginPath(); c.moveTo(0,-r); c.lineTo(r*.14,0); c.lineTo(-r*.14,0);
        c.fillStyle=i%2?'#ffbd67':'#ffe9ae'; c.fill();
      }
      c.restore();
      c.globalAlpha=opacity*.36*cb;
      for(let i=0;i<3;i++){
        c.beginPath(); c.ellipse(ox,oy+size*.9*cb/(1-.135*sb),size*(.3+i*.117),size*(.021+i*.023),0,0,tau);
        c.strokeStyle='#efc382'; c.lineWidth=.58*unit; c.stroke();
      }
    }
    c.globalAlpha=1;
  }

  function frame(now){
    ctx.clearRect(0,0,width,height);
    ctx.globalCompositeOperation='lighter';
    for(const p of snow){
      const t=reduced ? 0 : now*.001;
      ctx.globalAlpha=.35+.25*sin(p.phase+t);
      ctx.fillStyle='#defbff';
      ctx.beginPath();
      ctx.arc(p.x*width+12*sin(p.phase+t*.4),((p.y+t*p.v*.042)%1)*height,p.v*1.23,0,2*PI);
      ctx.fill();
    }
    ctx.globalAlpha=1;
    draw(ctx,cx,cy,scale*zoom,now);
    if(!reduced) requestAnimationFrame(animate);
  }
  let lastFrame=0;
  function animate(now){
    if(now-lastFrame<1000/40) return requestAnimationFrame(animate);
    lastFrame=now;
    frame(now);
  }
  frame(performance.now());
  canvas.hidden=false;
  stage.querySelector('#fallback').hidden=true;
  function update(){ if(reduced) requestAnimationFrame(frame) }
  if(reduced) new ResizeObserver(update).observe(stage);
  function magnify(ratio){ zoom=Math.min(2,Math.max(.6,zoom*ratio)); update() }
  return {
    magnify,
    rotate(dx,dy){ yaw+=dx*.009; pitch=Math.min(1,Math.max(-1,pitch+dy*.008)); update() },
    shape(next, reveal){
      from=points.map(p=>({...p}));
      mode=next; changed=performance.now(); spread=reveal;
      yaw=pitch=0; zoom=1;
      update();
    },
    renderCard(c,time=0){
      c.save();
      c.globalCompositeOperation='lighter';
      draw(c,540,520,441,time,true);
      c.restore();
    }
  };
}
