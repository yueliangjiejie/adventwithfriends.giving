const{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});await p.route('https://fonts.googleapis.com/**',r=>r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.message));try{
 const base='http://localhost:8788',version='20261204-glossy';
 const files=['favicon.svg','favicon.ico','favicon.png','favicon-16.png','favicon-32.png','favicon-48.png','favicon-64.png','favicon-96.png','favicon-192.png','favicon-512.png','apple-touch-icon.png','icon-maskable-512.png','site.webmanifest'];
 for(const file of files){const response=await p.request.get(`${base}/${file}?v=${version}`);assert.equal(response.status(),200);const type=response.headers()['content-type'];assert(!type.includes('text/html'),`${file} SPA fallback`);if(file.endsWith('.png'))assert(type.includes('image/png'));if(file.endsWith('.svg'))assert(type.includes('image/svg+xml'));if(file.endsWith('.ico'))assert(/image\/(vnd.microsoft.icon|x-icon)/.test(type));assert.equal(crypto.createHash('sha256').update(await response.body()).digest('hex'),crypto.createHash('sha256').update(fs.readFileSync(`public/${file}`)).digest('hex'));}
 for(const route of ['/','/privacy.html']){await p.goto(base+route);assert.equal(await p.locator('link[rel="icon"]').count(),4);assert((await p.locator('link[rel="apple-touch-icon"]').getAttribute('href')).includes(version));const image=p.locator(route==='/'?'.brand-gift':'.privacy-brand img');await image.waitFor();assert(await image.evaluate(i=>i.complete&&i.naturalWidth===96));}
 await p.goto(base+'/pricing');
 await p.locator('.pricing-finale .button').waitFor();
 const pricingMark = p.locator('.topbar .brand-gift');
 assert((await pricingMark.getAttribute('src')).includes(version));
 assert(await pricingMark.evaluate(i=>i.complete&&i.naturalWidth===96));
 await p.goto(base);const identity=await p.locator('script[type="application/ld+json"]').textContent();const brand=JSON.parse(identity)['@graph'].find(item=>item['@type']==='Brand');assert(brand.logo.url.includes('favicon-512.png'));
 assert.equal(brand.name,'Advent With Friends');assert.equal(brand.alternateName,'Friends Advent Calendar');
 assert.equal(await p.title(),'Free Christmas Advent Calendar for Friends | Advent With Friends');
 assert.equal(await p.locator('.brand-name').innerText(),'Advent With Friends');
 assert.equal(await p.locator('.brand-description').innerText(),'Friends Advent Calendar');
 assert.equal(await p.locator('#home-title').innerText(),'Your Christmas Advent Calendar');
 const manifest=await(await p.request.get(base+'/site.webmanifest')).json();assert.equal(manifest.short_name,'Advent With Friends');assert.equal(manifest.icons.length,3);assert(manifest.icons.some(i=>i.purpose==='maskable'));
 const ico=fs.readFileSync('public/favicon.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3);assert.deepEqual([ico[6],ico[22],ico[38]],[16,32,48]);
 const pngs=await p.evaluate(async()=>{const results=[];for(const size of [16,32,48,96,192,512]){const im=new Image();im.src=`/favicon-${size}.png`;await im.decode();const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const d=ctx.getImageData(0,0,size,size).data;let red=0,gold=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<100)continue;if(d[i]>d[i+1]*1.4&&d[i]>d[i+2]*1.4)red++;if(d[i]>140&&d[i+1]>90&&d[i+2]<d[i+1]*.85)gold++;}results.push({size,w:im.width,h:im.height,red,gold});}return results;});for(const im of pngs){assert.equal(im.w,im.size);assert.equal(im.h,im.size);assert(im.red>0&&im.gold>0);}
 for(const width of [1280,813,390,320]){
  await p.setViewportSize({width,height:863});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal((await p.locator('.brand-gift').boundingBox()).width,32);
  const brand=await p.locator('.brand').boundingBox(),nav=await p.locator('.top-nav').boundingBox();assert(nav.y>=brand.y+brand.height-1||brand.x+brand.width+4<=nav.x,'Brand must not overlap navigation');
  assert(await p.locator('#home-title').evaluate(el=>{
   // Serif ink can extend below its line box without being clipped when overflow is visible.
   const style=getComputedStyle(el);
   return el.scrollWidth<=el.clientWidth&&(style.overflowY==='visible'||el.scrollHeight<=el.clientHeight+1);
  }),'Functional heading must not be clipped');
  const reading = await p.locator('.home-reading').boundingBox();
  assert(reading.x>=16 && reading.x+reading.width<=width-16,'Home copy needs gutters on both sides');
  assert(await p.locator('.home-story p, .home-reading h2, .home-letter blockquote, .home-questions summary').evaluateAll(nodes=>
    nodes.every(el=>el.clientWidth>8 && el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1)
  ),'Home headings, note and questions must fit without clipping');
  if(width===813||width===390)await p.screenshot({path:`docs/previews/advent-friends-${width}.png`});
 }
 const share=await p.request.get(base+'/share-card.jpg');assert(share.ok()&&share.headers()['content-type'].includes('image/jpeg'));
 await p.setViewportSize({width:1000,height:570});await p.evaluate(()=>{document.body.className='';document.body.innerHTML=`<main style="font:15px system-ui;padding:25px;background:#eee5d2;color:#253d31"><h1 style="font-size:23px;margin:0 0 6px;color:#253d31">Advent With Friends · one recognizable gift</h1><p style="margin:0 0 22px">The same red gift and gold ribbon on tabs, bookmarks, the header and home screens.</p>${['#fff8e9','#052d25'].map(bg=>`<section style="display:flex;gap:30px;align-items:end;background:${bg};padding:22px;margin:12px 0;color:${bg==='#052d25'?'#f3db9c':'#253d31'};border-radius:10px">${[16,32,48,96,192].map(size=>`<figure style="margin:0;text-align:center;min-width:65px"><div style="height:130px;display:flex;align-items:center;justify-content:center"><img src="/favicon-${size}.png" width="${Math.min(size,120)}" height="${Math.min(size,120)}"></div><figcaption style="font-size:12px">${size} px${size===192?' (scaled)':''}</figcaption></figure>`).join('')}</section>`).join('')}</main>`;});await p.waitForFunction(()=>[...document.images].every(i=>i.complete));await p.screenshot({path:'docs/previews/gift-icon-set.png'});assert.deepEqual(errors,[]);console.log('PASS: icon MIME/hash, static-page wiring, header/mobile fit, PNG sizes and red/gold detail, ICO directory, manifest and logo metadata.');
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
