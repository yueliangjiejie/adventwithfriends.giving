# 正式收款证据：live 结账与回调往返（live-payments-evidence）

任务：接线正式结账与回调处理（task_56ddc94d5c8b45efa2cb），基准提交 c2da4c9fc64b。

## 状态

- 代码接线：已完成。`functions/_lib/commerce.js` 支持 `WAFFO_ENVIRONMENT='live'`（生产）下的结账与回调；`functions/api/shop/[[path]].js` 为纯路由，无需变更。
- 必检 `paid-commerce`、`commerce`、`api-integration`：由发布流程实际执行并记录，本文件不代替其结果。
- 真实 Waffo 正式付款与退款回调往返：**待执行**。「证据 B」留空，部署后按下述步骤付款与退款各走一遍并回填；回填前不得宣称正式收款闭环验收完成。

## 开关修复与步骤 0 证据（2026-12-12）

- 根因：合并提交 `cf59ee4` 虽然把 `WAFFO_SALES_ENABLED` 设为 `true`、`WAFFO_ENVIRONMENT` 设为 `live`，但后续生产部署 `0adb24b6`、`dfd3ef3e` 缺少 `WAFFO_CREDENTIAL_ENVIRONMENT`，`shopReady()` 因此返回 false，线上表现为销售关闭。同一个合并提交的部署 `71168f28` 曾带上该变量并返回 `salesOpen:true`，证明是部署配置问题而非代码问题。
- 修复：仅通过 Cloudflare Pages 项目级 API 设置该变量不会传播到新部署；已在 `wrangler.toml` 的 `[vars]` 中补上 `WAFFO_CREDENTIAL_ENVIRONMENT = "live"`，提交 `c5690f2`，并从该提交重新部署生产环境，部署 ID `f14a04a5`。
- 步骤 0 实测：`GET https://adventwithfriends.giving/api/shop/status` 返回 `{"salesOpen":true,"environment":"prod","availableSkus":["snowflakes_20","snowflakes_45","snowflakes_100","wrap_gold","wrap_frosted","wrap_aurora","wrap_deluxe","calendar_gold"],"supportedSkus":[...]}`，8 个 SKU 全部可购买。`/pricing` 的静态 HTML 仍保留旧版兜底文案，但前端 `pricing.js` 会按 status 重新渲染并挂载购买按钮。
- 本轮**未**执行真实付款或退款，证据 B 的付款/退款记录仍为空。

## 2026-12-12 用户购买失败复盘与修复

- 现象：Clarity 录像中用户从 `/pricing` 点击 “Buy 1 wrap”，随后反复点 “Check payment status”，没有进入 Waffo 收银台。
- 直接原因：线上 `/api/shop/checkout` 返回 503 并带 `orderId`；日志显示 Waffo SDK 报错 `Product not found or not active for this environment` (404)。
- 根因：Cloudflare Pages 生产环境的 `WAFFO_MERCHANT_ID` / `WAFFO_PRIVATE_KEY` 与本地已验证的生产密钥不一致。线上凭据只能看到 1 个无关商品 “Golden Calendar — Velvet & Gold”，而正确生产密钥能看到 8 个已批准商品。已用已验证生产密钥更新 Pages secrets；线上复查回到 8 个商品，并成功创建 $2.99 Gold foil 的 Waffo 收银台会话（未付款）。
- 交互死路：旧逻辑用同一 `clientKey` 命中 `unknown` 订单后只留“Check payment status”，用户无法重试。已改为：非日历商品只按 `clientKey` 找已有订单；状态弹窗提供“Reopen secure checkout”或“Start a new checkout”（明确二次确认）、订单号复制和邮件帮助链接；状态检查按钮在请求中禁用，避免重复点击。
- 回归：`node tests/commerce.mjs` 覆盖“stale unknown 钱包订单不阻塞新 clientKey 下单”；Functions 构建与 release-guard 通过。

## 接线清单

- 环境：`wrangler.toml` 以 `WAFFO_ENVIRONMENT='live'`、`WAFFO_SALES_ENABLED='true'` 发布。`shopReady` 接受 `live`/`prod` 两种生产写法；生产强制 HTTPS 公网 Origin；Cloudflare 凭据环境须同为生产（`live` 或 `prod`），测试环境仍要求严格一致。
- 结账：`/api/shop/checkout` 取 `config/waffo-products.json` `prod` 目录的 8 个已批准 `PROD_*` 价格 ID 与服务端固定目录价（不接受浏览器报价）创建 Waffo 一次性 DigitalGoods 会话（USD、含税、无优惠码、幂等键=订单 ID）；订单落 D1 时环境归一为 `prod`（schema CHECK 仅允许 `test`/`prod`），与钱包、雪花扣减、日历权益读取一致。
- 回调：`/api/shop/webhook` 用 SDK `verifyWebhook(...,{environment:'prod'})` 验证 RSA 签名与时间窗，随后核对店铺 ID、事件环境（`test` 之外按生产归一）、订单引用、金额/币种/元数据；`shop_events` 主键 + `INSERT OR IGNORE` + `changes()` 守卫使重放与并发投递各只入账一次；退款按事件账本累计 `refunded_cents`，全额退款置 `refunded` 并撤销 `calendar_entitlements`/`shop_grants`，部分退款转 `review` 人工核查；已退款订单忽略迟到支付通知，不恢复权益。
- 免费日历：`functions/api/[[path]].js` 零改动。

## 证据 A：回调往返的机器断言（必检执行）

`npm run test:paid`（`paid-commerce`）与 `npm run test:commerce`（`commerce`）在本地真实 D1 上，用官方 SDK 对本地签名通知做 RSA 验签，断言：8 个 SKU 下单 → `order.completed` 并发/重放投递只发放一次且订单 `paid` → 金额/币种/元数据/店铺/环境不符被拒且订单不变 → `refund.succeeded` 重放只入账一次、全额退款后 `refunded` 且权益/钱包 `active=0` → 迟到支付不恢复已退款权益。供应商创建会话响应为测试替身，不是真实 Waffo 交易，此边界不得对外表述为真实付款。

## 证据 B：正式环境付款与退款往返（待执行，部署后回填）

前置核对：
- [x] `GET /api/shop/status` 返回 `salesOpen:true`、`environment:"prod"`、`availableSkus` 为 8 个 SKU（2026-12-12，部署 `f14a04a5`）。
- [x] Cloudflare 生产环境存在 `WAFFO_MERCHANT_ID`、`WAFFO_PRIVATE_KEY`（正式密钥），且 `WAFFO_CREDENTIAL_ENVIRONMENT` 为 `live`（2026-12-12； secret 值未读取，仅确认变量存在且 `shopReady()` 通过）。
- [ ] Waffo 生产商店注册 Webhook：`order.completed`、`refund.succeeded` → `https://adventwithfriends.giving/api/shop/webhook`（2026-12-09 记录见 `docs/PAID-CONTENT.md`，本轮未重查）。

付款记录：
- 日期（UTC）：
- SKU / 金额：
- `shop_orders.id` / provider order id / Waffo event id：
- D1 证据（`status='paid'`、`shop_events` 恰一行、对应权益或钱包发放行）：
- 页面证据（收银台与返回地址截图路径）：

退款记录：
- 日期（UTC）：
- refund event id：
- D1 证据（`refunded_cents`、`status`、权益 `active=0`）：
- 重放同一退款事件返回 `duplicate:true` 且数值不变：

结论：
- [ ] 付款回调验签通过、幂等、权益只发放一次
- [ ] 退款回调验签通过、幂等、按既有退款规则撤销
- [ ] 免费日历回归通过（`api-integration`）
