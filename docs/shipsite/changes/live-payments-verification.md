# 正式收款上线核验说明（payments/live-setup）

2026-12-06（北京时间）。本文件记录 Waffo 正式收款上线时的自动核验与人工付款/退款往返核验步骤，以及证据留档方式。本文件只描述步骤与证据要求；执行结果以文末证据记录表为准，不得在未执行时预先填入结果。

## 前置条件

- Cloudflare Pages Production Secrets 已配置 `WAFFO_MERCHANT_ID` 与 `WAFFO_PRIVATE_KEY`（商户 RSA 私钥只存 Secrets，不进仓库、`.dev.vars` 或聊天）。
- `wrangler.toml`：`WAFFO_SALES_ENABLED="true"`、`WAFFO_ENVIRONMENT="live"`、`WAFFO_STORE_ID` 与 `PUBLIC_ORIGIN` 与正式域名一致。
- Waffo 店铺 `STO_2rJSlknHoq7wJUzneh9v41` 商业资质审核通过（`prodEnabled:true`），生产 Webhook 订阅 `order.completed`、`refund.succeeded`，URL 为 `https://adventwithfriends.giving/api/shop/webhook`。
- 正式价格目录已建立：8 个一次性商品（雪花 20/45/100 = $4.99/$9.99/$19.99，金箔/霜雪/极光单封包装 = $2.99/$4.99/$9.99，豪华场景包装 = $19.99，整本黄金日历装饰 = $7.99），与商品映射配置一致。
- `npm run test:release`（release-guard）通过。

可选展示核验：`node scripts/verify-waffo-checkout.mjs`（需 Playwright 与测试环境凭据）逐个打开 8 个真实测试收银台，核对商品名、金额与 Test Mode 标识后过期会话，不提交付款。

payments/live-setup 随版本上线自动完成：部署后按步骤 0 核对正式站配置与仓库一致即可，无需手工执行额外上线命令。

## 步骤 0：部署后状态核对

1. `GET https://adventwithfriends.giving/api/shop/status` 返回 `salesOpen:true` 且环境为正式（live），`availableSkus` 覆盖 8 个一次性商品。
2. 打开 `/pricing`：付费区显示可点击的购买按钮；免费区仍为 $0，免费功能入口完整。
3. 用一本已有日历确认日历上的购买入口可见，且走本站 `/api/shop/checkout` 把订单与日历绑定，不是裸 Waffo 商品链接。

证据：保存 status 响应 JSON 与价格页/日历截图到本目录，文件名带执行日期。

## 步骤 1：真实测试付款一次

1. 用测试日历购买金额最低的商品（金箔单封包装 $2.99 或雪花 20 包 $4.99），用真实支付方式完成一笔小额付款。
2. 付款完成回到日历确认页，等待 `order.completed` 回调。
3. 核对：订单状态变为已支付；对应权益自动应用（单封包装应用到指定留言 / 雪花计入钱包余额 / 整本装饰应用到日历）；刷新后主人和好友视角都可见；重复回调不重复发放权益。

证据：Waffo Dashboard 交易号与金额截图、本站订单 ID、`/api/shop/orders/:id` 查询结果、权益应用前后截图，全部登记到证据记录表。

## 步骤 2：真实退款一次

1. 在 Waffo Dashboard 对步骤 1 的同一笔交易发起全额退款并确认成功。
2. 等待 `refund.succeeded` 回调。
3. 核对：订单进入退款状态且付费权益被撤销（装饰从日历移除 / 雪花余额按购买冲减；余额已消费时按现有规则转 review）；免费留言、免费玩法与免费日历完全不受影响；重复退款通知不重复处理。

证据：Waffo 退款记录截图、撤销后的日历/钱包截图、订单状态查询结果，登记到证据记录表。

## 步骤 3：免费功能回归

1. 在另一本未购买日历上确认创建、投稿、拆门、回应、海报等免费流程正常，页面无购买相关报错或异常入口。
2. 本地运行 `npm run test:pricing` 与 `npm run test:browser` 回归。

证据：测试输出摘要与（如适用）截图登记到证据记录表。

## 已知边界（不阻塞上线）

- 远端会话创建响应不确定时订单保存 unknown，需人工核对 Waffo 记录后恢复；旧会话到期后的自助重建尚未实现，当前路径不是完整的自动对账系统。
- 关闭返回页后依赖回调补发；若回调未到达，以 Waffo Dashboard 记录与本站订单状态人工核对为准。

## 证据记录表

| 步骤 | 执行时间（北京时间） | 交易号/订单 ID | 证据文件 | 结果 |
| --- | --- | --- | --- | --- |
| 0 状态核对 | 待执行 | — | — | 待记录 |
| 1 真实付款 | 待执行 | — | — | 待记录 |
| 2 真实退款 | 待执行 | — | — | 待记录 |
| 3 免费回归 | 待执行 | — | — | 待记录 |
