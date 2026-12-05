# 真实浏览器全链路实测报告 — 正式链路 + /demo 示例链路

任务: task_a30c1481d2714eae84ad（真实浏览器全链路实测与问题记录）· 基准提交 d1a272ed8240

本文件是质量任务的分析产物（只读文档）。真实浏览器的逐步执行由随本任务新增的
`tests/demo-playthrough.cjs`（Playwright/Chromium）完成；每次运行会把逐环节 PASS/FAIL、
耗时与截图清单回填到下方第 6 节的标记区块，并把机器可读结果写到
`docs/previews/demo-playthrough/results.json`，截图写在 `docs/previews/demo-playthrough/`。

## 1. 执行方式

- 脚本: `tests/demo-playthrough.cjs`（新增）
- 前置: `npm run dev`（http://localhost:8788）+ `npm run db:local`，与 `tests/browser-acceptance.cjs` 相同的环境约定：
  - `PLAYWRIGHT_MODULE=playwright` 指定 Playwright 包；
  - `WRANGLER_BIN=<wrangler.js 路径>`（仅 localhost 生效）通过本地 D1 把 `calendar_year` 拨到去年，
    用于在任何真实日期验证「过去门立即解锁」与「12月25日后回顾/纪念海报」。
- 运行: `PLAYWRIGHT_MODULE=playwright WRANGLER_BIN=node_modules/wrangler/bin/wrangler.js node tests/demo-playthrough.cjs`
- 必需检查 `npm run test:browser`（tests/browser-acceptance.cjs）继续由既有脚本承担；本任务未修改任何被测源码。
- 正式链路数据在脚本 finally 中用 owner token 调 DELETE 清理；/demo 为内存 fixture，无需清理。

## 2. 正式链路逐环节清单

| # | 环节 | 操作与断言 | 截图 |
|---|------|-----------|------|
| R1 | 建日历 | 首页填名字 → Create my calendar → 跳转 /calendar/{id}，24 门齐全，owner key 存入 localStorage | 10-real-home-create / 11-real-calendar-owner |
| R2 | 好友填门 | 好友浏览器连填 3 门（第 1 门带约定）→「Leave another note (N/3)」引导 → 第 3 门后变为「I want to make one too」 | 12-real-friend-notes |
| R3 | 3 门上限 | 第 4 次点「Leave a note」→ 记录 UI 是否前置拦截（问题 P2-1）；若表单仍打开，提交后必须出现 409 toast “already filled three doors” | 13-real-friend-limit-toast |
| R4 | 未来门隐藏 | 主人点击已填但未解锁的门 → toast “opens on December N”，且没有任何门被标记已拆（非 12 月运行时自然成立；否则自动跳过，由 /demo 示例时钟覆盖该规则） | 14-real-future-door-locked |
| R5 | 按日拆门（过去门立即解锁） | D1 拨年到去年后全部门按「过去」处理 → 主人点开第一个已填门 → 信纸出现 → 主人回 ❤️ Love（aria-pressed=true） | 15-real-owner-opened-letter |
| R6 | 好友回应可见 | 好友重开自己的门 → “responded: love” | 16-real-friend-reaction |
| R7 | 回应与约定 | owner（Bearer）/writer（x-writer-token）双方经真实 /promise-confirm 端点确认 → ownerConfirmed/writerConfirmed=true，collection.medals=1；页面断言 promise 卡片渲染 | 17-real-promise-stamps |
| R8 | 12月25日后回顾 | 拨年后打开 review → 3 条留言齐全 | 18-real-review-all |
| R9 | 纪念海报 | 「Save our 24 days poster」触发真实 PNG 下载并落盘校验 | 19-real-keepsake-poster |

## 3. /demo 示例链路逐环节清单

| # | 环节 | 操作与断言 | 截图 |
|---|------|-----------|------|
| D1 | 首页入口 | `.demo-entry-button` href=/demo，点击免注册直达 /demo，banner 含「示例」，meta robots=noindex | 01-home-entry |
| D2 | 示例主人视图 | 默认以「As Mia, the maker」进入（aria-pressed=true），24 门齐全，示例时钟控件存在 | 02-demo-landing-owner |
| D3 | 好友填门 | 切到 friend →「Leave a note (1/3)」→ 填留言+约定 →「tucked away」→ 重读含 promise 卡片；若 fixture 无空门则记录问题 P2-2 | 03-demo-friend-note-form |
| D4 | 会话内持久 | 刷新后 mine≥1（内存 fixture 同会话一致） | — |
| D5 | 主人按日拆门 | 示例时钟拨到 12月3日（时钟提示含 “December 3 are unlocked”）→ 拆门 3（信纸 + ❤️ reaction aria-pressed）；点门 4 → “December 4” 锁定 toast；仅门 3 标记 is-opened | 04-demo-owner-open-door3 / 05-demo-future-door-locked |
| D6 | 节后回顾+海报 | 时钟拨到 12月26日 → review 列出示例留言 → 示例纪念海报 PNG 下载落盘（浏览器本地绘制，不上传） | 06-demo-review-modal / 07-demo-keepsake |
| D7 | 隔离与 SEO | demo 页全部 API 调用都在 /api/demo/* 下；localStorage 仅 demo-* 键、无 hf-writer/hf-owner-*；GET /api/demo/calendar 响应头 x-robots-tag: noindex、x-demo-calendar 存在 | — |

## 4. 发现的问题与需修复项

| # | 严重度 | 范围 | 问题 | 复现步骤 | 建议修复 | 状态 |
|---|--------|------|------|----------|----------|------|
| P2-1 | 中 | 正式链路·好友填门 | 好友填满 3 门后，侧边栏仍显示可点击的「Leave a note」，表单照常打开，直到提交才被 API 409 拒绝；/demo 已正确前置拦截（显示 (N/3) 与 “My three notes are placed”） | 1) 好友身份连填 3 门 2) 点侧边栏「Leave a note」3) 填写并提交 → toast “You have already filled three doors on this calendar.” | public/app.js 的 renderCalendar 计算已填门数，≥3 时对齐 demo.js：按钮改文案并提前 toast 拦截（#fill-next 处理器先行判断） | 静态走查确认；tests/demo-playthrough.cjs 步骤 R3 自动复现/回归 |
| P2-2 | 待运行确认（若成立为高） | /demo·好友填门 | demo.html 文案称 “A fully filled sample”，而好友填门依赖有空门可点；若 fixture 24/24 全满，#fill-next 只会 toast “Every gift already has a little note!”，玩家无法亲手完成「好友填门」环节，与 change 验收「示例日历中可亲手走完整链路」冲突 | 打开 /demo → As a friend → 点「Leave a note (1/3)」 | 若全满：在 functions/_lib/demo-data.js 中保留 2–3 个空门（并把 “fully filled” 文案改为 “almost fully filled”），保证 3 门上限可被亲手体验 | tests/demo-playthrough.cjs 步骤 D3 已按两种 fixture 形态分支断言，运行后回填结论 |
| P3-3 | 低 | /demo·数据持久性 | demo API 是不接 D1 的内存 fixture（functions/api/demo/[[path]].js 注释明示），isolate 回收/重启后访客的示例留言会消失；同一次会话内一致 | 好友填一门 → 服务端 isolate 重启/换节点 → 刷新查看该门 | 可接受（示例数据本应临时）；如需更稳，可在 fixture 重建时保留会话内写入，或在 UI 提示「示例留言不长期保存」 | 步骤 D4 验证同会话持久 |
| P3-4 | 低（测试约束，非缺陷） | 正式链路·日期依赖 | 非 12 月无法用真实时钟演示「按日拆门 / 12月25日后回顾」——这是产品解锁规则本身 | 任意非 12 月日期运行正式链路 | 测试侧以 wrangler d1 拨年（与 tests/browser-acceptance.cjs 相同手法）；产品侧无需动作 | 已作为约束记录；脚本自动处理并记录 SKIPPED |
| P3-5 | 低 | 回应与约定 UI | 约定确认按钮渲染在 shared-magic.js（本任务可读快照未包含该文件），无法静态确认 demo 页与正式页确认控件的文案/交互一致 | 打开含约定的留言 → 观察 promise 卡片下的确认控件 | 脚本以真实 /promise-confirm 端点双端确认兜底（R7），并断言 promise 卡片渲染（D3/R7）；后续可补 UI 点击断言 | 部分运行时验证 |

## 5. 隔离与 SEO 检查（静态确认 + 运行时断言）

- 首页入口: index.html 已含 demo-entry-strip 与 `.demo-entry-button`（href=/demo），点击无需注册、无需填写 ✅（快照确认）
- /demo 页 `<meta name="robots" content="noindex, nofollow">` ✅（快照确认）；/api/demo/* 每个响应都带 `x-robots-tag: noindex` ✅
- demo 页仅请求 /api/demo/*（demo.js 将所有调用重写到隔离命名空间），身份键为 demo-writer/demo-role，与真实 hf-writer/hf-owner-* 完全隔离 ✅（脚本 D7 断言）
- demo 留言不出库（demo 路由不接 D1），海报仅在浏览器本地绘制不上传 ✅；正式链路测试数据在脚本 finally 中删除 ✅
- 角色视图缓存: /api/demo/* 对带身份的读写一律 no-store，公共读才允许 max-age=300，避免 maker 视图串访客 ✅（快照确认）

## 6. 运行记录（由 tests/demo-playthrough.cjs 每次运行回填）

<!-- PLAYTHROUGH-RESULTS:START -->
（首次运行前此区块为空。运行 `PLAYWRIGHT_MODULE=playwright WRANGLER_BIN=node_modules/wrangler/bin/wrangler.js node tests/demo-playthrough.cjs` 后，
逐环节 PASS/FAIL、耗时、截图清单与运行中确认的问题会写入这里。）
<!-- PLAYTHROUGH-RESULTS:END -->

## 7. 诚实性说明

生成本补丁的调用无法启动浏览器，因此：问题清单中标注「静态走查确认」的条目来自对仓库快照
（基准 d1a272ed8240）源码的直接比对；浏览器逐步执行、截图与最终 PASS 结论由
`tests/demo-playthrough.cjs` 在 runtime/CI 中真实运行后产生并回填第 6 节。
本文件不预设任何环节的通过结论。必需检查 `test:browser` 继续由既有 tests/browser-acceptance.cjs 承担，
本任务未改动任何被测源码（public/、functions/ 均未触碰）。
