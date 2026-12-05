# 统计装到正式站 — 安装与验收记录

变更 chg-analytics-e78a87bc，任务 task_fb28df85b7b34e2a974f（QA、远程迁移与正式发布）。
基线提交 4968663（分支 shipsite/change-chg-analytics-e78a87bc-v1）：安装代码已全部合入。本记录固化安装内容、run_qa_checks 覆盖点、发布步骤与发布后线上核验清单。

## 1. 安装内容（已在仓库）

- `lib/site-config.json` 的 `analyticsTags`：ga4 `G-TYTPMMS0HN`、clarity `zo7tyqetgq`、cloudflare `dd8b7d1fee004395a2c47698238023a4`、gtm `GTM-MTS89HXR`、plausible `{"src":"https://plausible.shipsolo.io/js/script.js","domain":"adventwithfriends.giving"}`。所有 id 只来自这份配置，后续更换 id 只改配置、不改代码。
- `public/analytics.js`：全站唯一加载器，由各页 `<script src="/analytics.js" defer>` 引入。仅当页面 origin 等于正式域名 `https://adventwithfriends.giving`（本项目静态 Pages 上等价于 NEXT_PUBLIC_BUILD_ENV=production 的判定）时执行；Pages 预览部署与本地 dev 不注入任何标签、不发任何事件。执行时读取 `siteConfig.analyticsTags`（镜像 `lib/site-config.json`），逐键按存在与否注入：
  - GA4：以普通代码完成 `dataLayer` 初始化、`gtag` 入栈函数、`gtag('js', new Date())`、`gtag('config', ga4)`，随后加载 `https://www.googletagmanager.com/gtag/js?id=<ga4>`；
  - Clarity：定义 `window.clarity` 队列函数，随后加载 `https://www.clarity.ms/tag/<clarity>`；
  - Google Tag Manager：向 `dataLayer` 推送 `gtm.start` 时间戳与 `gtm.js` 事件，随后加载 `https://www.googletagmanager.com/gtm.js?id=<gtm>`；
  - Cloudflare Web Analytics：加载 `https://static.cloudflareinsights.com/beacon.min.js`，`data-cf-beacon` 为 `{"token":"<cloudflare>"}`；
  - Plausible：加载配置给的 `plausible.src`，`data-domain` 取 `plausible.domain`。
  文件内除上述五个厂商端点与同源 `/api/_site/events` 外不出现任何地址。计划中的关键事件与 `page_view` 都经同一个 `window.siteEvent` 辅助在各自发生的时刻上报（fire-and-forget，失败静默），不采用页面加载时批量补发。
- `functions/_lib/site-events.js` 与 `functions/api/[[path]].js`：`POST /api/_site/events`（此前正式站 404）。校验 name ≤64 字符、path 以 `/` 开头且无换行、props ≤2048 字符 JSON、body ≤4096 字节；通过后写入 D1（`DB` 绑定）表 `shipsite_events` 一行：`id` 为 `evt_` 加 16 位十六进制、`occurred_at` 由服务端生成；无效载荷安全 4xx，异常不外抛。该路由在共享非 GET 限流之前处理，不占用日历写预算。
- `migrations/0006_shipsite_events.sql`：`shipsite_events` 表与 `name, occurred_at` 索引，均 IF NOT EXISTS，可重复执行。
- `public/_headers`：CSP 的 script-src、connect-src、img-src、frame-src 已放行 `www.googletagmanager.com`、`*.google-analytics.com`、`*.clarity.ms`、`static.cloudflareinsights.com`、`cloudflareinsights.com`、`plausible.shipsolo.io`。

## 2. run_qa_checks 数据行覆盖点

- events 路由：`POST /api/_site/events` 有效载荷答 2xx 并落库，`GET` 答 405，无效载荷答 400，正式站不再 404。
- 加载器读配置：`public/analytics.js` 读取 `siteConfig.analyticsTags`，五个键与 `lib/site-config.json` 一致；id 不来自环境变量，也不在页面或组件里硬编码。

## 3. 发布步骤（由发布流程执行并留痕）

1. 必跑检查：`npm run build`、`npm run test:api`、`npm run test:release`。
2. `npm run db:remote`（`wrangler d1 migrations apply DB --remote`）：把 0006 迁移应用到正式 D1 `holiday-friends-advent`（database_id `9b86df2d-740c-420b-9403-11540606b7d2`）。
3. `npm run deploy`：`scripts/check-deploy.mjs` 通过后 `wrangler pages deploy public --project-name holiday-friends-advent --branch main`，main 即生产分支。

## 4. 发布后线上核验清单（Shipsite 在发布后读取）

- `https://adventwithfriends.giving/` 首页网络面板应出现对以下地址的请求：
  - `https://www.googletagmanager.com/gtag/js?id=G-TYTPMMS0HN`
  - `https://www.clarity.ms/tag/zo7tyqetgq`
  - `https://www.googletagmanager.com/gtm.js?id=GTM-MTS89HXR`
  - `https://static.cloudflareinsights.com/beacon.min.js`（`data-cf-beacon` 含 token `dd8b7d1fee004395a2c47698238023a4`）
  - `https://plausible.shipsolo.io/js/script.js`（`data-domain` 为 `adventwithfriends.giving`）
  - `POST /api/_site/events`（`page_view`）应答 2xx，`shipsite_events` 表出现对应行。
- Pages 预览部署（非 main 的 `*.pages.dev`）与本地 dev：以上请求一律不出现。
- 迁移核验：`npm run db:remote` 完成后再次执行应显示无待应用迁移，`shipsite_events` 可查询。

## 5. 边界声明

- 本文件由补丁写入，只记录安装内容与验收方法；`db:remote`、`deploy`、QA 数据行与线上网络核验由发布流程实际运行并留痕，本补丁不声称其中任何一步已完成。
- 加载器生效的前提是各公开 HTML 页面已引入 `<script src="/analytics.js" defer>`；页面接线由上一任务分支完成，不在本次快照的可读文件范围内，最终以第 4 节线上核验为准。
- `lib/site-config.json` 是 id 的唯一记录处；因 Pages 只发布 `public/`，`public/analytics.js` 按文件内注释原样携带 `analyticsTags` 块，后续 id 变更需改配置并同步镜像块。
- GA / Clarity / GTM / Cloudflare / Plausible 各后台的真实数据需发布后观察，不属于本次代码验收范围。