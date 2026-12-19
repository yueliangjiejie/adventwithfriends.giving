const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=process.env.TEST_URL || 'http://127.0.0.1:8793';

(async()=>{
  const browser=await chromium.launch({channel:'chromium'});
  try{
    const author=await browser.newPage({viewport:{width:1280,height:800}});
    const receiver=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    for(const page of [author,receiver]){
      page.setDefaultTimeout(8000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
    }
    // Keep the desktop clipboard untouched.
    await author.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async text=>window.copied=text
    }}));
    await author.goto(base);
    await author.waitForSelector('#home-title');
    for(const [width,height] of [[1280,800],[1366,768],[390,844],[320,844]]){
      await author.setViewportSize({width,height});
      await author.evaluate(()=>document.fonts.ready);
      const layout=await author.evaluate(()=>({
        link:document.querySelector('.tree-invite').getBoundingClientRect().bottom,
        board:document.querySelector('#preview-board').getBoundingClientRect().bottom,
        width:document.documentElement.scrollWidth
      }));
      assert(layout.link>0 && layout.link<height/2 && layout.width<=width && layout.board<height,JSON.stringify(layout));
    }
    const previewVideo=author.locator('.tree-scenes video');
    await author.waitForFunction(()=>document.querySelector('.tree-scenes video')?.currentTime>0);
    await author.getByRole('button',{name:'Pause animation preview'}).click();
    assert(await previewVideo.evaluate(video=>video.paused && video.muted));
    await author.emulateMedia({reducedMotion:'reduce'});
    for(const scene of ['whale','deer','lanterns']){
      await author.click(`.tree-scenes a[href$="#${scene}"]`);
      await author.waitForSelector(`[data-shape="${scene}"][aria-pressed=true]`);
      await author.click('.write');
      await author.waitForSelector('#writer');
      assert.equal(await author.inputValue('#story'),scene);
      await author.click('#back');
      await author.waitForSelector('#home-title');
      assert(await previewVideo.evaluate(video=>video.paused && !video.src && !!video.poster));
    }
    await author.emulateMedia({reducedMotion:'no-preference'});
    await author.click('.tree-invite');
    await author.fill('#recipient','Mia');
    await author.fill('#sender','Leo');
    const note='If we’re too far apart for a hug, look up. I’ll meet you on the moon.';
    await author.fill('#note',note);
    await author.click('#writer [type=submit]');
    const url=await author.evaluate(()=>window.copied);
    assert(url.startsWith(base+'/christmas-tree/#letter='));
    const popup=author.context().waitForEvent('page');
    await author.click('#preview');
    const preview=await popup;
    await preview.waitForURL(url);
    await preview.close();
    const requests=[];
    receiver.on('request',req=>requests.push(req.url()));
    await receiver.goto(url);
    await receiver.waitForSelector('body.letter');
    const tree=await receiver.request.get(base+'/christmas-tree/');
    const cached=await receiver.request.get(base+'/christmas-tree/',{headers:{'If-None-Match':tree.headers().etag}});
    for(const response of [tree,cached]){
      assert.match(response.headers()['permissions-policy'],/camera=\(self\)/);
      assert.match(response.headers()['content-security-policy'],/wasm-unsafe-eval/);
    }
    const heart=await receiver.evaluate(()=>{
      function hand(side){
        const points=Array.from({length:21},()=>({x:.5+side*.2,y:.6}));
        points[9].y=.4;
        points[8]={x:.5+side*.02,y:.3};
        points[4]={x:.5+side*.02,y:.54};
        return points;
      }
      const sample={landmarks:[hand(-1),hand(1)],gestures:[]};
      const joined=readGesture(sample)[0];
      sample.landmarks[1][4].x=.85;
      return [joined,readGesture(sample).length];
    });
    assert.deepEqual(heart,['heart',0]);
    const pairs=await receiver.evaluate(()=>{
      const hand=Array.from({length:21},()=>({x:.3,y:.6}));
      return [['Closed_Fist','Open_Palm'],['Victory','Victory'],['Open_Palm','Open_Palm'],
        ['Closed_Fist','Closed_Fist'],['Pointing_Up','Pointing_Up'],['Thumb_Up','Thumb_Up'],
        ['Thumb_Up','Open_Palm']].map(poses=>readGesture({
          gestures:poses.map(categoryName=>[{categoryName,score:.95}]), landmarks:[hand,hand]
        })[0]);
    });
    assert.deepEqual(pairs,['whale','deer','lanterns','rose','castle','swans','moon']);
    assert(!(await receiver.innerText('body')).includes(note));
    assert(await receiver.isHidden('#card'));
    for(const shape of ['scatter','tree']){
      await receiver.click('[data-shape='+shape+']');
      assert(!(await receiver.innerText('body')).includes(note));
    }
    await receiver.click('#stage');
    await receiver.waitForSelector('body.opened');
    assert((await receiver.innerText('#wish')).includes(note));
    assert.equal(await receiver.getAttribute('[data-shape=moon]','aria-pressed'),'true');
    assert(requests.every(item=>!item.includes('#letter=') && !item.includes(url.split('=')[1])));
    await receiver.waitForTimeout(1700);
    const dir=process.env.TREE_PROOF;
    if(dir) await receiver.screenshot({path:path.join(dir,'letter-open.png')});
    await receiver.click('#card');
    for(const [selector,ext] of [['#animate','gif'],['#save','png']]){
      const download=receiver.waitForEvent('download',{timeout:30000});
      await receiver.click(selector);
      const file=await download;
      assert.equal(file.suggestedFilename(),'christmas-wish.'+ext);
      assert.equal(await file.failure(),null);
      if(dir) await file.saveAs(path.join(dir,'moon-letter.'+ext));
    }
    await receiver.click('dialog .close');
    await receiver.click('.write');
    await receiver.waitForSelector('#writer');
    assert.equal(await receiver.inputValue('#recipient'),'Leo');
    assert.equal(await receiver.inputValue('#sender'),'Mia');
    assert.equal(await receiver.inputValue('#note'),'');
    assert.notEqual(await receiver.inputValue('#story'),'moon');
    await receiver.selectOption('#story','lanterns');
    await receiver.fill('#note','Saving one of these lights for you.');
    const replyPopup=receiver.context().waitForEvent('page');
    await receiver.click('#preview');
    const reply=await replyPopup;
    await reply.waitForSelector('body.letter:not(.opened)');
    await reply.click('#unwrap');
    await reply.waitForSelector('body.opened');
    assert.equal(await reply.innerText('h1'),'For Leo');
    assert.equal(await reply.innerText('#wish'),'Saving one of these lights for you.\n— Mia');
    assert.equal(await reply.getAttribute('[data-shape=lanterns]','aria-pressed'),'true');
    await reply.close();
    await author.fill('#note','月光下见 🌙 <b>Happy & bright</b>');
    await author.click('#writer [type=submit]');
    await receiver.goto(await author.evaluate(()=>window.copied));
    await receiver.waitForSelector('body.letter');
    await receiver.click('[data-shape=heart]');
    await receiver.waitForSelector('body.opened');
    assert((await receiver.innerText('#wish')).includes('月光下见 🌙 <b>Happy & bright</b>'));
    await receiver.goto(base+'/christmas-tree/#letter=invalid');
    await receiver.waitForSelector('#wish:has-text("incomplete")');
    await author.goto(base+'/christmas-tree/');
    await author.click('[data-shape=rose]');
    await author.click('.write');
    await author.waitForSelector('#writer');
    assert.equal(await author.inputValue('#story'),'rose');
    await author.fill('#recipient','Mia');
    await author.fill('#sender','Leo');
    await author.fill('#note',note);
    const stories=['whale','deer','lanterns','rose','castle','swans','moon'];
    for(const story of stories){
      await author.selectOption('#story',story);
      await author.click('#writer [type=submit]');
      const gift=await author.evaluate(()=>window.copied);
      await receiver.goto(gift);
      await receiver.waitForSelector('body.letter:not(.opened)');
      await receiver.click('#unwrap');
      await receiver.waitForSelector('body.opened');
      assert.equal(await receiver.getAttribute('[data-shape][aria-pressed=true]','data-shape'),story);
      assert((await receiver.innerText('#wish')).includes(note));
    }
    console.log('All seven story links and composer selection passed.');
    assert.deepEqual(errors,[]);
    console.log('Home, preview, separate recipient, sealed/revealed letter, GIF/PNG, Unicode and invalid links passed.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
