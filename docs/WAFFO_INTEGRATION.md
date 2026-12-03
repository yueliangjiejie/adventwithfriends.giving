# Waffo Pancake 接入与当前边界

2026-12-03，北京时间。用户指定 https://docs.waffo.ai/zh ，采用 Waffo Pancake 官方 SDK `@waffo/pancake-ts@0.29.0`，服务端使用，MIT 许可已保留。

## 已绑定的测试店铺与商品（2026-12-03）

| 配置 | 当前值 |
|---|---|
| Store ID | `STO_2rJSlknHoq7wJUzneh9v41` |
| Store slug | `advent-friends-1fry2iuj` |
| Product ID | `PROD_2kUw8bHAhwgRUXzYT4IKFd` |
| 内部 SKU / 价格 | `calendar_gold` / USD 7.99，整本日历一次性装饰 |
| 付款环境 / 销售开关 | `test` / `false` |
| 回调地址 | `https://adventwithfriends.giving/api/shop/webhook` |

通过官方测试商品链接打开收银台，实测显示商品 Golden Calendar — Velvet & Gold、商店 Advent Friends、总价 $7.99，页面有 Test Mode 标识，没有月费字样。没有填写个人/付款资料，没有提交付款。进一步读取公开商品数据确认 `pricingType=ONE_TIME`、`currency=USD`、`price=7.99`、`interval=null`、`trialDays=null`。

[测试商品预览](https://pancake.waffo.ai/store/advent-friends-1fry2iuj/product/PROD_2kUw8bHAhwgRUXzYT4IKFd?test=true) 只用于检查展示；本站付费入口仍须调用自己的 `/api/shop/checkout`，把订单与日历绑定，不能仅替换成裸商品链接。

Store/Product ID 与测试开关已纳入 `wrangler.toml` 和本地示例配置。Merchant ID 与测试 API 私钥仍未配置；不要提交私钥到仓库。请在 Cloudflare Pages 项目 Settings → Variables and Secrets 的 Production 环境中添加 `WAFFO_MERCHANT_ID` 和 `WAFFO_PRIVATE_KEY`，均可使用 Secret；这里 Production 指 Pages 部署环境，Waffo 仍保持 test、销售关闭。Merchant ID 来自 Waffo 的 API & Development 页面，不是 Store ID。私钥只填写到 Cloudflare Secret，不发聊天。

准备好凭据后，再核对商户商品归属、注册 test Webhook（`order.completed`、`refund.succeeded`），完成受控沙盒下单、支付通知、权益交付和退款验收。当前没有宣称这些步骤已通过，也不开放生产收款。

## 当前已写入的代码

- `/api/shop/status`：公开销售是否开放，不返回密钥。
- `/api/shop/checkout`：仅主人可为当前日历创建首个 `calendar_gold` 订单；金额固定取商品目录 799 美分，不接受浏览器报价。其他 SKU 暂不接受下单。
- 官方 SDK 创建一次性 DigitalGoods 会话，USD、含税价格、不开放优惠码、绑定内部订单 ID 与日历 ID，幂等键跟随订单。仅跳转到 Waffo HTTPS 收银台。
- `/api/shop/orders/:id`：主人凭据校验后查询订单，只允许当前支付环境。
- `/api/shop/webhook`：读取受限大小的原始请求体，使用 SDK 校验 RSA 签名及时间窗口，再校验店铺、test/prod、订单、金额、币种和商品元数据。
- 付款事件、订单状态、日历装饰权益通过本地 D1 事务处理。重复支付通知不重复发放。退款事件去重，撤销装饰；部分退款转 review，保留人工核查状态。晚到的支付通知不会恢复已退款权益。
- 远端会话创建响应不确定时保存 unknown 状态，阻止盲目重复创建。需要用 Waffo 记录核查后再恢复，当前没有自动对账恢复任务。
- 成功返回页仅查询本地已验签确认的订单，不能凭 URL 直接发放权益；装饰保存到日历，主人和好友刷新后都可见。
- 销售默认关闭。商品目录仍明确销售准备中。雪花余额、雪花消费、单封付费包装、豪华场景尚未交付。

## 本地配置

模板：[WAFFO.env.example](./WAFFO.env.example)。复制到项目根目录 `.dev.vars`，仅在本地或 Cloudflare Secrets 填写真实配置，不通过聊天发送私钥。该文件已在忽略规则中。

需要 Waffo Pancake **测试环境**的 Merchant ID、商户私钥，以及上表已提供的 Store/Product ID 和可供回调到达的 HTTPS Origin。不要复用生产密钥做沙盒购买；Waffo API Key 自身所属环境决定下单环境。

测试环境商品 USD 价格应与目录一致；本次服务端也固定含税价格 $7.99。测试 Webhook 订阅 `order.completed`、`refund.succeeded`，URL 为 `https://<测试域名>/api/shop/webhook`。当前实现采用已注册 HTTP Webhook 的 Waffo 环境公钥；未配置 CLI listener protocol 2 的临时公钥转发路径。

PUBLIC_ORIGIN 必须对应访问页面和收银台返回地址。生产必须 HTTPS；所有配置与真实测试确认前保持 `WAFFO_SALES_ENABLED=false`。先部署测试地址或受控 HTTPS 转发，再测试真实回调。

## 实际验收结果

- `test:commerce`：实际本地 D1 + SDK 验签本地生成的 RSA 通知，检查服务端金额、权限、跨站请求、篡改、店铺/环境错误、并发/重放、退款和 unknown 订单。**远端创建会话的响应是测试替身，不是真实 Waffo 沙盒交易。**
- `test:commerce:browser`：真实 Pages/D1 中使用明确的已付订单样本，验证主人/好友装饰持久化、伪造成功参数不授权、未配置时不收款、退款后免费玩法保留。**未产生实际付款。**
- `test:pricing`：真实价格目录、Waffo 销售说明、免费创建、预览/还原、四档屏宽及主人回流。
- 用户已提供测试 Store/Product ID，测试收银台的名称、$7.99 和 Test Mode 展示已检查。商户凭据仍缺，未下真实沙盒付款订单、未验证平台真实签名回调，也没有开启生产收款。

## 上线前仍需完成的交易验收

真实沙盒付款成功与失败/取消、收银台会话过期与对账恢复、关闭返回页后回调补发、真实退款、支付到账和装饰交付对应、正式素材质量与售价匹配。旧会话到期后的自助重建尚未实现，不能把目前的 unknown/人工核查路径称为完整的自动对账系统。

生产 D1 与正式域名已经上线；商户凭据和真实交易验收仍是收款阻塞，见 DEPLOYMENT.md。不得把本地样本验收或公开价格视为生产收费已上线。

## 官方依据

- https://docs.waffo.ai/zh
- https://docs.waffo.ai/integrate/ai-integration.md
- https://docs.waffo.ai/api-reference/endpoints/orders/create-checkout-session.md
- https://docs.waffo.ai/api-reference/webhooks.md

## 本轮部署核验

配置提交 `cd5fba5` 已推送并部署，地址 https://426695aa.holiday-friends-advent.pages.dev 。
Cloudflare production 配置中 Store ID、Product ID、test 环境、销售 false 和 PUBLIC_ORIGIN 五项均与仓库相符。正式站 `/api/shop/status` 返回 `salesOpen:false, environment:test, availableSkus:[]`。

本轮最终核对时 `WAFFO_MERCHANT_ID`、`WAFFO_PRIVATE_KEY` 在 Cloudflare 均未配置；仍需操作者安全填写后才能由本站签名创建绑定日历的订单。接下来是商户商品归属校验、test Webhook 注册及真实沙盒交易/交付/退款验收，不是直接开启正式收费。
