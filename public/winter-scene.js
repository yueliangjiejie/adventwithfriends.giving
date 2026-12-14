/* Generated miniature artwork with data-driven string lights and ornaments. */
const villageScenes = {
  classic: 'Classic village', snow: 'Frosted pines', aurora: 'Polar lights',
  rose: 'Sugar plum', lantern: 'Lantern festival', midnight: 'Starry night'
};

function villageDecor(scene) {
  if (!scene || scene === 'classic') return '';
  const dust = Array.from({length:72}, (_, i) =>
    `<circle cx="${(i*173)%640}" cy="${(i*i*31+7*i)%311}" r="${i%4*.55+0.7}" opacity="${.4+i%6*.1}"/>`).join('');
  const lanterns = Array.from({length:9}, (_, i) => {
    const x = 32 + i*72, y = 20 + 31*Math.sin(Math.PI*i/8);
    return `<g transform="translate(${x} ${y})"><path d="M0 -12V22" stroke="#efbb65" stroke-width="2"/>
      <circle r="32" fill="url(#lamp-glow)"/><ellipse rx="11" ry="14" fill="#ae3427" stroke="#ffc968"/>
      <ellipse rx="6" ry="13" fill="#ffac4b"/><ellipse rx="2.5" ry="12" fill="#ffed96"/></g>`;
  }).join('');
  const art = {
    snow: `<g fill="#d5f6ff">${dust}<path d="M0 302 Q64 328 175 311 T380 318 T640 304 V360H0Z" opacity=".68"/></g>`,
    aurora: `<defs><linearGradient id="boreal" x2="0" y2="1"><stop stop-color="#37ffd4"/><stop offset="1" stop-color="#7a68ff" stop-opacity="0"/></linearGradient></defs>
      <path fill="url(#boreal)" opacity=".68" d="M0 22C180 200 292 -90 640 44V164Q440 70 320 160T0 144Z"/><g fill="white">${dust}</g>`,
    lantern: `<path d="M0 0Q320 80 640 0" stroke="#ddaf61" fill="none" stroke-width="2"/>${lanterns}`,
    midnight: `<g fill="#fce8ae">${dust}<path d="M539 13a37 37 0 1 0 44 48 32 32 0 0 1-44-48Z"/>
      <path d="M44 84L177 14L129 46Z"/><path d="M35 91L50 88L54 74L57 88L72 91L57 94L54 108L50 94Z"/></g>`,
    rose: `<g fill="#ffccda">${dust}</g>`+Array.from({length:11},(_,i)=>`<g transform="translate(${20+i*60} ${21+i%3*13}) rotate(${i*17})"><path d="M0 0L-16-10V10Z M0 0L16-10V10Z" fill="#fc7197" stroke="#ffd4cf"/><circle r="9" fill="#ce365a" stroke="#ffdcb2" stroke-width="2"/><path d="M-5-6L4 7" stroke="white" stroke-width="3"/></g>`).join('')
  };
  const color = {snow:'#95dcff', aurora:'#1d6991', rose:'#b73e70', lantern:'#e66e21', midnight:'#0b114c'};
  return `<g data-scene="${scene}"><rect width="640" height="360" fill="${color[scene]}" opacity=".3"/>${art[scene]}</g>`;
}

function winterScene(doors, opened, theme, scene = 'classic') {
  const filled = new Set(doors.filter(door => door.filled).map(door => door.number));
  const ornaments = new Set(opened);
  const gold = ornaments.size === doors.length;
  const lights = Array.from({ length: doors.length }, (_, i) => {
    const x = 12 + i * 614 / (doors.length - 1), y = 333 + 11 * Math.abs(Math.sin(x * Math.PI / 160));
    const lit = filled.has(i + 1);
    return `<g><title>Gift ${i + 1}: ${lit ? 'village light glowing' : 'waiting for a note'}</title><path d="M${x} ${y-3}v5" stroke="#6e6548" stroke-width="2"/><ellipse class="village-window ${lit ? 'is-lit' : ''}" cx="${x}" cy="${y+6}" rx="3" ry="4.2" fill="${lit ? '#ffe1a0' : '#8e9790'}" stroke="#b29e6c" stroke-width=".5"/>${lit ? `<circle cx="${x}" cy="${y+6}" r="12" fill="url(#lamp-glow)"/>` : ''}</g>`;
  }).join('');
  const rows = doors.length === 12 ? [{count:2,y:110,width:23},{count:3,y:163,width:85},{count:3,y:213,width:133},{count:4,y:265,width:185}] : [{count:3,y:102,width:30},{count:4,y:140,width:65},{count:5,y:181,width:104},{count:6,y:223,width:152},{count:6,y:269,width:202}];
  let number = 0;
  const baubles = rows.map((row, rowIndex) => Array.from({length:row.count},(_,column)=>{
    number++;
    if(!ornaments.has(number)) return '';
    const x=318-row.width/2+column*row.width/(row.count-1),y=row.y+(column%2?4:-3);
    return `<g class="tree-ornament"><title>Ornament for opened gift ${number}</title><path d="M${x} ${y-9}v5" stroke="#ceb06d" stroke-width=".7"/><rect x="${x-1.4}" y="${y-5.2}" width="2.8" height="2" rx=".4" fill="#e6c47b"/><circle cx="${x}" cy="${y}" r="4.2" fill="url(#bauble-${(rowIndex+column)%3})" stroke="#ffe6a5" stroke-width=".45"/><circle cx="${x-1.1}" cy="${y-1.4}" r=".9" fill="#fff5db" opacity=".8"/></g>`;
  }).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="winter-scene refined-village ${gold?'scene-golden':''}" viewBox="0 0 640 360" role="img" aria-label="Christmas village with ${filled.size} glowing lights and ${ornaments.size} tree ornaments"><defs><radialGradient id="lamp-glow"><stop stop-color="#ffda7d" stop-opacity=".65"/><stop offset="1" stop-color="#f9b74b" stop-opacity="0"/></radialGradient><radialGradient id="bauble-0" cx="30%" cy="25%"><stop stop-color="#fff3c2"/><stop offset=".4" stop-color="#e9b94f"/><stop offset="1" stop-color="#916528"/></radialGradient><radialGradient id="bauble-1" cx="30%" cy="25%"><stop stop-color="#ffdbd2"/><stop offset=".35" stop-color="#d54a46"/><stop offset="1" stop-color="#70262f"/></radialGradient><radialGradient id="bauble-2" cx="30%" cy="25%"><stop stop-color="#f6f6df"/><stop offset=".4" stop-color="#94c0ae"/><stop offset="1" stop-color="#356859"/></radialGradient><radialGradient id="golden-aura"><stop stop-color="#ffd783" stop-opacity=".24"/><stop offset="1" stop-color="#ffd783" stop-opacity="0"/></radialGradient></defs><image class="village-artwork" href="/art/village-diorama.webp" width="640" height="360" preserveAspectRatio="xMidYMid slice"/>${villageDecor(scene)}${gold?'<rect width="640" height="360" fill="url(#golden-aura)"/><path d="m317 19 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#f4d385" stroke="#fff1bd" stroke-width=".7"/>':''}${baubles}<path d="M0 333Q80 355 160 333T320 333T480 333T640 333" fill="none" stroke="#7a7050" stroke-width="1.3" opacity=".8"/>${lights}${gold?`<g class="scene-snow" fill="#fff9e8">${Array.from({length:30},(_,i)=>`<circle cx="${(i*71)%640}" cy="${(i*43)%320}" r="${i%3===0?1.6:1}" style="animation-delay:-${i%7}s"/>`).join('')}</g>`:''}</svg>`;
}
