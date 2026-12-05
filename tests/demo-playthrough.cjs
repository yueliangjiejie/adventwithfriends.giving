// Real-browser full-link playthrough for the production link and the /demo example link.
//
// Production link: create → friend notes (3-door cap) → maker daily unwrap (past doors unlock
// immediately, future doors stay hidden) → reactions & two-sided promise confirm → post-Dec-25
// review + keepsake poster download. The post-December phases need the local D1 calendar_year
// shift, exactly like tests/browser-acceptance.cjs, so they are enabled by WRANGLER_BIN on localhost.
// Demo link: home entry → /demo (noindex) → friend note → maker unwrap under the example clock
// → Dec 26 review + example keepsake download → isolation checks (/api/demo/* only, demo-* keys).
//
// Every step records PASS/FAIL + timing. Results go to docs/previews/demo-playthrough/results.json
// and are written back into the marked block of docs/shipsite/changes/demo-playthrough-report.md.
// Screenshots land in docs/previews/demo-playthrough/.

const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const base = process.env.TEST_URL || 'http://localhost:8788';
const shotDir = 'docs/previews/demo-playthrough';
const reportPath = 'docs/shipsite/changes/demo-playthrough-report.md';
const reviewTested = Boolean(process.env.WRANGLER_BIN && new URL(base).hostname === 'localhost');

fs.mkdirSync(shotDir, { recursive: true });

const steps = [];
const findings = [];
const screenshots = [];

async function step(name, description, body) {
  const entry = { step: name, description, status: 'RUNNING', ms: 0 };
  steps.push(entry);
  const started = Date.now();
  try {
    await body();
    entry.status = 'PASS';
    entry.ms = Date.now() - started;
    console.log(`PASS: ${name} — ${description}`);
  } catch (error) {
    entry.status = 'FAIL';
    entry.ms = Date.now() - started;
    entry.error = String((error && error.message) || error);
    console.error(`FAIL: ${name} — ${description}\n  ${entry.error}`);
    throw error;
  }
}

async function shot(page, name) {
  const file = `${shotDir}/${name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(file);
  return file;
}

function writeResults() {
  const payload = { stamp: new Date().toISOString(), base, reviewTested, steps, findings, screenshots };
  fs.writeFileSync(`${shotDir}/results.json`, JSON.stringify(payload, null, 2));
  const rows = steps.map((s) => {
    const note = s.error ? `错误: ${s.error}` : (s.note || s.description);
    return `| ${s.step} | ${s.status} | ${s.ms} | ${String(note).replace(/\|/g, '/').replace(/\n/g, ' ')} |`;
  }).join('\n');
  const lines = [
    `### 运行记录 ${payload.stamp}`,
    '',
    `- 目标: ${base} · 12月25日后环节(reviewTested): ${reviewTested}`,
    '',
    '| 环节 | 结果 | 耗时(ms) | 说明 |',
    '| --- | --- | --- | --- |',
    rows,
    '',
    `截图: ${screenshots.length ? screenshots.join(', ') : '无'}`,
    '',
    findings.length ? `运行中确认的问题:\n${findings.map((item) => `- ${item}`).join('\n')}` : '运行中未新增问题记录。',
  ];
  const block = `<!-- PLAYTHROUGH-RESULTS:START -->\n${lines.join('\n').trim()}\n<!-- PLAYTHROUGH-RESULTS:END -->`;
  let report = '';
  try { report = fs.readFileSync(reportPath, 'utf8'); } catch { report = ''; }
  if (!report) report = '# 真实浏览器全链路实测报告\n\n';
  if (report.includes('<!-- PLAYTHROUGH-RESULTS:START -->')) {
    report = report.replace(/<!-- PLAYTHROUGH-RESULTS:START -->[\s\S]*?<!-- PLAYTHROUGH-RESULTS:END -->/, block);
  } else {
    report = `${report.trimEnd()}\n\n${block}\n`;
  }
  fs.writeFileSync(reportPath, report);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ownerContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/New_York', reducedMotion: 'reduce' });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce' });
  const demoContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce' });
  const owner = await ownerContext.newPage();
  const guest = await guestContext.newPage();
  const demo = await demoContext.newPage();
  const pageErrors = [];
  for (const page of [owner, guest, demo]) {
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  }
  const demoApiCalls = [];
  demo.on('request', (request) => { const url = request.url(); if (url.includes('/api/')) demoApiCalls.push(url); });
  let id = null;
  let ownerKey = null;
  let fatal = null;

  try {
    // ---------- 正式链路 ----------
    await step('real-home-create', '首页一键建日历（免注册，owner 视图 24 门）', async () => {
      await owner.goto(base);
      await owner.waitForSelector('#owner-name');
      await shot(owner, '10-real-home-create');
      await owner.locator('#owner-name').fill('Playthrough check');
      await owner.locator('.create-cta').click();
      await owner.waitForURL('**/calendar/*');
      await owner.waitForSelector('.gift-board .door-grid');
      id = new URL(owner.url()).pathname.split('/').pop();
      ownerKey = await owner.evaluate((calendarId) => localStorage.getItem(`hf-owner-${calendarId}`), id);
      assert.ok(ownerKey && ownerKey.length >= 32, 'owner key saved');
      assert.equal(await owner.locator('[data-door]').count(), 24);
      await shot(owner, '11-real-calendar-owner');
    });

    const filledDoors = [];
    await step('real-friend-fill', '好友连填 3 门（第 1 门带约定，(N/3) 引导）', async () => {
      await guest.goto(owner.url());
      await guest.waitForSelector('.gift-board .door-grid');
      for (let i = 0; i < 3; i++) {
        await guest.locator('#fill-next').click();
        await guest.waitForSelector('#note-form');
        const heading = await guest.locator('#modal-content h2').textContent();
        const doorNumber = Number((heading.match(/Fill door (\d+)/) || [])[1]);
        assert.ok(doorNumber >= 1 && doorNumber <= 24, `note form picked door ${doorNumber}`);
        await guest.locator('#note-body').fill(`Friend note number ${i + 1} for the playthrough`);
        await guest.locator('#author-name').fill('Play friend');
        if (i === 0) {
          await guest.locator('.promise-details summary').click();
          await guest.locator('[name="promise"]').fill('Hot cocoa and a movie night');
        }
        await guest.locator('#modal-content').getByRole('button', { name: /^Leave it behind door/ }).click();
        await guest.waitForSelector(i < 2 ? '#modal-add-another' : '#modal-make-calendar');
        filledDoors.push(doorNumber);
        if (i < 2) await guest.locator('#modal-add-another').click();
        else await guest.locator('.modal-close').click();
      }
      assert.deepEqual(await guest.evaluate(() => calendar.doors.filter((door) => door.mine).map((door) => door.number)), filledDoors);
      await shot(guest, '12-real-friend-notes');
    });

    await step('real-friend-limit', '3 门上限：记录 UI 是否前置拦截（P2-1）；未拦截时 API 必须以 409 toast 拒绝', async () => {
      await guest.locator('#fill-next').click();
      const formAppeared = await guest.waitForSelector('#note-form', { timeout: 4000 }).then(() => true).catch(() => false);
      if (!formAppeared) {
        steps[steps.length - 1].note = 'UI 已前置拦截（P2-1 修复形态），无需走 409 路径。';
        return;
      }
      await guest.locator('#note-body').fill('A fourth note that must be rejected');
      await guest.locator('#author-name').fill('Play friend');
      await guest.locator('#modal-content').getByRole('button', { name: /^Leave it behind door/ }).click();
      await guest.waitForFunction(() => document.querySelector('.toast.visible') && document.querySelector('.toast.visible').textContent.includes('three doors'));
      findings.push('P2-1 复现：好友 3/3 后侧边栏「Leave a note」仍可打开表单，提交才收到 409 toast（/demo 已前置拦截）。');
      steps[steps.length - 1].note = 'P2-1 复现：表单照常打开，仅提交时 409 toast。';
      await guest.locator('.modal-close').click();
      await shot(guest, '13-real-friend-limit-toast');
    });

    await step('real-future-hidden', '未来门保持隐藏：主人点已填未解锁门 → “opens on December N” 且无门被拆', async () => {
      const lockedFilled = await owner.evaluate(() => (calendar.doors.find((door) => door.filled && !door.unlocked) || {}).number);
      if (!lockedFilled) {
        steps[steps.length - 1].note = '当前日期下没有未解锁的已填门（12月下旬运行），由 /demo 示例时钟步骤覆盖该规则。';
        return;
      }
      await owner.locator(`[data-door="${lockedFilled}"]`).click();
      await owner.waitForFunction(() => document.querySelector('.toast.visible') && /opens on December/.test(document.querySelector('.toast.visible').textContent));
      assert.equal(await owner.locator('.door-button.is-opened').count(), 0);
      await shot(owner, '14-real-future-door-locked');
    });

    if (reviewTested) {
      await step('real-shift-year', '本地 D1 将 calendar_year 拨到去年（等价「已过12月25日」）', () => {
        const year = new Date().getFullYear();
        execFileSync(process.execPath, [process.env.WRANGLER_BIN, 'd1', 'execute', 'DB', '--local', '--command', `UPDATE calendars SET calendar_year=${year - 1} WHERE id='${id}';`], { stdio: 'pipe' });
      });

      let realDoor = null;
      await step('real-owner-open', '过去门立即解锁：主人拆开已填门，信纸出现并回 ❤️ Love', async () => {
        await owner.reload();
        await owner.waitForSelector('.gift-board .door-grid');
        realDoor = await owner.evaluate(() => (calendar.doors.find((door) => door.filled) || {}).number);
        assert.ok(realDoor, '存在已填门');
        await owner.locator(`[data-door="${realDoor}"]`).click();
        await owner.waitForSelector('.letter-paper');
        await owner.getByRole('button', { name: 'Love', exact: true }).click();
        await owner.waitForFunction(() => document.querySelector('.reaction-row button[aria-pressed="true"]') !== null);
        await shot(owner, '15-real-owner-opened-letter');
        await owner.locator('.modal-close').click();
      });

      await step('real-friend-reaction', '好友重开自己的门，看到“responded: love”', async () => {
        await guest.reload();
        await guest.waitForSelector('.gift-board .door-grid');
        await guest.locator(`[data-door="${realDoor}"]`).click();
        await guest.waitForSelector('.reaction-row');
        assert.ok((await guest.locator('.reaction-row').textContent()).includes('responded: love'));
        await shot(guest, '16-real-friend-reaction');
        await guest.locator('.modal-close').click();
      });

      await step('real-promise-confirm', '回应与约定：owner/writer 双方经真实 promise-confirm 端点确认，medals=1', async () => {
        const target = await owner.evaluate(() => {
          const door = calendar.doors.find((door) => door.filled && door.note && door.note.promise);
          return door ? { noteId: door.note.id, door: door.number } : null;
        });
        assert.ok(target, '存在已拆开且带约定的留言');
        await owner.locator(`[data-door="${target.door}"]`).click();
        await owner.waitForSelector('.promise-card');
        await shot(owner, '17-real-promise-stamps');
        await owner.locator('.modal-close').click();
        const ownerResult = await owner.evaluate(async ({ calendarId, noteId, token }) => {
          const response = await fetch(`/api/calendars/${calendarId}/promise-confirm`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ role: 'owner', noteId }) });
          return { status: response.status, body: await response.json().catch(() => ({})) };
        }, { calendarId: id, noteId: target.noteId, token: ownerKey });
        assert.equal(ownerResult.status, 200);
        assert.equal(ownerResult.body.ownerConfirmed, true);
        const writerToken = await guest.evaluate(() => localStorage.getItem('hf-writer'));
        const writerResult = await guest.evaluate(async ({ calendarId, noteId, token }) => {
          const response = await fetch(`/api/calendars/${calendarId}/promise-confirm`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-writer-token': token }, body: JSON.stringify({ role: 'writer', noteId }) });
          return { status: response.status, body: await response.json().catch(() => ({})) };
        }, { calendarId: id, noteId: target.noteId, token: writerToken });
        assert.equal(writerResult.status, 200);
        assert.equal(writerResult.body.writerConfirmed, true);
        assert.equal(writerResult.body.collection.medals, 1);
      });

      await step('real-review', '12月25日后回顾：owner 打开 review，3 条留言齐全', async () => {
        await owner.reload();
        await owner.waitForSelector('#review-all');
        await owner.locator('#review-all').click();
        await owner.waitForSelector('.review-note');
        assert.equal(await owner.locator('.review-note').count(), 3);
        await shot(owner, '18-real-review-all');
        await owner.locator('.modal-close').click();
      });

      await step('real-poster', '纪念海报：真实 PNG 下载落盘', async () => {
        const downloaded = owner.waitForEvent('download');
        await owner.getByRole('button', { name: 'Save our 24 days poster' }).click();
        const download = await downloaded;
        const target = `${shotDir}/real-keepsake-poster.png`;
        await download.saveAs(target);
        screenshots.push(target);
        assert.ok(fs.statSync(target).size > 1000, 'poster PNG written');
        await shot(owner, '19-real-keepsake-poster');
      });
    } else {
      steps.push({ step: 'real-post-25', description: '回顾/海报/拆门细化未执行：设置 WRANGLER_BIN（localhost）以启用 D1 拨年，同 tests/browser-acceptance.cjs', status: 'SKIPPED', ms: 0 });
    }

    // ---------- /demo 示例链路 ----------
    await step('demo-entry', '首页「试玩示例日历」入口：免注册直达 /demo，页面 noindex', async () => {
      await demo.goto(base);
      await demo.waitForSelector('.demo-entry-button');
      assert.equal(await demo.locator('.demo-entry-button').getAttribute('href'), '/demo');
      await shot(demo, '01-home-entry');
      await demo.locator('.demo-entry-button').click();
      await demo.waitForURL('**/demo');
      await demo.waitForSelector('.demo-banner');
      assert.ok((await demo.locator('.demo-banner').textContent()).includes('示例'));
      assert.ok((await demo.locator('meta[name="robots"]').getAttribute('content')).includes('noindex'));
    });

    await step('demo-owner-view', '示例默认以「As Mia, the maker」打开，24 门与示例时钟齐全', async () => {
      await demo.waitForSelector('.demo-role-switch');
      assert.equal(await demo.locator('[data-role="owner"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await demo.locator('.door-button').count(), 24);
      await shot(demo, '02-demo-landing-owner');
    });

    let demoFormOpened = false;
    await step('demo-friend-fill', '示例好友填门（含约定），上限提示 (1/3)', async () => {
      await demo.locator('[data-role="friend"]').click();
      await demo.waitForSelector('#fill-next');
      assert.ok((await demo.locator('#fill-next').textContent()).includes('1/3'));
      await demo.locator('#fill-next').click();
      demoFormOpened = await demo.waitForSelector('#note-form', { timeout: 4000 }).then(() => true).catch(() => false);
      if (!demoFormOpened) {
        await demo.waitForFunction(() => document.querySelector('.toast.visible')).catch(() => {});
        const toast = await demo.locator('.toast.visible').textContent().catch(() => '');
        findings.push(`P2-2 运行确认：/demo fixture 没有为好友路径留下空门（fill-next toast: "${(toast || '').trim()}"），玩家无法亲手完成好友填门。`);
        steps[steps.length - 1].note = 'fixture 24 门全满，好友填门仅为 toast——见问题 P2-2。';
        await shot(demo, '03-demo-friend-no-empty-door');
        return;
      }
      await demo.locator('#note-body').fill('A demo note from a pretend friend');
      await demo.locator('#author-name').fill('Demo friend');
      await demo.locator('.promise-details summary').click();
      await demo.locator('[name="promise"]').fill('Demo cocoa night');
      await demo.locator('#modal-content').getByRole('button', { name: /^Leave it behind door/ }).click();
      await demo.waitForFunction(() => document.querySelector('#modal-content') && document.querySelector('#modal-content').textContent.includes('tucked away'));
      await shot(demo, '03-demo-friend-note-form');
      await demo.locator('#reread-my-note').click();
      await demo.waitForSelector('.letter-paper');
      assert.ok((await demo.locator('.promise-card').count()) >= 1, 'demo 留言中的约定卡片正常渲染');
      await demo.locator('.modal-close').click();
    });

    await step('demo-friend-persist', '同会话持久：刷新后示例留言仍归此浏览器（mine≥1）', async () => {
      if (!demoFormOpened) { steps[steps.length - 1].note = '跳过：未能写入示例留言（P2-2）。'; return; }
      await demo.reload();
      await demo.waitForSelector('.door-button');
      assert.ok((await demo.evaluate(() => calendar.doors.filter((door) => door.mine).length)) >= 1, 'demo note persisted');
    });

    await step('demo-owner-open', '示例时钟拨到 12月3日：拆门 3（信纸+❤️），门 4 保持隐藏', async () => {
      if (demoFormOpened) {
        await demo.locator('[data-role="owner"]').click();
        await demo.waitForSelector('.demo-role-switch');
      }
      const clockSet = demo.waitForResponse((response) => response.url().includes('/api/demo/') && response.url().includes('demoClock=3'));
      await demo.locator('#demo-clock').selectOption('3');
      await clockSet;
      await demo.waitForFunction(() => document.querySelector('.demo-clock-hint') && document.querySelector('.demo-clock-hint').textContent.includes('December 3 are unlocked'));
      await demo.locator('[data-door="3"]').click();
      await demo.waitForSelector('.letter-paper');
      const promiseOnDoor3 = await demo.evaluate(() => { const door = calendar.doors.find((item) => item.number === 3); return Boolean(door && door.note && door.note.promise); });
      steps[steps.length - 1].note = `门3示例留言的约定卡片: ${promiseOnDoor3 ? '渲染' : '该门无约定'}`;
      const love = demo.locator('.reaction-row button', { hasText: 'Love' });
      await love.click();
      await demo.waitForFunction(() => document.querySelector('.reaction-row button[aria-pressed="true"]') !== null);
      await shot(demo, '04-demo-owner-open-door3');
      await demo.locator('.modal-close').click();
      await demo.locator('[data-door="4"]').click();
      await demo.waitForFunction(() => document.querySelector('.toast.visible') && document.querySelector('.toast.visible').textContent.includes('December 4'));
      assert.equal(await demo.locator('.door-button.is-opened').count(), 1);
      await shot(demo, '05-demo-future-door-locked');
    });

    await step('demo-review', '示例时钟拨到 12月26日：回顾全部示例留言并保存纪念海报 PNG', async () => {
      const clockSet = demo.waitForResponse((response) => response.url().includes('/api/demo/') && response.url().includes('demoClock=26'));
      await demo.locator('#demo-clock').selectOption('26');
      await clockSet;
      await demo.waitForSelector('#review-all');
      await demo.locator('#review-all').click();
      await demo.waitForSelector('.review-note');
      assert.ok((await demo.locator('.review-note').count()) >= 1);
      await shot(demo, '06-demo-review-modal');
      await demo.locator('.modal-close').click();
      const downloaded = demo.waitForEvent('download');
      await demo.locator('#save-poster').click();
      const download = await downloaded;
      const target = `${shotDir}/demo-keepsake-poster.png`;
      await download.saveAs(target);
      screenshots.push(target);
      assert.ok(fs.statSync(target).size > 1000, 'demo poster PNG written');
      await shot(demo, '07-demo-keepsake');
    });

    await step('demo-isolation', '隔离与 SEO：仅 /api/demo/*、仅 demo-* 存储键、noindex 响应头', async () => {
      const violations = demoApiCalls.filter((url) => !/\/api\/demo\//.test(url));
      assert.deepEqual(violations, [], `demo 页面只允许调用 /api/demo/*，发现: ${violations.join(', ')}`);
      const keys = await demo.evaluate(() => Object.keys(localStorage));
      assert.ok(keys.includes('demo-writer'), 'demo writer identity under demo-* keys');
      assert.ok(!keys.some((key) => key === 'hf-writer' || key.startsWith('hf-owner-')), 'real app identity keys must not appear on /demo');
      const response = await demo.request.get(new URL('/api/demo/calendar', base).href);
      assert.equal(response.headers()['x-robots-tag'], 'noindex');
      assert.ok(Boolean(response.headers()['x-demo-calendar']));
    });

    await step('no-page-errors', '三个页面均无未捕获 JS 错误', async () => {
      assert.deepEqual(pageErrors, []);
    });
  } catch (error) {
    fatal = error;
  } finally {
    if (id && ownerKey) {
      try { await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${ownerKey}` } }); } catch { /* best-effort cleanup */ }
    }
    writeResults();
    await browser.close();
  }

  if (fatal) {
    console.error('demo-playthrough: run finished with FAIL steps; see docs/previews/demo-playthrough/results.json.');
    process.exit(1);
  }
  console.log(`PASS: demo playthrough — ${steps.filter((s) => s.status === 'PASS').length} steps passed, ${screenshots.length} screenshots in ${shotDir}. ${findings.length ? `Findings: ${findings.join(' | ')}` : 'No new findings.'}`);
})().catch((error) => { console.error(error); process.exit(1); });
