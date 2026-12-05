# site_events 发布记录（Shipsite site-event ledger）

任务：应用 D1 迁移并发布 site_events（task_1625197ace764b76984c）
基准提交：`62dcda1620a72ab10a94b2db2032be1015c15e8a`

## 背景

线上 `POST /api/_site/events` 此前返回 404：站点自身的事件采集没有部署到正式站，
访问和关键动作都没有被记录。代码侧已经就绪：

- 路由：`functions/api/_site/[[path]].js` —— 专用的采集入口，独立于日历 API 的
  catch-all，写入 `shipsite_events`（D1 绑定 `DB`），事件 id 由服务端生成
  （`evt_` + 16 位十六进制），字段为 `id / name / path / props / occurred_at`。
- 迁移：`migrations/0006_site_events.sql` —— 创建 `shipsite_events` 表，
  由 `wrangler.toml` 的 `migrations_dir = "migrations"` 管理。

本任务不含代码改动，只执行迁移、发布与验证，并把证据记录在本文件。

## 发布步骤（按 DEPLOYMENT.md 记录的发布工作流）

```bash
# 1. 把迁移 0006 应用到生产 D1（绑定 DB）
npm run db:remote

# 2. 发布函数与客户端到 main 分支；deploy 脚本会先跑 scripts/check-deploy.mjs 守卫
npm run deploy
#   等价于 DEPLOYMENT.md 的：
#   git push origin main
#   npx wrangler pages deploy public --project-name holiday-friends-advent --branch main --commit-dirty=true
```

注意事项（来自 DEPLOYMENT.md「Things that will bite you」）：

- 发布前恢复 `docs/previews/*.png`（约 20 MB 截图），避免慢速上行 `git push` 超时。
- 不要通过跳过 `scripts/check-deploy.mjs` 守卫的路径发布。
- 当前 Wrangler OAuth 没有 DNS 权限；本次发布不涉及 DNS 变更。

## 验证（迁移应用与发布之后逐项确认）

1. **迁移已应用**：`npx wrangler d1 migrations apply DB --remote` 报告无待应用迁移；
   对生产 D1 只读查询确认 `shipsite_events` 表存在，列与
   `migrations/0006_site_events.sql` 一致。
2. **在线路由非 404**：

   ```bash
   curl -i -X POST https://adventwithfriends.giving/api/_site/events \
     -H 'content-type: application/json' \
     -d '{"name":"page_view","path":"/","props":{"source":"release-check"}}'
   ```

   预期响应为 2xx（形如 `{"ok":true,"id":"evt_<16hex>"}`），而不是 404。
3. **数据落库**：对生产 D1 只读查询，按返回的 `id` 能查到刚插入的
   `page_view` 行；再执行一次清理性只读计数确认无重复插入。
4. **不影响日历 API**：`/api/calendars` 等原有路由行为不变（发布由 CI 与既有
   API 集成测试守护）。

## 验收对照

| 任务验收 | 状态 | 证据位置 |
|---|---|---|
| 应用迁移后生产 D1 包含 `shipsite_events` 表 | 由运行时执行 `npm run db:remote` 并记录 | 本文件「验证」第 1 项 |
| 发布后在线 `POST /api/_site/events` 响应为 2xx（非 404） | 由运行时发布并按第 2/3 项验证 | 本文件「验证」第 2、3 项 |
| 发布证据记录在 `docs/shipsite/changes/` 下 | 本文件即记录 | `docs/shipsite/changes/site-events-release.md` |

Shipsite 在发布完成后会回读线上首页，确认首页已加载 site_events（变更验收：
「The live home page loads site_events」）。首页在上报时机触发事件，不在页面加载
时批量上报；采集入口只写 `shipsite_events`，不触碰日历数据。

## 范围声明

本次补丁只新增本记录文件。`functions/api/_site/[[path]].js` 与
`migrations/0006_site_events.sql` 在基准提交中已存在，未做任何修改；迁移应用、
部署与线上验证由确定性运行时执行并回填结果，本文件不虚构已完成状态。
