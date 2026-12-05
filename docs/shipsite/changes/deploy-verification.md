# 上线校验与首页入口生产验证记录

任务: task_3376c65543274853900b（上线校验与首页入口生产验证）· 基准提交 124f5b281cd4

本文档是该上线验证任务的分析与核对产物（只读记录）。部署、必需检查（`npm run test:release`、`npm run build`）与真实浏览器的生产验证均由 runtime/CI 执行并记录，本文件不预设、不自报其 PASS 结果。

## 1. 部署前门禁（由 runtime/CI 真实执行）

| 检查 | 命令 | 作用 |
|---|---|---|
| release-guard | `npm run test:release` | 在临时夹具中运行 `scripts/check-deploy.mjs`：干净配置必须通过；`public/_seed.html` 与占位 D1 ID（全零）必须被拒绝 |
| build | `npm run build` | `wrangler pages functions build functions --outdir .wrangler/release`，验证 Pages Functions 可构建 |
| check-deploy | `node scripts/check-deploy.mjs`（`npm run deploy` 内置第一步） | 部署路径自身的守护，禁止绕过该 guard 直接发布 |

通过后按 DEPLOYMENT.md 的发布流程部署到 main：

```bash
npx wrangler d1 migrations apply DB --remote
git push origin main
npx wrangler pages deploy public --project-name holiday-friends-advent --branch main --commit-dirty=true
```

## 2. 部署前静态核验（基于基准快照 124f5b281cd4 直读）

| # | 核验项 | 结果 | 依据 |
|---|---|---|---|
| S1 | 首页含「试玩示例日历」入口 | ✅ 快照确认 | index.html 含 `demo-entry-strip` 区块与 `a.demo-entry-button`（href="/demo"），带「EXAMPLE · 示例」标识，说明文案明示 no sign-up、nothing real is created |
| S2 | /demo 页 noindex | ✅ 快照确认 | demo.html `<head>` 含 `<meta name="robots" content="noindex, nofollow">`，标题与 banner 均标注 example · 示例 |
| S3 | demo 与真实数据隔离 | ✅ 快照确认 | demo.html 仅加载 `/demo.js`；据 docs/shipsite/changes/demo-playthrough-report.md 第 6 节，demo 页所有请求经 demoPath 重写至 `/api/demo/*`，身份键为 demo-*，与 hf-writer/hf-owner-* 隔离；`/api/demo/*` 响应固定 `x-robots-tag: noindex` 与 `x-demo-calendar: example-fixture` |
| S4 | robots.txt 不受影响 | ✅ 快照确认 | robots.txt 仍为：`Allow: /` + `Disallow: /calendar/`、`Disallow: /c/` + Sitemap 指向 https://adventwithfriends.giving/sitemap.xml；未新增、未删除任何规则（/demo 不在 Disallow 中，索引排除由 S2 的 meta noindex 完成，与报告第 6 节约定一致） |
| S5 | sitemap.xml 不受影响 | ✅ 快照确认 | sitemap.xml 仅含首页、how-it-works、faq、about、pricing、privacy 六条；无 /demo 条目 |
| S6 | check-deploy 前置条件满足 | ✅ 快照确认 | wrangler.toml D1 ID 为 `9b86df2d-…`（非全零占位）；仓库文件索引中无 `public/_seed.html` |

## 3. 部署后生产验证清单（真实浏览器逐环节，由 runtime 执行并回填）

生产域名：https://adventwithfriends.giving（Pages 项目 `holiday-friends-advent`，见 DEPLOYMENT.md）。

### 3.1 首页入口

| # | 验证项 | 方法与判定 |
|---|---|---|
| V1 | 入口可见可点击 | 真实浏览器打开首页，断言 `a.demo-entry-button` 存在于视口内、href 为 `/demo`、可点击 |
| V2 | 点击免注册直达 | 点击后 URL 变为 `/demo`，全程无注册/填写步骤，页面出现 example · 示例 banner |

### 3.2 /demo 链路（复用 demo-playthrough 的 /demo 环节）

| # | 验证项 | 判定 |
|---|---|---|
| V3 | 示例主人视图 | 默认 maker 视角、24 门齐全、示例时钟控件存在 |
| V4 | 好友填门（≤3 门） | 切 friend 视角 → Leave a note (1/3) → 留言+约定成功；fixture 保留 ≥3 空门，3 门上限可亲手体验 |
| V5 | 主人按日拆门 | 示例时钟拨至 12月3日：过去门立即解锁出信纸；点门 4 出锁定 toast，未来门保持隐藏 |
| V6 | 回应与约定 | 双端确认后 promise 卡片渲染、徽章计数正确 |
| V7 | 节后回顾+海报 | 时钟拨至 12月26日：review 列出示例留言，纪念海报 PNG 本地下载成功 |
| V8 | 无页面错误 | 全程无 console page errors，无新增 findings |

### 3.3 SEO 与隔离

| # | 验证项 | 方法与判定 |
|---|---|---|
| V9 | /demo noindex 生效 | `curl -sI https://adventwithfriends.giving/demo` 与页面 HTML 均含 noindex（meta robots；`/api/demo/*` 另有 `x-robots-tag: noindex`） |
| V10 | robots.txt 原样 | `curl -s https://adventwithfriends.giving/robots.txt` 与第 2 节 S4 快照逐字一致 |
| V11 | sitemap.xml 原样 | `curl -s https://adventwithfriends.giving/sitemap.xml` 不含 /demo，六条 URL 与快照一致 |
| V12 | 不产生真实用户数据 | 验证会话结束后确认 demo 交互未写入 D1（demo 路由为内存 fixture、不接 DB），localStorage 仅 demo-* 键 |

## 4. 运行结果回填区（由 runtime 执行后填写）

<!-- DEPLOY-VERIFICATION:START -->
（待 runtime 在生产环境执行第 1、3 节各项后回填：test:release / build 输出、部署 commit、V1–V12 逐项 PASS/FAIL 与证据链接。）
<!-- DEPLOY-VERIFICATION:END -->

## 5. 诚实性说明

- 本次生成补丁的调用无浏览器、无部署凭据、无法访问生产域名，因此第 1 节门禁与第 3 节生产验证的结果不由本文件声称；`test:release` 与 `build` 必须由 runtime/CI 真实执行并记录。
- 第 2 节结论全部来自基准快照 124f5b281cd4 所含文件的直接读取（index.html、demo.html、robots.txt、sitemap.xml、wrangler.toml、check-deploy.mjs、release-guard.mjs）。
- 第 3 节 /demo 链路细节引用 docs/shipsite/changes/demo-playthrough-report.md（其逐环节复测载体为 tests/demo-playthrough.cjs 与 tests/demo-fixes.test.mjs，由 runtime 执行）。
- 本任务仅新增本验证记录，未改动任何被测源码（public/、functions/、scripts/、tests/ 均未触碰）。