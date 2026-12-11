const{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/')&&r.method()!=='GET')writes.push(r.url());});await page.route('https://fonts.googleapis.com/**',r=>r.abort());
 const base='http://localhost:8788',guide=base+'/advent-with-friends.html';
 try{
  await page.goto(guide);await page.waitForSelector('.seo-document h1');
  assert((await page.locator('.seo-document h1').innerText()).includes('Advent with friends'),'H1 must target the "advent with friends" search intent');
  assert((await page.locator('.seo-lead').innerText()).toLowerCase().includes('advent with friends'),'Lead must carry the keyword');
  const lastModified=await page.locator('meta[name="last-modified"]').getAttribute('content');
  assert.equal(lastModified,'2026-12-09','Guide meta last-modified must match the 2026-12-09 change date');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://adventwithfriends.giving/advent-with-friends.html','Canonical must point at the guide URL');
  const related=await page.locator('.seo-related a').evaluateAll(els=>els.map(a=>a.getAttribute('href')));
  assert(related.includes('/#make-calendar'),'Conversion path must link the create-a-calendar hub');
  for(const href of ['/how-it-works/','/faq/','/pricing'])assert(related.includes(href),'Guide must link '+href);
  for(const href of related){const res=await page.request.get(new URL(href,base).href);assert.equal(res.status(),200,'Guide link '+href+' must resolve, got '+res.status());}
  assert((await page.locator('.seo-document').innerText()).match(/paid decorations/i),'Cost section must surface the planned paid decorations');
  assert((await page.locator('.seo-document a[href="/pricing"]').count())>0,'Paid decoration mention must route to /pricing');
  const sitemapBody=await (await page.request.get(base+'/sitemap.xml')).text();
  const urls=await page.evaluate(xml=>{const doc=new DOMParser().parseFromString(xml,'application/xml');const fail=doc.getElementsByTagName('parsererror')[0];if(fail)throw new Error('sitemap.xml is not well-formed XML: '+fail.textContent);return Array.from(doc.getElementsByTagName('url'),u=>({loc:u.getElementsByTagName('loc')[0].textContent.trim(),lastmod:(u.getElementsByTagName('lastmod')[0]||{textContent:''}).textContent.trim()}));},sitemapBody);
  const entry=urls.find(u=>u.loc==='https://adventwithfriends.giving/advent-with-friends.html');
  assert(entry,'sitemap.xml must list the guide page');
  assert.equal(entry.lastmod,lastModified,'sitemap lastmod must equal the guide meta last-modified');
  await page.goto(base+'/');await page.waitForSelector('.seo-fallback');
  assert.equal(await page.locator('.seo-fallback-links a[href="/advent-with-friends.html"]').count(),1,'Home hub must link the guide');
  await page.goto(base+'/how-it-works/');await page.waitForSelector('.seo-related');
  assert.equal(await page.locator('.seo-related a[href="/advent-with-friends.html"]').count(),1,'How-it-works must link the guide');
  assert.deepEqual(errors,[]);assert.equal(writes.length,0,'Guide flow must not trigger API writes');
  console.log('PASS: advent-with-friends guide renders for its keyword, links the hub plus how-it-works/faq/pricing (all reachable), sitemap.xml is valid with lastmod 2026-12-09 matching the page meta, home and how-it-works link back to it, paid decorations surface on the pricing path, no JS errors or API writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
