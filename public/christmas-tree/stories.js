// One loop clock for the interactive scene, still card and animated export.
function drawWinterStory(c,mode,phase,view,tilt,opacity) {
  const {sin,cos,PI}=Math, tau=PI*2, t=tau*phase;
  const frost='#d4faff', gold='#ffdd99', white='#fff8e3';
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const noise=i=>{const n=sin(i*137.263)*45671.243;return n-Math.floor(n)};
  const glint=i=>.6+.4*sin(2*t+i*11);
  function gradient(x,y,u,v,...colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  }
  function paint(d,fill,stroke,w=1.6,alpha=1){
    c.globalAlpha=opacity*alpha;
    const p=typeof d==='string'?new Path2D(d):d;
    if(fill){ c.fillStyle=fill; c.fill(p) }
    if(stroke){ c.lineWidth=w; c.strokeStyle=stroke; c.stroke(p) }
  }
  function line(d,col,w,a){paint(d,null,col,w,a)}
  function dot(x,y,r,col,a=1){
    c.globalAlpha=opacity*a; c.fillStyle=col; c.beginPath(); c.arc(x,y,r,0,tau); c.fill();
  }
  function glow(x,y,r,col,a){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col); g.addColorStop(.36,col+'59'); g.addColorStop(1,col+'00');
    dot(x,y,r,g,a);
  }
  function star(x,y,r,col=gold,a=1){
    glow(x,y,2.6*r,col,a*.53);
    c.save(); c.translate(x,y); c.scale(r,r);
    paint('M0 -1.5Q.06 -.04 1 0Q.06 .04 0 1.5Q-.06 .04 -1 0Q-.06 -.04 0 -1.5',white,null,0,a);
    c.restore();
  }
  function curve(fn,n=50){
    const p=new Path2D();
    for(let j=0;j<=n;j++) p.lineTo(...fn(j/n));
    return p;
  }
  function water(y,color){
    for(let i=0;i<180;i++){
      const u=noise(i+2),x=(noise(i+70)-.5)*(870-500*u)+10*sin(t+i);
      const v=y+u*125+3*sin(t*2+i);
      line('M'+x+' '+v+'h'+(4+50*noise(i*5)),i%4?color:gold,1.7,glint(i)*.56*(1-u));
    }
  }
  c.lineCap='round'; c.lineJoin='round';
  c.transform(1-.13*view*view,.055*view,.11*view,1-.12*tilt*tilt,0,0);
  if(mode==='whale') whale();
  if(mode==='deer') deer();
  if(mode==='rose') rose();
  if(mode==='castle') castle();
  if(mode==='swans') swans();
  if(mode==='lanterns') lanterns();

  function whale(){
    // Aurora curtains sweep behind a volume built from cross sections along a moving spine.
    for(let layer=0;layer<2;layer++){
      for(let i=0;i<300;i++){
        const u=i/300, a=u*10+t+layer*2;
        const x=935*u-475+view*50+40*sin(a);
        const y=-133+65*sin(a)+38*sin(a*2-t)+layer*91+tilt*55;
        const h=135+110*noise(i)+50*cos(a);
        const col=layer?'#76a4ff':'#45ffcf';
        const g=gradient(x,y,x+55,y-h,col+'00',col,col+'65','#aa77ff55','#8160ff00');
        line('M'+x+' '+y+'l55 -'+h,g,5,sin(PI*u)*(.19+.14*noise(i+11)));
      }
    }
    c.save(); c.translate(-25+41*cos(t),31+31*sin(t)); c.rotate(.21+.13*cos(t));
    const spine=u=>[720*u-385,30*sin(5*u)-72*u**3+99*u**3*sin(2*t-4*u)];
    function skin(u,a){
      const [x,y]=spine(u);
      const r=137*sin(PI*u)**.51*(1-u)**1.48+15*u;
      const z=r*sin(a);
      return [x+z*view*.44,y+1.57*r*cos(a)+tilt*z*.62];
    }
    const [x,y]=spine(1);
    c.save(); c.translate(x,y); c.rotate(.35*sin(2*t-3)-.3);
    for(const side of [-1,1]){
      c.save(); c.scale(1,side*(.84+.15*cos(t*2)));
      for(let j=0;j<=26;j++){
        const v=j/26;
        line(curve(u=>[92*u-58*sin(u*PI)+v*82*sin(u*PI)**.8,142*u+8*sin(5*u)*v]),j%26?'#78ddff':frost,1.7,j%26?.3:.93);
      }
      for(let j=1;j<190;j++){
        const v=noise(j+46),u=(phase+noise(j))%1;
        const dx=92*v-58*sin(v*PI)+u*145,dy=142*v+u*side*(130+120*noise(j+91));
        if(j%24===0) star(dx,dy,9,frost,1-u);
        else dot(dx,dy,2.1,white,1-u);
      }
      c.restore();
    }
    c.restore();
    glow(-140,0,236,'#237eff',.28);
    for(let i=0;i<=60;i++){
      const a=i*PI/60;
      line(curve(u=>skin(u,a),80),i%60?'#5fbfff':frost,i%60?1.25:3,i%60?.16+.16*cos(2*a):1);
    }
    for(let i=1;i<64;i++) line(curve(u=>skin(i/64,u*PI),25),'#6ae1ff',1,.17);
    for(let i=1;i<1800;i++){
      const [px,py]=skin(noise(i),noise(i+41)*PI);
      if(i%109===0) star(px,py,6+6*glint(i),frost);
      else dot(px,py,noise(i+15)*1.9+.45,i%4?frost:gold,glint(i));
    }
    for(let j=0;j<=10;j++){
      line(curve(u=>skin(.003+u*.59,.13+j*.096+.56*(1-u))),frost,1.6,.7);
    }
    line('M-381 14 Q-285 70 -201 41',frost,3);
    c.globalCompositeOperation='source-over';
    dot(-218,23,9,'#06152b');dot(-220,20,3.2,white);
    c.globalCompositeOperation='lighter';
    paint('M13 -61 Q64 -95 79 -87 Q62 -68 101 -50','#2b699988',frost,1.8);
    c.translate(-158,63); c.rotate(.28*sin(2*t-.4));
    for(let i=0;i<=26;i++){
      const v=i/26;
      line(curve(u=>[208*u-57*sin(PI*u)+72*v*sin(PI*u)**.75,185*u+31*sin(PI*u)-19*v*(1-u)]),i%26?'#55baff':frost,2,i%26?.31:1);
    }
    c.restore();
    water(332,'#7cecff');
  }
  function deer(){
    const near=smooth((1-cos(t))*.78);
    glow(0,-90,374,'#597ef4',.28);
    // An arc of stardust behind the antlers.
    for(let i=0;i<920;i++){
      const a=noise(i)*PI, r=385+noise(i+68)**3*75+14*sin(t+a*5);
      const x=r*cos(a)+view*70,y=70-r*sin(a)+tilt*46;
      if(i%57===0) star(x,y,5+7*glint(i),gold);
      else dot(x,y,1+noise(i*4)*1.5,i%3?frost:gold,glint(i)*.83);
    }
    for(const side of [-1,1]){
      c.save(); c.scale(side,1);
      c.translate(-58*(1-near)-4,0);
      const body=gradient(-240,-150,-175,144,'#fffcccab','#91c9ff60','#81a6f533','#c5faff93');
      const leg=gradient(0,48,0,316,'#89baff8c','#bfeaff58','#ece6ffcc');
      for(const far of [true,false]){
        const step=sin(2*t+side)*(1-near)*.27;
        c.save(); c.translate(-160-(far?42:0),86); c.rotate((far?1:-1)*step+(far?.15:-.13));
        paint('M-23 -32 Q-16 32 -9 65 L-5 95 L-3 178 Q-12 198 0 205 L4 222 H22 L10 202 Q4 189 9 175 L7 99 Q17 72 13 62 L28 -23',leg,frost,2,far?.5:1);
        c.restore();
        c.save(); c.translate(-311+(far?23:0),75); c.rotate((far?-1:1)*step+(far?.2:-.07));
        paint('M-36 -20 Q-31 17 -19 42 L-43 110 Q-48 122 -40 133 L-32 203 L-26 229 H-5 L-19 204 L-24 130 Q-16 104 17 73 Q26 63 39 12',leg,frost,2,far?.52:1);
        c.restore();
      }
      paint('M-340 27 Q-389 -12 -385 -30 Q-354 -16 -325 11',body,frost,2);
      paint('M-346 63 Q-369 3 -322 -1 C-278 -13 -246 3 -209 -16 C-151 -44 -151 -121 -104 -153 L-69 -124 C-111 -66 -80 65 -138 97 Q-165 124 -209 105 Q-256 84 -283 109',body,frost,2.8);
      for(let i=0;i<29;i++) line('M-93 -133 Q'+(-120-i)+' 18 -'+(153+i*6)+' '+(78-i*2),frost,1,.21);
      for(let i=1;i<=110;i++) dot(-330+184*noise(i),9+64*noise(i*4),.7+noise(i+37)*2.4,white,glint(i));
      c.translate(-99,-137); c.rotate(.19*near+.03*sin(2*t)); c.translate(99,137);
      for(const back of [1,-1]){
        c.save(); c.translate(-97,-165); c.scale(back===1?1:.53,back===1?1:1.06);
        const twigs=[
          [-178,-211,'M0 0 C-26 -88 -194 -55 -178 -211'],
          [-237,-128,'M-137 -93 Q-212 -84 -237 -128'],
          [-138,-190,'M-163 -128 Q-129 -139 -138 -190'],
          [-84,-233,'M-82 -61 Q-139 -129 -84 -233'],
          [-39,-178,'M-102 -122 Q-54 -126 -39 -178'],
          [19,-120,'M-25 -31 Q20 -67 19 -120']
        ];
        for(const [i,[x,y,d]] of twigs.entries()){
          line(d,gold,i?3:6,.72);line(d,white,i?1.4:2.6);
          const lit=smooth(near*2-i*.17);
          star(x,y,3+lit*(10+6*glint(i+back)),gold,.4+.6*lit);
        }
        c.restore();
      }
      paint('M-108 -154 Q-128 -203 -182 -182 Q-160 -142 -108 -154 M-87 -161 Q-103 -204 -126 -208 L-111 -161',body,frost,2);
      paint('M-122 -126 Q-121 -184 -78 -170 Q-55 -165 -42 -139 L-4 -117 Q5 -101 -16 -98 L-51 -100 Q-81 -87 -96 -109',body,white,2.6);
      line('M-81 -139 Q-68 -130 -58 -139',white,3);c.globalCompositeOperation='source-over';
      dot(-66,-138,4.4,'#13244c');dot(-67,-139,1.6,white);
      dot(-7,-111,5,gold);
      c.restore();
    }
    star(0,-93,near*22+2,gold,near);
    for(let i=1;i<650;i++){
      const x=(noise(i)-.5)*931;
      dot(x,302+noise(i+70)**3*70+10*sin(x*.019),noise(i+3)*2.6,frost,glint(i));
    }
    water(302,frost);
  }

  function swans(){
    const meet=smooth(.72*(1-cos(t)));
    glow(0,-120,335,'#e994c4',.27);
    glow(0,-129,129,'#f4a589',.28);
    for(let i=0;i<250;i++){
      const a=noise(i)*tau, r=245+noise(i+1)**2*78;
      dot(r*cos(a)+view*60,-70+r*sin(a),2,white,glint(i)*.66);
    }
    for(const mirror of [true,false]) for(const side of [-1,1]){
      c.save();
      if(mirror){ c.translate(0,242); c.scale(1,-.66); c.transform(1,0,.018*sin(t*3),1,0,0) }
      c.scale(side,1);
      c.translate(-4-57*(1-meet),6*sin(2*t));
      const alpha=mirror?.25:1;
      const plumage=gradient(-200,-226,-227,145,'#fffdebcc','#cedaff8f','#859fed60','#ffbdcf88');
      paint('M-2 -142 C-38 -224 -121 -240 -155 -160 C-202 -56 -58 13 -124 49 C-219 6 -298 52 -393 5 C-353 110 -225 169 -92 136 C46 108 -90 -31 -118 -91 C-157 -181 -86 -210 -66 -151 Q-50 -124 -27 -126Z',plumage,frost,3,alpha);
      paint('M-33 -156 Q-7 -148 -1 -123 L-37 -132Z',gold,white,1,alpha);
      c.globalCompositeOperation='source-over';
      dot(-46,-158,4.5,'#332039',alpha);
      for(let j=0;j<8;j++){
        line('M-100 -185 C-242 -113 '+(-6-j*6)+' 1 '+(-70-j*5)+' 109',white,1.35,alpha*.31);
      }
      c.translate(-107,99); c.rotate(.05*sin(t*2));
      for(let j=0;j<19;j++){
        const a=j/18;
        c.save(); c.rotate(.02+a*.92); c.scale(1-.39*a,.84-.38*a);
        paint('M0 0 Q-144 48 -294 -105 Q-237 -73 -165 -82 C-78 -97 -34 -66 0 0','#7894e526',frost,1.75,alpha*.64);
        line('M-6 -4 Q-82 -61 -251 -85',white,1.3,alpha*.58);
        star(-269,-93,3+5*glint(j),gold,alpha*.86);c.restore();
      }
      c.restore();
    }
    for(let i=0;i<45;i++) line('M-392 '+(151+i*6)+'h784','#081332',2.7,.22);
    water(144,'#e4b0fa');
    star(0,-117,15*meet+2,gold);
    for(let i=0;i<100;i++){
      const a=i*tau/100;
      dot(83*sin(a)**3,265-(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))*4+3*sin(3*t+11*a),2.1,gold,glint(i)*meet);
    }
  }

  function rose(){
    const open=.5-.5*cos(t);
    glow(0,-79,396,'#e14560',.22);
    // Leaf ribs and veins.
    for(const s of [-1,1]){
      c.save(); c.translate(28,315+s*26); c.scale(s,1); c.rotate(-.28+s*.13+.04*cos(t));
      for(let i=-21;i<=21;i++){
        const v=i/21;
        line(curve(u=>[254*u,54*v*sin(PI*u)**.76-30*sin(PI*u)]),i%21?'#77d8ad':gold,i%21?1.5:2,.42);
      }
      for(let i=1;i<13;i++) for(const a of [-1,1]){
        const u=i/14;
        line(curve(v=>[254*u+30*v,a*54*v*sin(PI*(u+.115*v))**.76-30*sin(PI*(u+.115*v))]),'#d3e4af',1.2,.51);
      }
      c.restore();
    }
    line('M0 2 C-15 210 71 256 8 432','#70af8a',8);
    line('M0 2 C-15 210 71 256 8 432',gold,2);
    // Spiralled, cupped petal surfaces seen from slightly above. Outer layers unfold last.
    const petals=[];
    for(let i=0;i<25;i++){
      const f=(i+1)/26, a=i*2.39996+.27*sin(t)+view;
      const bloom=smooth(open*1.6-.66*f);
      const height=327-38*f-50*f*bloom;
      const r=14+f*(92+209*bloom);
      function petal(u,v){
        const angle=a+v*(1.25-.49*f)+.9*(1-u);
        const curl=sin(PI*u);
        const radius=r*(u*(1-.31*v*v+.18*v)+.22*curl)+23*u**6*(1-v*v);
        const z=radius*sin(angle);
        return [radius*cos(angle),201-height*u-34*curl+u**4*(38*v*v+13*cos(v*6+a))+z*(.72+.18*tilt),z];
      }
      petals.push({petal,z:petal(1,0)[2],f});
    }
    petals.sort((a,b)=>a.z-b.z);
    c.save();c.translate(0,-68);
    c.globalCompositeOperation='source-over';
    for(const {petal,f} of petals){
      const edge=curve(v=>petal(1,v*2-1));
      const shape=new Path2D(edge);
      for(let k=25;k>=0;k--) shape.lineTo(...petal(k/25,1));
      for(let k=0;k<=25;k++) shape.lineTo(...petal(k/25,-1));
      const y=petal(1,0)[1];
      paint(shape,gradient(0,y-42,0,y+112,'#ffe5a5','#f8a877','#aa4450','#521731'),'#ffbf8c',1,.93);
      for(let i=-16;i<=16;i++) line(curve(u=>petal(u,i/16),15),'#ffdaa3',1.2,.17);
      for(let i=1;i<=6;i++) line(curve(u=>petal(1-i**2*.0017,2*u-1),20),'#fff1be',1,.33);
      line(edge,'#fff3c2',2.4);
      const [x,v]=petal(1,.4*sin(f*11));
      star(x,v,2+5*glint(f*11),gold);
    }
    c.restore();
    for(let i=0;i<625;i++){
      const a=t+noise(i)*tau, r=140+noise(i+1)*284;
      const x=cos(a)*r,y=sin(a)*r*.69-80+87*sin(a*2)+noise(i+7)*40;
      if(i%38) dot(x,y,noise(i)*2,gold,glint(i)*.74);
      else star(x,y,9*glint(i),gold);
    }
  }

  function castle(){
    const rise=smooth(phase*4)*(1-smooth((phase-.86)*7.15));
    glow(40,-95,431,'#3c77fd',.43);
    glow(169+view*81,-227,136,'#fff3d4',.35);
    dot(169+view*81,-227,61,'#fff1da',.84);
    for(let i=1;i<=24;i++){
      const x=880*noise(i)-440+view*45,h=126+190*noise(i+8);
      for(let j=0;j<8;j++){
        const y=252-h+j*h/9,r=15+j*5;
        paint('M'+x+' '+y+'l'+r+' 73q-'+r+' -15 -'+r*2+' 0Z','#65a3da36','#c9ebff45');
      }
    }
    function tower(x,base,w,h,spire,depth){
      c.save(); c.translate(x+depth*view,base+depth*tilt);
      const height=h*(.34+rise*.66), apex=-height-spire*(.44+.56*rise);
      c.globalCompositeOperation='source-over';
      const ice=gradient(-w,0,w,0,'#89ceee','#425b9d','#293572','#606da3','#9ad6fe');
      c.fillStyle=ice;c.globalAlpha=opacity;c.fillRect(-w,-height,2*w,height);
      for(let j=-4;j<=4;j++) line('M'+j*w/4+' 0v-'+height,frost,j%4?1:2,j%4?.23:.79);
      const roof=new Path2D();
      roof.moveTo(-w*1.18,-height);roof.quadraticCurveTo(-w*.54,-height-12,0,apex);
      roof.quadraticCurveTo(w*.54,-height-12,w*1.18,-height);roof.closePath();
      paint(roof,gradient(-w,0,w,0,'#b7dbff','#5984c8','#293976','#afaee1'),frost,2.3);
      for(let j=-4;j<=4;j++) line('M0 '+apex+' Q'+(j*w*.14)+' '+(-height-12)+' '+j*w*.29+' '+(-height),frost,1,.67);
      line('M0 '+apex+'v-28',gold,2); star(0,apex-28,9+4*sin(t+x));
      for(let j=0;j<height-42;j+=62){
        line('M-'+w+' '+(-height+j+8)+'h'+2*w,frost,4);
        for(let k=-1;k<=1;k++){
          c.save(); c.translate(k*w*.58,-height+j+27); c.scale(w/58,1);
          const lit=smooth((phase-.11-noise(x+j+k)*.52)*9)*rise;
          paint('M-8 21V0Q0 -21 8 0V21Z','#192556',frost,1.4);
          paint('M-7 20V0Q0 -18 7 0V20Z','#fff2ae',null,0,lit);
          line('M0 -7V20M-7 4H7','#91685c',1.45);
          glow(0,6,43,'#ffb13b',lit*.73);c.restore();
        }
      }
      c.restore();
    }
    tower(0,200,65,434,161,-50);
    for(const s of [-1,1]){
      tower(135*s,217,46,315+s*28,141,-28);
      tower(227*s,239,72,166,38,0);
      tower(301*s,246,42,230,98,22);
      tower(82*s,251,37,241,107,26);
    }
    tower(0,262,78,166,90,51);
    c.save();c.translate(view*51,tilt*51);
    paint('M-38 266V198Q0 111 38 198V266Z','#1f2653',gold,5);
    glow(0,227,115,'#ffc457',rise*.92);c.restore();
    for(let i=1;i<900;i++){
      const x=910*(noise(i)-.5),y=256+50*noise(i+17)+14*cos(x*.03);
      dot(x,y,1+noise(i+6)*3,frost,glint(i));
      if(i%3===0) dot(x,((noise(i+22)+phase)%1)*790-460,1+noise(i)*3,white,glint(i));
    }
    water(281,frost);
  }

  function lanterns(){
    const wave=smooth((phase-.06)*3.3)*(1-smooth((phase-.81)*5.3));
    glow(0,216,379,'#fc5833',.32);
    function lantern(x,y,s,a,angle){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
      glow(0,10,212,'#ff812f',a*.48);
      c.globalCompositeOperation='source-over';
      const paper=gradient(0,-111,0,92,'#b73328','#ec622c','#ffab34','#fff0aa','#ff9e34');
      paint('M-55 77Q-85 -8 -77 -88 Q-74 -113 0 -115 Q74 -113 77 -88 Q85 -8 55 77 Q0 104 -55 77Z',paper,'#ffd583',2,a);
      for(let j=-3;j<=3;j++) line('M'+j*20+' -104Q'+j*24+' -12 '+j*15+' 80','#b43727',1.6,.43*a);
      for(let j=0;j<12;j++){
        const w=77-j*j*.147;
        line('M-'+w+' '+(-88+14*j)+'q'+w+' 20 '+2*w+' 0','#ffe0a3',1.5,.54*a);
      }
      paint('M-55 77Q0 53 55 77Q0 107 -55 77','#ab4426',gold,2,a);
      c.globalCompositeOperation='lighter';
      glow(0,52,81,'#ffb135',a*.82);
      star(0,68,16+5*sin(4*t+angle),gold,a);
      c.restore();
    }
    for(let i=1;i<1180;i++){
      const p=(phase+noise(i))%1;
      const x=(noise(i+1)-.5)*(460+p*490)+46*sin(t+i)+view*74;
      const y=310-764*p+tilt*54;
      const a=wave*sin(PI*p)**.55;
      if(i%9) dot(x,y,noise(i+34)*2.4+.65,gold,glint(i)*a);
      else lantern(x,y,.042+.117*noise(i+41),a,.16*sin(t+i));
    }
    for(let i=0;i<14;i++){
      const p=(phase+noise(i+11))%1, side=i%2?-1:1;
      lantern(side*(150+noise(i)*232)+44*sin(t+i),330-770*p,.21+.35*noise(i+14),wave*sin(PI*p)**.5,.18*sin(t+i));
    }
    lantern(34*sin(t),195-438*phase,1.09-.24*phase,1-smooth((phase-.85)/.15),.095*sin(2*t));
    if(phase>.85) lantern(0,195,1.09,smooth((phase-.85)/.15),0);
    water(314,'#e58247');
  }
}
