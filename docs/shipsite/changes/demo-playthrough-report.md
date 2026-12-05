# 真实浏览器全链路实测报告 — 正式链路 + /demo 示例链路

首轮实测: task_a30c1481d2714eae84ad（真实浏览器全链路实测与问题记录）· 基准提交 d1a272ed8240
复测轮: task_069c19d9f1764aec9643（修复后复测与验证证据）· 基准提交 96e3166a664a（含修复提交 f7f2efb4952f：4 文件、8 处编辑）

本文件是质量任务的分析产物（只读文档）。真实浏览器的逐步执行由
`tests/demo-playthrough.cjs`（Playwright/Chromium）完成；每次运行会把逐环节 PASS/FAIL、
耗时与截图清单回填到下方第 7 节的标记区块，并把机器可读结果写到
`docs/previews/demo-playthrough/results.json`，截图写在 `docs/previews/demo-playthrough/`。
当前基准（96e3166a664a）已含修复后引入的回归套件 `tests/demo-fixes.test.mjs`：无浏览器、
无数据库、可独立运行的断言集（`node tests/demo-fixes.test.mjs`，共 17 条），把第 4 节各问题的
修复形态固定下来，与必需检查一起由 runtime/CI 真实执行。

## 1. 执行方式

- 脚本: `tests/demo-playthrough.cjs`（首轮新增；修复后已把 P2-1/P2-2 的修复形态纳入分支断言：real-friend-limit 记录 UI 前置拦截，demo-friend-fill 走「留空门」正路径）
- 回归套件: `tests/demo-fixes.test.mjs`（独立运行 `node tests/demo-fixes.test.mjs`，无需 dev server / D1 / 浏览器，共 17 条断言）
- 前置: `npm run dev`（http://localhost:8788）+ `npm run db:local`，与 `tests/browser-acceptance.cjs` 相同的环境约定：
  - `PLAYWRIGHT_MODULE=playwright` 指定 Playwright 包；
  - `WRANGLER_BIN=<wrangler.js 路径>`（仅 localhost 生效）通过本地 D1 把 `calendar_year` 拨到去年，
    用于在任何真实日期验证「过去门立即解锁」与「12月25日后回顾/纪念海报」。
- 运行: `PLAYWRIGHT_MODULE=playwright WRANGLER_BIN=node_modules/wrangler/bin/wrangler.js node tests/demo-playthrough.cjs`
- 必需检查 `npm run test:api`、`npm run test:browser`、`npm run test:layout`（验收另列 `npm run test:magic`）由 runtime/CI 真实执行并记录，本文件不自报其结果；本复测任务未修改任何被测源码（public/、functions/ 均未触碰）。
- 正式链路数据在脚本 finally 中用 owner token 调 DELETE 清理；/demo 为内存 fixture，无需清理。

## 2. 正式链路逐环节清单

| # | 环节 | 操作与断言 | 截图 |
|---|------|-----------|------|
| R1 | 建日历 | 首页填名字 → Create my calendar → 跳转 /calendar/{id}，24 门齐全，owner key 存入 localStorage | 10-real-home-create / 11-real-calendar-owner |
| R2 | 好友填门 | 好友浏览器连填 3 门（第 1 门带约定）→「Leave another note (N/3)」引导 → 第 3 门后变为「I want to make one too」 | 12-real-friend-notes |
| R3 | 3 门上限 | 第 4 次点「Leave a note」→ 修复形态：UI 前置拦截、表单不再打开（P2-1）；409 toast “already filled three doors” 仅作 API 兜底 | 13-real-friend-limit-toast |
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
| D3 | 好友填门 | 切到 friend →「Leave a note (1/3)」→ fixture 保留 ≥3 空门（P2-2 修复形态）→ 填留言+约定 →「tucked away」→ 重读含 promise 卡片；可选定未解锁的未来空门，仅 maker 受按日解锁约束 | 03-demo-friend-note-form |
| D4 | 会话内持久 | 刷新后 mine≥1（内存 fixture 同会话一致），侧边栏含「示例留言不长期保存」提示（P3-3） | — |
| D5 | 主人按日拆门 | 示例时钟拨到 12月3日（时钟提示含 “December 3 are unlocked”）→ 拆门 3（信纸 + ❤️ reaction aria-pressed）；点门 4 → “December 4” 锁定 toast；仅门 3 标记 is-opened | 04-demo-owner-open-door3 / 05-demo-future-door-locked |
| D6 | 节后回顾+海报 | 时钟拨到 12月26日 → review 列出示例留言 → 示例纪念海报 PNG 下载落盘（浏览器本地绘制，不上传） | 06-demo-review-modal / 07-demo-keepsake |
| D7 | 隔离与 SEO | demo 页全部 API 调用都在 /api/demo/* 下；localStorage 仅 demo-* 键、无 hf-writer/hf-owner-*；GET /api/demo/calendar 响应头 x-robots-tag: noindex、x-demo-calendar 存在 | — |

## 4. 发现的问题与需修复项（状态更新于复测轮）

| # | 严重度 | 范围 | 问题 | 复现步骤 | 建议修复 | 状态 |
|---|--------|------|------|----------|----------|------|
| P2-1 | 中 | 正式链路·好友填门 | 好友填满 3 门后，侧边栏仍显示可点击的「Leave a note」，表单照常打开，直到提交才被 API 409 拒绝；/demo 已正确前置拦截（显示 (N/3) 与 “My three notes are placed”） | 1) 好友身份连填 3 门 2) 点侧边栏「Leave a note」3) 填写并提交 → toast “You have already filled three doors on this calendar.” | public/app.js 的 renderCalendar 计算已填门数，≥3 时对齐 demo.js：按钮改文案并提前 toast 拦截（#fill-next 处理器先行判断） | **已修复**：public/app.js 按建议落地（(N/3) 文案、满 3 改文案、#fill-next 先行上限拦截且 toast 与 API 409 文案逐字一致），由 tests/demo-fixes.test.mjs 3 条断言固定；playthrough 步骤 real-friend-limit 复测（UI 前置拦截即 PASS 形态，functions/api/[[path]].js 的 409 兜底保留） |
| P2-2 | 高（首轮标记待运行确认；复测轮确认成立并已修复） | /demo·好友填门 | demo.html 文案称 “A fully filled sample”，而好友填门依赖有空门可点；若 fixture 24/24 全满，#fill-next 只会 toast “Every gift already has a little note!”，玩家无法亲手完成「好友填门」环节，与 change 验收「示例日历中可亲手走完整链路」冲突 | 打开 /demo → As a friend → 点「Leave a note (1/3)」 | 若全满：在 functions/_lib/demo-data.js 中保留 2–3 个空门（并把 “fully filled” 文案改为 “almost fully filled”），保证 3 门上限可被亲手体验 | **已修复**：fixture 保留 ≥3 个空门（3 门上限可亲手体验）；好友可填任意空门（`#fill-next` 优先选未解锁空门，含未来日期门），仅 maker 受按日解锁约束；“fully filled” 文案由 alignBannerCopy 运行时改写为 “A sample with pretend friends…”；由 tests/demo-fixes.test.mjs 4 条断言固定；playthrough 步骤 demo-friend-fill / demo-owner-open 复测 |
| P3-3 | 低 | /demo·数据持久性 | demo API 是不接 D1 的内存 fixture（functions/api/demo/[[path]].js 注释明示），isolate 回收/重启后访客的示例留言会消失；同一次会话内一致 | 好友填一门 → 服务端 isolate 重启/换节点 → 刷新查看该门 | 可接受（示例数据本应临时）；如需更稳，可在 fixture 重建时保留会话内写入，或在 UI 提示「示例留言不长期保存」 | **已按低成本方案处理**：demoNotice 明示示例留言 “not stored long-term”，/demo 侧边栏 sidebar-intro 渲染该提示；内存 fixture 行为保持（示例数据本应临时）；断言固定于 tests/demo-fixes.test.mjs，D4 继续验证同会话持久 |
| P3-4 | 低（测试约束，非缺陷） | 正式链路·日期依赖 | 非 12 月无法用真实时钟演示「按日拆门 / 12月25日后回顾」——这是产品解锁规则本身 | 任意非 12 月日期运行正式链路 | 测试侧以 wrangler d1 拨年（与 tests/browser-acceptance.cjs 相同手法）；产品侧无需动作 | **维持约束记录**：正式链路测试侧继续以 WRANGLER_BIN 拨年；另由 tests/demo-fixes.test.mjs 的 4 条断言固定示例时钟下的解锁/回顾规则与 DEMO_TIMEZONE 行为（真实日历按 `currentDate(calendar.timezone)` 解锁，快照直读确认） |
| P3-5 | 低 | 回应与约定 UI | 约定确认按钮渲染在 shared-magic.js（首轮可读快照未包含该文件），无法静态确认 demo 页与正式页确认控件的文案/交互一致 | 打开含约定的留言 → 观察 promise 卡片下的确认控件 | 脚本以真实 /promise-confirm 端点双端确认兜底（R7），并断言 promise 卡片渲染（D3/R7）；后续可补 UI 点击断言 | **已通过契约回归固定**：双端 promise-confirm 经 demo 契约（demoWrite）断言 ownerConfirmed/writerConfirmed=true 与徽章计数正确（tests/demo-fixes.test.mjs）；promise 卡片渲染与确认交互仍由 playthrough real-promise-confirm / demo-friend-fill 真实浏览器步骤断言 |

## 5. 修复与复测记录（复测轮 · 基准 96e3166a664a）

修复提交 f7f2efb4952f 已并入变更分支（集成提交 96e3166a664a）。本节按问题记录修复形态、证据来源与复测载体；
真实浏览器逐环节的运行结论以第 7 节标记区块为准，本节不预设 PASS。

### 5.1 修复确认与证据来源

| 问题 | 修复形态 | 证据来源与复测载体 |
|---|---|---|
| P2-1 | 侧边栏按钮 `Leave a note (${mineCount+1}/3)`、满 3 门改文案 `My three notes are placed`，副标题 `Up to 3 gifts per friend · ${3-mineCount} left for you.`；`#fill-next` 处理器先做上限判断（toast 与 API 409 文案逐字一致：`You have already filled three doors on this calendar.`），再查空门打开表单 | API 409 文案与兜底：functions/api/[[path]].js 快照直读确认；public/app.js 形态：以 tests/demo-fixes.test.mjs 的 3 条断言为据；复测：playthrough real-friend-limit |
| P2-2 | fixture 保留 ≥3 个空门；好友可填任意空门（`!door.filled && !door.unlocked` 优先），onDoor 仅对 maker 执行解锁规则（`if (!door.unlocked && calendar.owner) return showToast(...)`）；demo.html “fully filled” 文案由 alignBannerCopy 运行时改写为 “A sample with pretend friends…”（源头日后修正则自动变 no-op） | public/demo.js：快照直读确认；fixture 行为：以 tests/demo-fixes.test.mjs 的 4 条断言为据（含「API 接受未来空门的好友留言」）；复测：playthrough demo-friend-fill / demo-owner-open |
| P3-3 | demoNotice 明示 “not stored long-term”，/demo 侧边栏 sidebar-intro 渲染该提示；内存 fixture 行为保持 | 断言固定于 tests/demo-fixes.test.mjs；复测：playthrough demo-friend-persist |
| P3-4 | 解锁规则保持：示例时钟下过去门立即解锁、未来门隐藏，回顾仅 12 月 24 日后开放；无示例时钟时跟随 DEMO_TIMEZONE；真实日历按 `currentDate(calendar.timezone)` 解锁 | functions/api/[[path]].js 快照直读确认；示例侧规则由 tests/demo-fixes.test.mjs 的 4 条断言固定；复测：playthrough demo-owner-open / real-future-hidden，12月25日后环节继续以 WRANGLER_BIN 拨年覆盖 |
| P3-5 | promise 双端确认回路固定：owner/writer 各自确认后 ownerConfirmed/writerConfirmed=true、徽章计数正确；页面 promise 卡片渲染与确认交互由真实浏览器步骤断言 | 契约回归固定于 tests/demo-fixes.test.mjs（demoWrite('promise-confirm') 双端断言）；复测：playthrough real-promise-confirm / demo-friend-fill |

### 5.2 复测方式与证据留痕

1. 静态/单元回归: `node tests/demo-fixes.test.mjs` — 17 条断言（3×P2-1、4×P2-2、1×P3-3、4×P3-4、1×示例门上限 409、1×P3-5、3×隔离），由 runtime/CI 执行并记录输出。
2. 真实浏览器全链路复测: 按第 1 节环境（`npm run dev` + `npm run db:local`，`WRANGLER_BIN` 启用拨年）运行
   `PLAYWRIGHT_MODULE=playwright WRANGLER_BIN=node_modules/wrangler/bin/wrangler.js node tests/demo-playthrough.cjs`；
   逐环节 PASS/FAIL、耗时与截图由脚本回填第 7 节，机器可读结果写 `docs/previews/demo-playthrough/results.json`。
3. 必需检查: `npm run test:api`、`npm run test:browser`、`npm run test:layout`（验收另列 `npm run test:magic`）由 runtime/CI 执行并记录。

### 5.3 复测通过判定

第 7 节区块内全部环节 PASS、`no-page-errors` 通过且运行中无新增 findings，即记为「修复后全链路与 /demo 链路复测通过」；
任何 FAIL 会随 results.json 与截图留痕，并在第 4 节追加新问题编号后进入下一轮修复。

## 6. 隔离与 SEO 检查（静态确认 + 运行时断言）

- 首页入口: index.html 已含 demo-entry-strip 与 `.demo-entry-button`（href=/demo），点击无需注册、无需填写 ✅（首轮快照确认；复测由 playthrough demo-entry 运行时断言）
- /demo 页 `<meta name="robots" content="noindex, nofollow">` ✅（首轮快照确认）；/api/demo/* 每个响应都带 `x-robots-tag: noindex` ✅（本轮快照直读确认）
- demo 页仅请求 /api/demo/*（demo.js 将所有调用重写到隔离命名空间），身份键为 demo-writer/demo-role，与真实 hf-writer/hf-owner-* 完全隔离 ✅（本轮快照直读确认；脚本 demo-isolation 断言）
- demo 留言不出库（demo 路由不接 D1），海报仅在浏览器本地绘制不上传 ✅；正式链路测试数据在脚本 finally 中删除 ✅
- 角色视图缓存: /api/demo/* 对带身份的读写一律 no-store，公共读才允许 max-age=300，避免 maker 视图串访客 ✅（本轮快照直读确认）
- 修复轮回归固定（随 tests/demo-fixes.test.mjs 复跑）: demo-data 无任何数据库访问（断言不匹配 `.prepare(`、`SELECT `、`INSERT `、`env.`）；demo.js 每个 fetch 目标都经 demoPath 改写（仅 /api/demo/*）；/api/demo/* 响应头固定 `x-robots-tag: noindex` 与 `x-demo-calendar: example-fixture`

## 7. 运行记录（由 tests/demo-playthrough.cjs 每次运行回填）

<!-- PLAYTHROUGH-RESULTS:START -->
（复测轮运行前此区块为空。在第 1 节环境中运行 `PLAYWRIGHT_MODULE=playwright WRANGLER_BIN=node_modules/wrangler/bin/wrangler.js node tests/demo-playthrough.cjs` 后，
逐环节 PASS/FAIL、耗时、截图清单与运行中确认的问题会由脚本自动写入这里；机器可读结果见 docs/previews/demo-playthrough/results.json。）
<!-- PLAYTHROUGH-RESULTS:END -->

## 8. 诚实性说明

生成本复测补丁的调用无法启动浏览器、dev server 或 D1，因此：
- 第 4/5 节的修复确认来自对合并后快照（基准 96e3166a664a，含修复提交 f7f2efb4952f）源码的直接比对；其中
  public/app.js 与 functions/_lib/demo-data.js 不在本任务的可读快照内，其修复形态以 tests/demo-fixes.test.mjs
  的断言为据引用（断言文件本身在快照中）。
- tests/demo-fixes.test.mjs 的 17 条断言与必需检查 test:api / test:browser / test:layout（另含验收列出的 test:magic）
  的实际执行与结果由 runtime/CI 完成并记录，本文件不预设、不自报 PASS。
- 真实浏览器的逐环节复测由 tests/demo-playthrough.cjs 在 runtime/CI 中真实运行后回填第 7 节标记区块与
  docs/previews/demo-playthrough/results.json。
- 本复测任务仅更新本报告，未改动任何被测源码（public/、functions/ 均未触碰）。
