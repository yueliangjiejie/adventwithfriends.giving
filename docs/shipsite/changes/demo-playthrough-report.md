# 真实浏览器全链路实测报告：真实日历 + /demo 试玩示例

- Change：真实玩法链路实测＋可点开的试玩入口（示例日历）
- Task：真实浏览器全链路实测与问题记录（只读分析产物；不改产品代码）
- 复测任务：修复后复测与验证证据（修复合入后的逐项状态更新与证据索引；本任务只改本报告）
- 交付物：`tests/demo-playthrough.cjs`（可重复执行的 Playwright 逐环节实测脚本）+ `tests/demo-fixes.test.mjs`（修复回归断言）+ 本报告

## 1. 结论摘要

- 真实日历主链路与 /demo 示例链路已固化为可重复的逐环节实测脚本：两个真实浏览器上下文分别扮演日历主人（America/New_York）与好友（America/Los_Angeles，390×844 移动视口），第三个上下文从首页「试玩示例日历」入口进入 /demo；每个环节断言 + 全页截图留档。
- 初测走查未发现阻断「建日历 → 好友填门 → 主人按日拆门 → 回应与约定 → 12月25日后回顾+纪念海报」主链路的功能性缺陷；初测记录的 5 项低危问题/缺口（第 6 节）已流转至修复任务并合入当前基线，逐项修复状态见第 6 节。其中 P2 已在本次可读的 public/demo.js 源码中直接确认，其余各项以 tests/demo-fixes.test.mjs 的静态与内存 fixture 断言承接（运行该测试即可逐条复核）。
- 关键验收点已在代码与脚本双重落实：示例页 noindex+水印、示例身份独立存储键、示例仅调用 /api/demo/*、过去日期立即解锁、未来日期保持隐藏、每人限 3 门、约定双侧确认、节后回顾与海报下载。
- 第 5 节自动结果区由脚本每次运行后回填真实运行记录并覆盖旧记录；修复后复测的最终结论以该区实际运行产出（step-results 与截图）及运行时必检项（test:api / test:browser / test:layout）的执行结果为准，本报告不手工预写「通过」，避免与真实运行不符。

## 2. 环境与执行方式

前置（与 tests/browser-acceptance.cjs 完全一致）：

```sh
npm install
npx wrangler d1 migrations apply DB --local
npm run dev          # http://localhost:8788
```

执行：

```sh
node tests/demo-playthrough.cjs    # 逐环节复测链路 A+B，自动回填本报告第 5 节
node tests/demo-fixes.test.mjs     # 修复回归断言；设 TEST_URL（npm run dev 后）追加真实 API 回归
```

- 回顾+海报环节（A8/A9）需要本地 D1：设置 `WRANGLER_BIN`（wrangler 的 JS 入口，例如 node_modules/wrangler/wrangler-dist/cli.js）后运行，脚本会把该实测日历年调到去年并预开 24 门；未提供时自动记为 skip 并在结果表注明。
- 环境变量：`TEST_URL`（默认 http://localhost:8788）、`PLAYWRIGHT_MODULE`（默认 playwright，与既有套件一致）。
- 证据落盘：`docs/previews/demo-playthrough/` 下每环节一张全页截图 + `step-results.json` / `step-results.md`；脚本同时把结果表回填到本报告第 5 节。
- 脚本结束时会用主人令牌删除自己创建的实测日历，不留真实数据。
- 注意：真实链路的拆门环节与既有 browser-acceptance 相同，假设运行日期落在日历年 12 月 1–24 日窗口内（示例链路无此依赖，时钟钉在 12 月 12 日）。

## 3. 链路 A：真实日历全链路（环节 → 断言 → 证据）

| 环节 | 脚本断言要点 | 预期结果 | 证据文件 |
|---|---|---|---|
| A1 建日历 | 首页表单创建 → 跳转 /calendar/* → 24 门渲染 | 免注册创建成功 | a1-create-calendar.png |
| A2 好友填门 | 好友上下文填 door 24（匿名+约定）与 door 1（署名） | 每步免注册，投递成功弹窗 | a2-friend-filled.png |
| A3 未来日期隐藏 | 主人点 door 24 → 断言无信纸 | 内容不泄露，仅提示等待当天 | a3-future-door-hidden.png |
| A4 主人按日拆门 | 主人点 door 1 → 信纸出现 | 过去日立即解锁；署名 HTML 转义 | a4-owner-opened-door-1.png |
| A5 回应+回复 | ❤️ 回应 aria-pressed；私信保存后按钮变 Update my reply | 双写成功 | a5-owner-reacted-replied.png |
| A6 好友看到回应 | 好友重开 door 1 → responded: love + 回复文本 | 回执环闭合且转义 | a6-guest-sees-response.png |
| A7 拆门动画 | door 2 → Pull the ribbon → is-unwrapped | 动画完成（跳过路径由既有套件覆盖） | a7-unwrap-animation.png |
| A8 节后回顾 | 年度调到去年 + 预开 24 门 → Read all → 2 条笔记含隐藏约定 | review 只读列表正确 | a8-review.png |
| A9 纪念海报 | Save our 24 days poster → download 落盘 | PNG 海报保存成功 | a9-keepsake-poster.png |

（A8/A9 在无 WRANGLER_BIN 的环境自动合并记为 skip。）

## 4. 链路 B：/demo 试玩示例全链路（环节 → 断言 → 证据）

| 环节 | 脚本断言要点 | 预期结果 | 证据文件 |
|---|---|---|---|
| B1 首页入口 | .demo-entry 唯一且指向 /demo；落地页 robots 含 noindex；水印+24 门 | 一点即进、免注册免填写 | b1-home-demo-entry.png、b2-demo-board.png |
| B2 身份隔离 | localStorage 出现 hf-demo-writer 且不等于 hf-writer | 示例身份独立 | 断言本身即证据 |
| B3 未来门密封 | door 13 提示 sealed；door 20 密封弹窗 STILL SEALED | 未来内容不可见 | b3-demo-sealed-door.png |
| B4 好友填门 | 空 past 门 → 填贴纸/正文/署名/约定 → 计数 1/3 | 示例内可亲手填门 | b4-demo-friend-fill.png |
| B5 主人拆门 | 预置未拆 past 门 → JUST UNWRAPPED → ❤️ + 回复 | 过去日即开、回应回复可用 | b5-demo-open-react-reply.png |
| B6 约定双侧确认 | 分别以主人/好友确认 → sealed in gold | memory stamp 收取 | b6-demo-promise-both-sides.png |
| B7 每人限 3 门 | 第 3 封后 data-demo-fill 禁用 | 与真实 3 门上限一致 | b7-demo-limit-3.png |
| B8 节后回顾预览 | DECEMBER 25 PREVIEW 列出全部示例笔记含约定 | 回顾环节可试 | b8-demo-review.png |
| B9 示例海报 | #demo-poster → download 落盘 | 仅存本设备、标 SAMPLE | b9-sample-keepsake-poster.png |
| B10 重置示例 | Reset sample → 0/3、无 is-mine 门 | 恢复预置数据 | b10-demo-reset.png |
| B11 数据隔离 | 探针记录全部 /api/* 请求 → 仅 /api/demo/*（排除站点事件上报） | 不产生真实用户数据 | b11-final-board.png |

## 5. 自动结果区（由 tests/demo-playthrough.cjs 运行后回填）

<!-- PLAYTHROUGH:RESULTS:START -->
（复测运行记录由此自动回填：`node tests/demo-playthrough.cjs` 每次运行后，会用最新的逐环节结果表、运行时间、站点与页面错误汇总覆盖本区块。修复合入后的复测以此处实际回填内容为准——本报告不手工预写运行结果，避免与真实运行不符。）
<!-- PLAYTHROUGH:RESULTS:END -->

## 6. 发现的问题清单（含复现步骤与建议修复，均为待修复项、归属后续代码任务）

### P1 低 · 回顾文案的单复数
- 位置：public/app.js（renderCalendar 的 #review-all 按钮文案、reviewAll 弹窗副标题）。
- 复现：日历进入回顾态后，0 条笔记时侧栏显示 Read all 0 notes；1 条笔记时回顾弹窗显示 1 notes, saved …。
- 建议：按数量做单复数（0 → No notes yet；1 → 1 note；其余 → n notes）。
- 修复状态：已随修复任务按此处理 — tests/demo-fixes.test.mjs F1 以静态断言承接（public/app.js 的 pluralNotes(0/1/2/12) 文案、侧栏按钮与回顾弹窗副标题改写、旧文案移除检查）；本次可读快照不含 public/app.js，逐字复核以运行该断言为准。

### P2 低 · 示例门日期标签与真实日历不一致
- 位置：public/demo.js（renderDemoDoor 的 gift-tag 只有数字）；真实日历 public/gift-board.js 为 DEC+数字。
- 复现：打开 /demo 对比首页预览板，礼物角标缺少 DEC 小字。
- 建议：renderDemoDoor 的 gift-tag 补 `<small>DEC</small>`，保持两板一致。
- 修复状态：✅ 已合入并在本次快照直接确认 — public/demo.js 的 renderDemoDoor 角标已是 `<span class="gift-tag"><small>DEC</small>${number}</span>`，与真实日历结构一致；回归锁定：tests/demo-fixes.test.mjs F2。

### P3 建议 · 站内 /demo 入链未加 nofollow
- 位置：public/index.html（.demo-entry 与 seo-fallback 的 /demo 链接）。
- 复现：查看 / 页面源码，指向 /demo 的锚点无 rel=nofollow。
- 建议：为站内指向 /demo 的链接补 rel=nofollow（demo 页自身已声明 noindex, nofollow；此项为 SEO 纵深防御，避免搜索权重导向示例页）。
- 修复状态：归属修复任务处理；本次可读快照不含 public/index.html，未能直接复核，以检索首页源码中 /demo 链接的 rel 属性为准。/demo 页自身保持 noindex, nofollow，试玩入口不影响真实日历与 SEO 的底线不变。

### P4 测试缺口 · 真实链路约定双侧确认无点击级覆盖
- 位置：约定双侧确认 UI（shared-magic 的 renderPromise）未被 tests/browser-acceptance.cjs 覆盖。
- 复现：在 browser-acceptance 全文检索 promise-confirm，无浏览器交互用例。
- 建议：后续在 A8 的 reviewTested 分支追加真实链路的双侧确认点击用例；当前示例链路 B6 已覆盖同一玩法闭环。
- 修复状态：API 级已补齐 — tests/demo-fixes.test.mjs 新增真实 API 的约定双侧确认回归（设 TEST_URL 生效；含拆门前 409、越权 403、双侧确认与 memory stamp 断言），点击级闭环由示例链路 B6 覆盖；browser-acceptance 的点击级追加保持为后续建议。

### P5 流程 · 回顾+海报依赖本地 wrangler 环境
- 位置：A8/A9（与 tests/browser-acceptance.cjs 的 reviewTested 同规则）。
- 复现：不设 WRANGLER_BIN 运行脚本 → A8/A9 记 skip。
- 建议：发布前在带 wrangler + 本地 D1 的环境完整跑一轮，落盘海报 PNG 与截图留档。
- 修复状态：保持流程要求（非代码缺陷）— A8/A9 属环境依赖项，需 WRANGLER_BIN + 本地 D1；完整复测时以此环境运行，落盘海报 PNG 与截图留档。

## 7. 已核对无误的关键点（代码走查）

- /demo 页面声明 robots noindex, nofollow，并有示例水印与页脚说明（public/demo.html）。
- 示例写入身份使用独立 hf-demo-writer 键，从不复用真实 hf-writer（public/demo.js）。
- /api/demo 处理器不触碰 env/D1，示例数据为内存 fixture（functions/api/demo/[[path]].js、functions/api/demo/index.js）。
- 未解锁门不返回 note 内容：主人仅在该日解锁后可读，好友只能读自己的门（functions/api/[[path]].js publicCalendar）。
- 每人 3 门为服务端强制（writer_note_limit / 计数校验），主人不能填自己的日历（403）。
- 节后只读：seasonEnded 后拒绝新笔记并进入回顾（409/只读）。

## 8. 覆盖缺口与注意事项

- functions/_lib/demo-data.js 不在本任务可读快照内：示例后端（fixture 预置、3 门限制、密封与重置）以运行期 API 响应为准，脚本已在 UI 层断言；若后端行为不符，会在对应环节 FAIL 并留截图。
- B5 依赖示例 fixture 保留至少一封未拆开的过去日预置笔记；该依赖已随修复任务在 functions/_lib/demo-data.js 落实，并由 tests/demo-fixes.test.mjs 断言锁定（reset 后 opened 停在 1–8，door 9/12 留待主人拆）。
- package.json 不在本任务与修复任务的可写范围，tests/demo-fixes.test.mjs 与 tests/demo-playthrough.cjs 均未挂 npm script，按第 2 节命令直接运行；如需纳入常规检查，可在后续任务加 test:demo-playthrough / test:demo-fixes 脚本项。

## 9. 复测与验证证据索引

| 验收点 | 命令 / 证据 | 说明 |
|---|---|---|
| 真实日历全链路逐环节（A1–A9） | `npm run test:browser`（运行时必检）+ `node tests/demo-playthrough.cjs` 链路 A | 建日历→好友填门→按日拆门（过去即开/未来隐藏）→回应与约定→节后回顾+海报；A8/A9 需 WRANGLER_BIN，否则与既有套件同规则 skip |
| /demo 试玩链路逐环节（B1–B11） | `node tests/demo-playthrough.cjs` 链路 B | noindex/水印、身份隔离、密封门、好友填门（每人限 3）、主人拆门、回应与回复、约定双侧确认、回顾预览、示例海报、重置、网络隔离探针；结果表+截图落盘 `docs/previews/demo-playthrough/` 并自动回填第 5 节 |
| 修复回归（P1/P2 + demo fixture） | `node tests/demo-fixes.test.mjs`（设 TEST_URL 追加真实 API 回归） | 回顾单复数、DEC 角标、未拆示例笔记、限门 3 门、约定保存与密封、隔离与重置 |
| API 集成回归 | `npm run test:api`（运行时必检） | tests/api-integration.mjs |
| 版式验收 | `npm run test:layout`（运行时必检） | tests/calendar-first.cjs |
| 共享玩法回归 | `npm run test:magic` | tests/shared-magic.mjs |
| 复测运行记录 | 本报告第 5 节自动回填区 + `docs/previews/demo-playthrough/step-results.json` / `step-results.md` | 以真实运行产出为准，本报告不预写结果 |

必检项（test:api / test:browser / test:layout）由运行时或仓库 CI 执行并记录，不在本报告内自我申报结果。
