// tests/demo-fixes.test.mjs — 最小回归断言：docs/shipsite/changes/demo-playthrough-report.md
// 问题清单的逐项修复。F1=P1 回顾文案单复数（public/app.js）；F2=P2 示例门 DEC 角标
// （public/demo.js）；F3=报告第 8 节 B5 依赖：示例 fixture 保留未拆开的过去日笔记
// （functions/_lib/demo-data.js）；F4=限门 3 门；F5=约定保存与密封；F6=示例隔离与重置。
// 静态源码断言 + 内存 fixture 功能断言，无需服务器或 D1，直接运行：
//   node tests/demo-fixes.test.mjs
// 另设 TEST_URL（先 npm run dev，例如 TEST_URL=http://localhost:8788）时，追加真实 API 的
// 约定双侧确认 + 每人 3 门回归（报告 P4 的 API 级覆盖；点击级用例归属 browser-acceptance）。

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');

try {
  const appSource = read('../public/app.js');
  const demoSource = read('../public/demo.js');
  const boardSource = read('../public/gift-board.js');
  const demoHtml = read('../public/demo.html');

  // F1（P1）：侧栏回顾按钮与回顾弹窗副标题按数量单复数。
  const helper = appSource.match(/function pluralNotes\(count\) \{[\s\S]*?\n\}/);
  assert.ok(helper, 'P1: public/app.js 应定义 pluralNotes 文案助手');
  const pluralNotes = new Function(`${helper[0]}; return pluralNotes;`)();
  assert.equal(pluralNotes(0), 'no notes yet');
  assert.equal(pluralNotes(1), '1 note');
  assert.equal(pluralNotes(2), '2 notes');
  assert.equal(pluralNotes(12), '12 notes');
  assert.ok(appSource.includes('Read all ${pluralNotes(calendar.filledCount)}'), 'P1: 侧栏回顾按钮使用单复数文案');
  assert.ok(appSource.includes('${pluralNotes(notes.length)} saved from your friends this Christmas.'), 'P1: 回顾弹窗副标题使用单复数文案');
  assert.ok(!appSource.includes('Read all ${calendar.filledCount} notes'), 'P1: 「Read all 0 notes」已移除');
  assert.ok(!appSource.includes('${notes.length} notes, saved'), 'P1: 「1 notes, saved」已移除');

  // F2（P2）：示例门角标与真实日历一致（DEC + 数字）。
  const tag = '<span class="gift-tag"><small>DEC</small>${number}</span>';
  assert.ok(demoSource.includes(tag), 'P2: 示例门角标补 DEC 小字');
  const renderGift = new Function('premiumShellArt', 'escapeHTML',
    boardSource.split('function boutiqueCard(')[0] + '\nreturn renderGift;')(() => '', value => value);
  assert.ok(renderGift(1, {preview:true}).includes(tag.replace('${number}', '1')), 'P2: 24 门与示例均使用 DEC 角标');
  for (let day=1; day<=12; day++) {
    const markup = renderGift(day, {preview:true, short:true});
    assert.ok(markup.includes(`<span class="gift-tag">Dec ${day+12}</span>`));
    assert.ok(markup.includes(`data-preview-door="${day}"`));
  }
  assert.ok(!demoSource.includes('<span class="gift-tag">${number}</span>'), 'P2: 旧的纯数字角标已移除');

  // 隔离边界（回归护栏）：示例页 noindex，只调用 /api/demo/*。
  assert.ok(demoHtml.includes('noindex'), '隔离: 示例页保持 noindex');
  assert.ok(demoSource.includes('`/api/demo'), '隔离: 示例页只调用 /api/demo/*');
  assert.ok(!/fetch\(`\/api\/(?!demo)/.test(demoSource), '隔离: 示例页不存在指向真实 API 的 fetch');

  // F3–F6：demo 后端是无依赖的内存 fixture，可直接按 ESM 源码导入做功能断言。
  const { demoView, applyDemoAction } = await import('data:text/javascript;base64,' + Buffer.from(read('../functions/_lib/demo-data.js')).toString('base64'));

  applyDemoAction(['reset'], null);
  const view = demoView('');
  assert.ok(!/^[0-9a-f]{16}$/.test(view.id), '隔离: 示例 id 非 16 位十六进制，永不与真实日历 id 冲突');
  assert.equal(view.demo, true);
  for (const door of view.doors) assert.equal(door.unlocked, door.number <= 12, 'B3/B5: 过去门立即解锁、未来门（13–24）保持密封');
  assert.ok(view.doors.some((door) => door.filled && door.unlocked && !door.opened), 'B5: fixture 保留未拆开的过去日示例笔记，主人拆门环节可执行');
  assert.ok(view.doors.some((door) => !door.filled && door.unlocked), 'B4: 过去日保留可填的空门');
  const visitor = demoView('f'.repeat(32));
  assert.equal(visitor.myFilledCount, 0);
  assert.ok(visitor.doors.every((door) => !door.mine), '隔离: 预置笔记不属于访客身份');

  assert.equal(applyDemoAction(['open'], { door: 13 }).status, 409, 'B3: 未来门不可拆');
  assert.equal(applyDemoAction(['open'], { door: 9 }).status, 200, 'B5: 过去门（预置未拆）点击立即解锁');
  assert.equal(applyDemoAction(['reaction'], { noteId: 'demo-note-12', reaction: '❤️' }).status, 403, '拆门前回应被拒');
  assert.equal(applyDemoAction(['open'], { door: 12 }).status, 200);
  assert.equal(applyDemoAction(['reaction'], { noteId: 'demo-note-12', reaction: '❤️' }).status, 200);

  // F4（限门）：同一好友最多 3 门，第 4 门被拒。
  const friend = 'f'.repeat(32);
  const fill = (door, promise = '') => applyDemoAction(['notes'], { door, writerToken: friend, sticker: '⭐', body: 'Sample note', authorName: 'Friend', anonymous: false, promise, playlistUrl: '' });
  for (const door of [2, 4, 6]) assert.equal(fill(door).status, 200, `door ${door} 应可填`);
  assert.equal(fill(8).status, 409, '限门: 第 4 门被服务端拒绝');
  assert.equal(demoView(friend).myFilledCount, 3);

  // F5（约定保存）：主人拆门前不可确认；双侧确认收取 memory stamp；未来门约定保持密封。
  const other = 'o'.repeat(32);
  assert.equal(applyDemoAction(['notes'], { door: 10, writerToken: other, sticker: '🍪', body: 'Promise note', authorName: null, anonymous: true, promise: 'Sealed cocoa night', playlistUrl: '' }).status, 200);
  assert.equal(applyDemoAction(['promise-confirm'], { noteId: 'demo-note-10', role: 'owner' }).status, 409, '约定: 主人拆门前不可确认');
  assert.equal(applyDemoAction(['open'], { door: 10 }).status, 200);
  const ownerSide = applyDemoAction(['promise-confirm'], { noteId: 'demo-note-10', role: 'owner' });
  assert.equal(ownerSide.status, 200);
  assert.equal(ownerSide.body.ownerConfirmed, true);
  assert.equal(ownerSide.body.writerConfirmed, false);
  const writerSide = applyDemoAction(['promise-confirm'], { noteId: 'demo-note-10', role: 'writer' });
  assert.equal(writerSide.status, 200);
  assert.equal(writerSide.body.ownerConfirmed, true);
  assert.equal(writerSide.body.writerConfirmed, true);
  assert.equal(writerSide.body.collection.medals, 2, '约定: 预置 1 枚 + 本次 1 枚 memory stamp');
  assert.equal(applyDemoAction(['notes'], { door: 13, writerToken: other, sticker: '🎁', body: 'Future promise', authorName: null, anonymous: true, promise: 'Future cocoa', playlistUrl: '' }).status, 200);
  assert.equal(applyDemoAction(['promise-confirm'], { noteId: 'demo-note-13', role: 'owner' }).status, 409, '约定: 未来门的约定保持密封');

  // F6（隔离与重置）：reset 恢复预置数据，访客示例笔记清空。
  assert.equal(applyDemoAction(['reset'], null).status, 200);
  const after = demoView(friend);
  assert.equal(after.myFilledCount, 0, 'B10: 重置后访客示例笔记清空');
  assert.equal(after.doors.find((door) => door.number === 2).filled, false);
  assert.deepEqual(after.opened, [1, 2, 3, 4, 5, 6, 7, 8], 'B5 修复: 预置拆门停在 door 8，door 9/12 留待主人拆');

  // P4（API 级回归）：需要 TEST_URL 指向 npm run dev 的本地服务；点击级用例归属 browser-acceptance。
  const base = process.env.TEST_URL;
  if (base) {
    const { randomBytes } = await import('node:crypto');
    const secret = () => randomBytes(32).toString('hex');
    const ownerToken = secret(), writerToken = secret(), strangerToken = secret();
    const today = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map((part) => [part.type, part.value]));
    const year = Number(today.year) + (Number(today.month) === 12 && Number(today.day) >= 25 ? 1 : 0);
    const call = async (path, method = 'GET', data, bearer, writer, status = 200) => {
      const headers = { 'content-type': 'application/json' };
      if (bearer) headers.authorization = `Bearer ${bearer}`;
      if (writer) headers['x-writer-token'] = writer;
      const response = await fetch(`${base}/api/${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
      const body = await response.json();
      assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(body)}`);
      return body;
    };
    let calendarId = null;
    try {
      const created = await call('calendars', 'POST', { ownerName: 'Fix regression', theme: 'gingerbread', year, timezone: 'America/New_York', ownerToken: ownerToken });
      calendarId = created.id;
      const c = `calendars/${calendarId}`;
      const firstNote = await call(`${c}/notes`, 'POST', { door: 1, writerToken: writerToken, sticker: '⭐', body: 'A promise note', authorName: 'Writer', promise: 'Cocoa together' });
      await call(`${c}/notes`, 'POST', { door: 2, writerToken: writerToken, sticker: '🍪', body: 'Second note', authorName: 'Writer' });
      await call(`${c}/notes`, 'POST', { door: 3, writerToken: writerToken, sticker: '☕', body: 'Third note', authorName: 'Writer' });
      await call(`${c}/notes`, 'POST', { door: 4, writerToken: writerToken, sticker: '❤️', body: 'Fourth note', authorName: 'Writer' }, null, null, 409);
      await call(`${c}/notes`, 'POST', { door: 5, writerToken: ownerToken, sticker: '🎁', body: 'Owner note', authorName: 'Owner' }, ownerToken, null, 403);
      const door1 = (await call(`${c}`, 'GET', null, ownerToken)).doors.find((door) => door.number === 1);
      if (door1.unlocked) {
        await call(`${c}/promise-confirm`, 'POST', { noteId: firstNote.id, role: 'owner' }, ownerToken, null, 409);
        await call(`${c}/open`, 'POST', { door: 1 }, ownerToken);
        await call(`${c}/promise-confirm`, 'POST', { noteId: firstNote.id, role: 'owner' }, writerToken, null, 403);
        await call(`${c}/promise-confirm`, 'POST', { noteId: firstNote.id, role: 'writer' }, strangerToken, null, 403);
        const ownerConfirm = await call(`${c}/promise-confirm`, 'POST', { noteId: firstNote.id, role: 'owner' }, ownerToken);
        assert.equal(ownerConfirm.ownerConfirmed, true);
        assert.equal(ownerConfirm.writerConfirmed, false);
        const writerConfirm = await call(`${c}/promise-confirm`, 'POST', { noteId: firstNote.id, role: 'writer' }, null, writerToken);
        assert.equal(writerConfirm.ownerConfirmed, true);
        assert.equal(writerConfirm.writerConfirmed, true);
        assert.equal(writerConfirm.collection.medals, 1, '双侧确认后收取 1 枚 memory stamp');
      } else {
        console.log('SKIP: 真实 API 约定双侧确认需要 12 月 1–24 日窗口（door 1 尚未解锁）；限门与主人禁填已断言。');
      }
    } finally {
      if (calendarId) await call(`calendars/${calendarId}`, 'DELETE', null, ownerToken).catch(() => {});
    }
  } else {
    console.log('SKIP: 设 TEST_URL（npm run dev 之后）可追加真实 API 的约定双侧确认回归。');
  }

  console.log('PASS: demo 链路修复回归 — P1 回顾单复数、P2 DEC 角标、B5 未拆示例笔记、限门 3 门、约定双侧确认与密封、示例隔离与重置。');
} catch (error) {
  console.error('FAIL:', error && error.message ? error.message : error);
  process.exitCode = 1;
}
