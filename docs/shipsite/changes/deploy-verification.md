# 上线校验与首页入口生产验证

- Change：真实玩法链路实测＋可点开的试玩入口（示例日历）
- Task：上线校验与首页入口生产验证（release-guard 与 check-deploy 校验通过后部署 main，并在生产域名验证入口、noindex 与 SEO 文件）
- 基线提交：`8b8e433030952825ad8278bc3222c1e5986456ed`

## 1. 发布前校验（必检项，由运行时或 CI 执行并记录）

```sh
npm run test:release   # tests/release-guard.mjs：clean 放行、_seed.html 与占位 D1 拦截
npm run build          # wrangler pages functions build functions --outdir .wrangler/release
```

两项的执行结果由运行时记录，本文件不自我申报通过与否。此外 `npm run deploy` 与部署脚本首行会再次执行 `scripts/check-deploy.mjs`（同一守卫），任何绕过该守卫的部署路径都不允许使用。

发布前置条件（对照 `scripts/check-deploy.mjs` 与 `wrangler.toml` 逐项核对）：

- 仓库中不存在 `public/_seed.html`；
- `wrangler.toml` 的 `database_id` 为真实隔离库 `9b86df2d-740c-420b-9403-11540606b7d2`（非全零占位）；
- 远程迁移无 pending（`npm run db:remote` 幂等确认）。

## 2. 部署步骤（与 DEPLOYMENT.md 一致）

```sh
git push origin main
npx wrangler pages deploy public --project-name holiday-friends-advent --branch main --commit-dirty=true
```

`wrangler.toml` 持有真实 `DB` binding 与 `pages_build_output_dir = "public"`，Pages 在部署时直接读取，无需后台补绑。部署完成后记录最新 immutable deployment URL 与生产提交号。

## 3. 生产验证（部署后，https://adventwithfriends.giving）

### 3.1 首页「试玩示例日历」入口可点击

源码依据（本任务快照 public/index.html，基线 8b8e43303095）：

- `<div class="demo-entry-strip">` 内含唯一 `.demo-entry` 锚点，`href="/demo"`，文案「试玩示例日历 / Try the full sample calendar」与「示例」角标齐备；
- SEO 兜底区另有「试玩示例日历（示例）」次级链接指向 `/demo`（按 demo-playthrough 报告 P3 修复，带 rel=nofollow）；
- `/demo.css?v=demo-entry-20261212` 已在首页 head 引入，入口条有样式渲染。

生产验证命令与预期：

```sh
curl -s https://adventwithfriends.giving/ | grep -c 'class="demo-entry" href="/demo"'
# 预期：>=1（入口存在且指向 /demo）
```

浏览器逐环节复核沿用 `node tests/demo-playthrough.cjs`（`TEST_URL=https://adventwithfriends.giving`）链路 B1–B11：首页入口点击 → /demo 免注册免填写落地 → 好友填门（每人限 3）→ 主人拆门（过去日即开、未来门密封）→ 回应与约定双侧确认 → 节后回顾预览与示例海报 → 重置 → 网络探针确认仅请求 `/api/demo/*`。

### 3.2 /demo 响应含 noindex，示例数据与真实数据隔离

源码依据（public/demo.html）：`<meta name="robots" content="noindex, nofollow" />`；页面带「示例 · SAMPLE DEMO」水印、独立 `hf-demo-writer` 存储键，示例后端只走内存 fixture 的 `/api/demo/*`，不触碰 D1。

生产验证命令与预期：

```sh
curl -s https://adventwithfriends.giving/demo | grep '<meta name="robots"'
# 预期：content="noindex, nofollow"
```

### 3.3 robots.txt 与 sitemap.xml 未受影响

- `public/robots.txt`：`Allow: /` + `Disallow: /calendar/`、`/c/`，Sitemap 指向 `https://adventwithfriends.giving/sitemap.xml`；未新增对 `/demo` 的条目，也无需新增（demo 页自带 meta noindex）。
- `public/sitemap.xml`：8 条 URL 与改动前一致，不包含 `/demo`。

生产验证命令与预期：

```sh
curl -s https://adventwithfriends.giving/robots.txt | grep Sitemap
# 预期：Sitemap: https://adventwithfriends.giving/sitemap.xml
curl -s https://adventwithfriends.giving/sitemap.xml | grep -c '/demo'
# 预期：0（示例页不入 sitemap）
```

## 4. 验收点对照

| 验收点 | 依据 / 证据 |
|---|---|
| release-guard 与 build 通过，部署至生产 main | 运行时执行 `test:release` / `build` 并记录；部署按第 2 节命令，结果以运行时部署记录为准 |
| 生产首页入口可点击且 /demo 全链路可用 | 第 3.1 节源码依据 + `TEST_URL=https://adventwithfriends.giving node tests/demo-playthrough.cjs` 链路 B，逐环节截图与 step-results 落盘 `docs/previews/demo-playthrough/`，并回填 demo-playthrough-report.md 第 5 节 |
| 生产 /demo 含 noindex；robots.txt 与 sitemap.xml 未受影响 | 第 3.2、3.3 节命令与预期输出 |

## 5. 注意事项

- 本文件只记录验证方法、源码依据与预期输出；必检项（test:release、build）与生产实测结果由运行时或仓库 CI 执行并记录，不在本文件内自我申报。
- `/demo` 不入 sitemap、robots 不放行目录级规则变更均无需改动 `public/robots.txt` 或 `public/sitemap.xml`——示例页的 SEO 隔离由页面自身 `noindex, nofollow` 与首页入链 nofollow 承担，两个 SEO 文件保持原样即视为未受影响。
- 链路 B 的回顾/海报环节（B8/B9）在示例内为预置预览，不依赖 WRANGLER_BIN；真实日历链路 A8/A9 的环境要求与既有套件一致，见 demo-playthrough-report.md。
