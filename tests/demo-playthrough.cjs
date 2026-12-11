// tests/demo-playthrough.cjs — 真实浏览器全链路实测（Playwright）。
// 链路 A（真实日历）：建日历 → 好友填门 → 主人按日拆门（过去即开/未来隐藏）→ 回应+私信回复
//   → 拆门动画 → 12月25日后回顾 + 纪念海报 PNG 下载（需 WRANGLER_BIN + 本地 D1，否则 skip）。
// 链路 B（/demo 示例）：首页入口 → noindex/水印 → 好友填门（每人限 3 门）→ 主人拆门 →
//   回应+回复+约定双侧确认 → 节后回顾预览 → 示例海报 → 重置 → 与真实数据隔离。
// 每个环节写入 PASS/FAIL/SKIP 记录 + 全页截图（docs/previews/demo-playthrough/），
// 汇总为 step-results.json / step-results.md，并回填
// docs/shipsite/changes/demo-playthrough-report.md 的自动结果区。
// 运行（与 tests/browser-acceptance.cjs 相同前置）：npm run dev 后执行
//   node tests/demo-playthrough.cjs
// 环境变量：TEST_URL（默认 http://localhost:8788）、PLAYWRIGHT_MODULE、WRANGLER_BIN（启用回顾+海报）。

const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const OUT = 'docs/previews/demo-playthrough';
const REPORT = 'docs/shipsite/changes/demo-playthrough-report.md';
const RESULTS_START = '<!-- PLAYTHROUGH:RESULTS:START -->';
const RESULTS_END = '<!-- PLAYTHROUGH:RESULTS:END -->';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const base = process.env.TEST_URL || 'http://localhost:8788';
  const reviewTested = Boolean(process.env.WRANGLER_BIN && new URL(base).hostname === 'localhost');
  fs.mkdirSync(OUT, { recursive: true });
  const steps = [];
  const errors = [];
  let id, ownerKey;

  const shot = async (page, name) => { const file = `${OUT}/${name}.png`; await page.screenshot({ path: file, fullPage: true }); return file; };
  const record = (step, status, detail, evidence = []) => { steps.push({ step, status, detail, evidence }); console.log(`${status.toUpperCase()}: ${step} — ${detail}`); };
  const toastText = (page) => page.evaluate(() => document.querySelector('.toast,.demo-toast')?.textContent || '');

  const ownerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce' });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce' });
  const demoContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce' });
  const owner = await ownerContext.newPage(), guest = await guestContext.newPage(), demo = await demoContext.newPage();
  for (const page of [owner, guest, demo]) {
    page.on('pageerror', (error) => errors.push(`${page === owner ? 'owner' : page === guest ? 'guest' : 'demo'}: ${error.message}`));
    await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  }
  // 数据隔离探针：示例页除 /api/demo/* 与站点事件上报外，不得发起任何真实 API 调用。
  const realApiCalls = [];
  demo.on('request', (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith('/api/') && !pathname.startsWith('/api/demo') && pathname !== '/api/_site/events') realApiCalls.push(`${request.method()} ${pathname}`);
  });

  const mdTable = () => {
    const lines = ['| # | 环节 | 结果 | 说明 | 证据 |', '|---|---|---|---|---|'];
    steps.forEach((step, index) => lines.push(`| ${index + 1} | ${step.step} | ${step.status} | ${String(step.detail).replace(/\|/g, '／')} | ${(step.evidence || []).map((file) => `\`${file}\``).join('<br>')} |`));
    return lines.join('\n');
  };
  const writeResults = () => {
    fs.writeFileSync(path.join(OUT, 'step-results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), base, reviewTested, pageErrors: errors, steps }, null, 2));
    fs.writeFileSync(path.join(OUT, 'step-results.md'), `# Demo playthrough step results\n\n${mdTable()}\n`);
  };
  const updateReportBlock = () => {
    try {
      if (!fs.existsSync(REPORT)) return;
      const report = fs.readFileSync(REPORT, 'utf8');
      const start = report.indexOf(RESULTS_START), end = report.indexOf(RESULTS_END);
      if (start === -1 || end === -1) return;
      const block = `${RESULTS_START}\n\n最近一次运行：${new Date().toISOString()} · 站点：${base} · 回顾+海报：${reviewTested ? '已实测' : '跳过（需 WRANGLER_BIN + 本地 D1）'}\n\n${mdTable()}\n\n页面错误：${errors.length ? errors.join('；') : '无'}\n\n完整结果文件：docs/previews/demo-playthrough/step-results.json · step-results.md（含全部截图）\n\n${RESULTS_END}`;
      fs.writeFileSync(REPORT, report.slice(0, start) + block + report.slice(end + RESULTS_END.length));
    } catch { /* Result recording must never break the test run. */ }
  };

  try {
    // —— 链路 A：真实日历 ——
    await owner.goto(base);
    await owner.locator('#owner-name').fill('Playthrough check');
    await owner.locator('.recovery-details').evaluate((el) => (el.open = true));
    await owner.locator('#owner-password').fill('playthrough-recovery-password');
    await owner.getByRole('button', { name: 'Create my calendar' }).click();
    await owner.waitForURL('**/calendar/*');
    await owner.waitForSelector('.winter-scene');
    id = new URL(owner.url()).pathname.split('/').pop();
    ownerKey = await owner.evaluate((calendarId) => localStorage.getItem(`hf-owner-${calendarId}`), id);
    assert.equal(await owner.locator('[data-door]').count(), 24);
    await record('A1 建日历', 'pass', `免注册创建日历 ${id}，24 门完整渲染`, [await shot(owner, 'a1-create-calendar')]);

    await guest.goto(owner.url());
    await guest.waitForSelector('.winter-scene');
    await guest.locator('[data-door="24"]').click();
    await guest.locator('#note-body').fill('A secret Christmas memory');
    await guest.locator('#anonymous').check();
    await guest.locator('[name="promise"]').evaluate((el) => (el.closest('details').open = true));
    await guest.locator('[name="promise"]').fill('Hot cocoa together');
    await guest.getByRole('button', { name: 'Leave it behind door 24' }).click();
    await guest.waitForSelector('#modal-make-calendar');
    await guest.locator('.modal-close').click();
    await guest.locator('[data-door="1"]').click();
    await guest.locator('#note-body').fill('Thanks for making this year brighter');
    await guest.locator('#author-name').fill('<b>Friend</b>');
    await guest.getByRole('button', { name: 'Leave it behind door 1' }).click();
    await guest.waitForSelector('#modal-make-calendar');
    await record('A2 好友填门', 'pass', '好友免注册填 2 门：door 24 匿名+约定、door 1 署名', [await shot(guest, 'a2-friend-filled')]);
    await guest.locator('.modal-close').click();

    await owner.reload();
    await owner.waitForSelector('.winter-scene');
    assert.equal(await owner.locator('.village-window.is-lit').count(), 2);
    await owner.locator('[data-door="24"]').click();
    await owner.waitForTimeout(400);
    assert.equal(await owner.locator('.letter-paper').count(), 0);
    await record('A3 未来日期保持隐藏', 'pass', `door 24（12月24日，未到）无信纸不泄露内容，toast：「${await toastText(owner)}」`, [await shot(owner, 'a3-future-door-hidden')]);

    await owner.locator('[data-door="1"]').click();
    await owner.waitForSelector('.letter-paper');
    assert((await owner.locator('.letter-signature').textContent()).includes('<b>Friend</b>'));
    assert.equal(await owner.locator('.letter-signature b').count(), 0);
    await record('A4 主人按日拆门', 'pass', 'door 1（过去日）点击立即解锁，署名按纯文本转义', [await shot(owner, 'a4-owner-opened-door-1')]);

    await owner.getByRole('button', { name: 'Love', exact: true }).click();
    await owner.waitForFunction(() => document.querySelector('.reaction-row button[aria-pressed=true]') !== null);
    await owner.locator('#owner-reply').fill('Thanks, <b>friend</b>!');
    await owner.getByRole('button', { name: 'Send a little reply' }).click();
    await owner.waitForSelector('#owner-reply-form button:text("Update my reply")');
    await record('A5 主人回应与私信回复', 'pass', '❤️ 回应已保存，私信回复保存成功', [await shot(owner, 'a5-owner-reacted-replied')]);
    await owner.locator('.modal-close').click();

    await guest.reload();
    await guest.waitForSelector('.winter-scene');
    await guest.locator('[data-door="1"]').click();
    await guest.waitForSelector('.reaction-row');
    assert((await guest.locator('.reaction-row').textContent()).includes('responded: love'));
    assert((await guest.locator('.reply-received').textContent()).includes('Thanks, <b>friend</b>!'));
    assert.equal(await guest.locator('.reply-received b').count(), 0);
    await record('A6 好友看到回应与回复', 'pass', '好友侧显示 responded: love 与回复文本（转义无 HTML 注入）', [await shot(guest, 'a6-guest-sees-response')]);
    await guest.locator('.modal-close').click();

    await owner.emulateMedia({ reducedMotion: 'no-preference' });
    await owner.locator('[data-door="2"]').click();
    await owner.waitForSelector('.present-stage');
    await owner.getByRole('button', { name: 'Pull the ribbon' }).click();
    await owner.waitForSelector('.present-stage.is-unwrapped');
    await record('A7 拆门动画', 'pass', 'Pull the ribbon 动画完成解锁空门（跳过路径由既有套件覆盖）', [await shot(owner, 'a7-unwrap-animation')]);
    await owner.locator('.modal-close').click();
    await owner.emulateMedia({ reducedMotion: 'reduce' });

    if (reviewTested) {
      const year = new Date().getFullYear();
      execFileSync(process.execPath, [process.env.WRANGLER_BIN, 'd1', 'execute', 'DB', '--local', '--command', `UPDATE calendars SET calendar_year=${year - 1} WHERE id='${id}'; INSERT OR IGNORE INTO opened_doors(calendar_id,door) VALUES ${Array.from({ length: 24 }, (_, i) => "('" + id + "'," + (i + 1) + ")").join(',')}`], { stdio: 'pipe' });
      await owner.reload();
      await owner.waitForSelector('#review-all');
      await owner.locator('#review-all').click();
      await owner.waitForSelector('.review-note');
      assert.equal(await owner.locator('.review-note').count(), 2);
      assert((await owner.locator('.review-list').textContent()).includes('Hot cocoa together'));
      await record('A8 12月25日后回顾', 'pass', '回顾模式列出 2 条笔记，含解锁前隐藏的约定文本', [await shot(owner, 'a8-review')]);
      await owner.locator('.modal-close').click();
      const downloaded = owner.waitForEvent('download');
      await owner.getByRole('button', { name: 'Save our 24 days poster' }).click();
      const download = await downloaded;
      const poster = path.join(OUT, 'a9-keepsake-poster.png');
      await download.saveAs(poster);
      await record('A9 纪念海报保存', 'pass', '纪念海报 PNG 已下载落盘', [poster]);
    } else {
      await record('A8+A9 回顾与纪念海报', 'skip', '本机未提供 WRANGLER_BIN（需本地 D1 把日历年调到去年并预开 24 门），与 tests/browser-acceptance.cjs 同规则跳过');
    }

    // —— 链路 B：/demo 试玩示例 ——
    await demo.goto(base);
    assert.equal(await demo.locator('.demo-entry').count(), 1);
    assert.equal(await demo.locator('.demo-entry').getAttribute('href'), '/demo');
    await demo.locator('.demo-entry').click();
    await demo.waitForURL('**/demo');
    await demo.waitForSelector('[data-door="24"]');
    const robots = await demo.evaluate(() => document.querySelector('meta[name="robots"]')?.content || '');
    assert(robots.includes('noindex'), 'demo page must be noindex');
    assert.equal(await demo.locator('.demo-watermark').count(), 1);
    assert.equal(await demo.locator('[data-door]').count(), 24);
    assert((await demo.title()).includes('示例'));
    await record('B1 首页试玩入口直达示例', 'pass', `首页一点即进 /demo，免注册免填写；robots=${robots}，水印与示例标题就位`, [await shot(demo, 'b1-home-demo-entry'), await shot(demo, 'b2-demo-board')]);

    const storage = await demo.evaluate(() => ({ demoWriter: localStorage.getItem('hf-demo-writer'), realWriter: localStorage.getItem('hf-writer') }));
    assert(storage.demoWriter, 'demo writer identity missing');
    assert(!storage.realWriter || storage.realWriter !== storage.demoWriter, 'demo must not reuse the real writer identity');
    await record('B2 示例身份隔离（存储）', 'pass', '示例写入身份使用独立 hf-demo-writer，未复用真实 hf-writer');

    assert((await demo.locator('[data-door="13"]').getAttribute('title')).includes('sealed'));
    await demo.locator('[data-door="20"]').click();
    await demo.waitForSelector('#demo-sealed-close');
    const sealedText = await demo.locator('#demo-modal-content').textContent();
    assert(sealedText.includes('STILL SEALED'));
    const sealedFillable = (await demo.locator('#demo-sealed-fill').count()) > 0;
    await record('B3 未来日期保持隐藏（示例）', 'pass', `示例时钟钉在 12 月 12 日：door 20 密封弹窗，${sealedFillable ? '空门仍可被好友预填、内容到日才可见' : '内含预置示例笔记且无法提前打开'}`, [await shot(demo, 'b3-demo-sealed-door')]);
    await demo.locator('#demo-sealed-close').click();

    const emptyPastDoor = await demo.evaluate(() => { const button = [...document.querySelectorAll('[data-door]')].find((item) => item.title.includes('empty past day')); return button ? Number(button.dataset.door) : null; });
    assert(emptyPastDoor, 'demo fixture has no empty past door to fill');
    await demo.locator(`[data-door="${emptyPastDoor}"]`).click();
    await demo.waitForSelector('#demo-empty-fill');
    await demo.locator('#demo-empty-fill').click();
    await demo.waitForSelector('#demo-note-form');
    const fillDoor = await demo.evaluate(() => Number((document.querySelector('#demo-modal-content h2').textContent.match(/(\d+)/) || [])[1]));
    await demo.locator('#demo-note-body').fill('Sample note from the playthrough');
    await demo.locator('#demo-author').fill('Playthrough friend');
    await demo.locator('[name="promise"]').evaluate((el) => (el.closest('details').open = true));
    await demo.locator('[name="promise"]').fill('Demo hot cocoa night');
    await demo.getByRole('button', { name: `Leave it behind door ${fillDoor}` }).click();
    await demo.waitForSelector('#demo-sent-close');
    assert((await demo.locator('#demo-modal-content').textContent()).includes('1/3'));
    await record('B4 好友填门（示例）', 'pass', `以好友身份免注册填示例 door ${fillDoor}（贴纸+正文+署名+约定），已用 1/3`, [await shot(demo, 'b4-demo-friend-fill')]);
    await demo.locator('#demo-sent-close').click();

    const waitingDoor = await demo.evaluate(() => { const button = [...document.querySelectorAll('[data-door]')].find((item) => item.title.includes('a sample note is waiting inside')); return button ? Number(button.dataset.door) : null; });
    if (waitingDoor) {
      await demo.locator(`[data-door="${waitingDoor}"]`).click();
      await demo.waitForSelector('.letter-paper');
      assert((await demo.locator('#demo-modal-content').textContent()).includes('JUST UNWRAPPED'));
      await demo.locator('.reaction-row button').first().click();
      await demo.waitForFunction(() => document.querySelector('.reaction-row button')?.getAttribute('aria-pressed') === 'true');
      await demo.locator('#demo-reply').fill('Demo reply from the playthrough');
      await demo.locator('#demo-reply-form button[type="submit"]').click();
      await demo.waitForFunction(() => (document.querySelector('#demo-reply-form button')?.textContent || '').includes('Update my sample reply'));
      await record('B5 主人按日拆门+回应回复（示例）', 'pass', `预置过去门 door ${waitingDoor} 点击立即解锁（JUST UNWRAPPED），❤️ 回应与私信回复保存成功`, [await shot(demo, 'b5-demo-open-react-reply')]);
      await demo.locator('.modal-close').click();
    } else {
      await record('B5 主人按日拆门（示例）', 'fail', '示例 fixture 中没有「未拆开的过去日预置笔记」，主人拆门环节无法执行；建议 demo fixture 至少保留一封未拆的过去日示例笔记');
    }

    await demo.locator(`[data-door="${fillDoor}"]`).click();
    await demo.waitForSelector('#demo-confirm-owner');
    assert((await demo.locator('.promise-card').textContent()).includes('Demo hot cocoa night'));
    await demo.locator('#demo-confirm-owner').click();
    await demo.waitForFunction(() => (document.querySelector('#demo-confirm-owner')?.textContent || '').includes('Maker confirmed'));
    await demo.locator('#demo-confirm-writer').click();
    await demo.waitForFunction(() => (document.querySelector('.promise-status')?.textContent || '').includes('sealed in gold'));
    await record('B6 约定双侧确认（示例）', 'pass', '分别以主人/好友身份确认约定，双确认后收下 memory stamp（sealed in gold）', [await shot(demo, 'b6-demo-promise-both-sides')]);

    for (let round = 2; round <= 3; round++) {
      await demo.locator('[data-demo-fill]').click();
      await demo.waitForSelector('#demo-note-form');
      await demo.locator('#demo-note-body').fill(`Sample note round ${round}`);
      await demo.locator('#demo-author').fill('Playthrough friend');
      await demo.getByRole('button', { name: /Leave it behind door/ }).click();
      await demo.waitForSelector('#demo-sent-close');
      await demo.locator('#demo-sent-close').click();
    }
    assert(await demo.locator('[data-demo-fill]').isDisabled(), 'fill button should disable at 3/3');
    await record('B7 每人限 3 门（示例）', 'pass', '第 3 封后填写按钮禁用（All 3 sample doors filled ✓），与真实日历每人 3 门一致', [await shot(demo, 'b7-demo-limit-3')]);

    await demo.locator('[data-demo-review]').first().click();
    await demo.waitForSelector('.review-note');
    const reviewText = await demo.locator('#demo-modal-content').textContent();
    assert(reviewText.includes('DECEMBER 25 PREVIEW'));
    assert(reviewText.includes('Sample note from the playthrough'));
    assert(reviewText.includes('OUR PROMISE'));
    await record('B8 节后回顾预览（示例）', 'pass', `Dec 25 预览列出全部示例笔记（含我们的正文与约定${reviewText.includes('MAKER') ? '、主人回复' : ''}）`, [await shot(demo, 'b8-demo-review')]);
    await demo.locator('.modal-close').click();

    const posterDownload = demo.waitForEvent('download');
    await demo.locator('#demo-poster').click();
    const samplePoster = path.join(OUT, 'b9-sample-keepsake-poster.png');
    await (await posterDownload).saveAs(samplePoster);
    await record('B9 示例纪念海报', 'pass', '示例海报 PNG 下载到本机（标 SAMPLE，仅存本设备，不上传）', [samplePoster]);

    await demo.locator('[data-demo-reset]').first().click();
    await demo.waitForFunction(() => (document.querySelector('.sidebar-progress strong')?.textContent || '') === '0');
    assert.equal(await demo.locator('[data-door].is-mine').count(), 0);
    await record('B10 重置示例', 'pass', 'Reset sample 恢复预置数据：我的示例笔记清空（0/3）', [await shot(demo, 'b10-demo-reset')]);

    assert.deepEqual(realApiCalls, [], `demo page must not call real calendar APIs: ${realApiCalls.join(', ')}`);
    await record('B11 示例与真实数据隔离（网络）', 'pass', '整个试玩过程仅调用 /api/demo/*，未产生任何真实用户数据或真实日历 API 调用', [await shot(demo, 'b11-final-board')]);

    assert.deepEqual(errors, [], `browser page errors: ${errors.join(' | ')}`);
  } catch (error) {
    record('运行中止 ABORT', 'fail', String((error && error.message) || error));
    process.exitCode = 1;
  }

  writeResults();
  updateReportBlock();
  const failed = steps.filter((step) => step.status === 'fail');
  console.log(`Demo playthrough: ${steps.filter((step) => step.status === 'pass').length} pass / ${failed.length} fail / ${steps.filter((step) => step.status === 'skip').length} skip — evidence in ${OUT}`);
  if (failed.length) process.exitCode = 1;
  if (id && ownerKey) { try { await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${ownerKey}` } }); } catch { /* best-effort cleanup of the playthrough calendar */ } }
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
