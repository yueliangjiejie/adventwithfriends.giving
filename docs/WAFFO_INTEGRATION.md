# Waffo Pancake 接入与当前边界

2026-12-03，北京时间。用户指定 https://docs.waffo.ai/zh ，采用 Waffo Pancake 官方 SDK `@waffo/pancake-ts@0.29.0`，服务端使用，MIT 许可已保留。

## 正式收款已开通（2026-12-06）

商店商业资质审核已通过（`prodEnabled:true`），店铺可在生产环境收款。`wrangler.toml` 已改为 `WAFFO_SALES_ENABLED="true"`、`WAFFO_ENVIRONMENT="live"`，正式价格目录与回调接线完成，购买按钮已在价格页与主人日历上线。8 个一次性商品可下单：雪花 20/45/100（$4.99/$9.99/$19.99）、金箔/霜雪/极光单封包装（$2.99/$4.99/$9.99）、豪华场景包装（$19.99）、整本黄金日历装饰（$7.99）。免费创建、分享、留言与全部免费玩法不受购买影响。本文其余各节中 2026-12-03/12-05 的复核为历史记录，当前状态以本节为准。

### 环境变量

| 变量 | 位置 | 说明 |
| --- | --- | --- |
| `WAFFO_SALES_ENABLED` | `wrangler.toml` [vars] | 销售总开关，正式站为 `true` |
| `WAFFO_ENVIRONMENT` | `wrangler.toml` [vars] | 正式站为 `live` |
| `WAFFO_STORE_ID` | `wrangler.toml` [vars] | `STO_2rJSlknHoq7wJUzneh9v41` |
| `PUBLIC_ORIGIN` | `wrangler.toml` [vars] | `https://adventwithfriends.giving`，用于收银台返回地址 |
| `WAFFO_MERCHANT_ID` | Cloudflare Pages Production Secret | Waffo API & Development 页面的 Merchant ID，不是 Store ID |
| `WAFFO_PRIVATE_KEY` | Cloudflare Pages Production Secret | 商户 RSA 私钥，只存 Secrets，不进仓库、`.dev.vars` 或聊天 |

正式与测试商品映射见 `config/waffo-products.json`；`node scripts/verify-waffo-checkout.mjs` 使用测试环境凭据逐个打开 8 个真实测试收银台，核对名称、金额与 Test Mode 标识后过期会话，不提交付款。

### 回调接线与退款行为

- 生产 Webhook 订阅 `order.completed` 与 `refund.succeeded`，URL 为 `https://adventwithfriends.giving/api/shop/webhook`。
- 回调处理读取受限大小的原始请求体，先验 RSA 签名与时间窗口，再校验店铺、环境（live）、订单、金额、币种与商品元数据。
- 付款事件经 D1 事务写入订单状态并发放权益：雪花计入钱包余额，单封包装/豪华场景应用到指定留言，整本装饰应用到整本日历；重复通知不重复发放。
- 退款事件去重后撤销对应付费权益：装饰从日历移除、雪花余额按购买冲减（余额已消费按现有规则转 review）；部分退款转人工核查；晚到的支付通知不会恢复已退款权益。免费留言与免费玩法不受退款影响。

### 付款/退款往返核验

真实小额测试付款与真实退款各走一遍，按 [docs/shipsite/changes/live-payments-verification.md](./shipsite/changes/live-payments-verification.md) 执行并登记证据。payments/live-setup 随版本上线自动完成上线配置核对。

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

Store/Product ID 与测试开关已纳入 `wrangler.toml` 和本地示例配置。2026-12-03 时 Merchant ID 与私钥尚未配置；2026-12-05 已确认 Cloudflare Pages Production 环境存在 `WAFFO_MERCHANT_ID` 和 `WAFFO_PRIVATE_KEY` 两项 Secret。这里 Production 指 Pages 部署环境，Waffo 仍保持 test、销售关闭。Merchant ID 来自 Waffo 的 API & Development 页面，不是 Store ID。不要提交私钥到仓库或发到聊天。

生产与测试凭据均已配置并核对归属；生产 Webhook 已注册 `order.completed`、`refund.succeeded`，正式收款已开通，测试收银台展示核验通过 `scripts/verify-waffo-checkout.mjs` 完成。

## 当前已写入的代码

- `/api/shop/status`：公开销售是否开放，不返回密钥。
- `/api/shop/checkout`：仅主人可为当前日历创建首个 `calendar_gold` 订单；金额固定取商品目录 799 美分，不接受浏览器报价。其他 SKU 暂不接受下单。
- 官方 SDK 创建一次性 DigitalGoods 会话，USD、含税价格、不开放优惠码、绑定内部订单 ID 与日历 ID，幂等键跟随订单。仅跳转到 Waffo HTTPS 收银台。
- `/api/shop/orders/:id`：主人凭据校验后查询订单，只允许当前支付环境。
- `/api/shop/webhook`：读取受限大小的原始请求体，使用 SDK 校验 RSA 签名及时间窗口，再校验店铺、test/prod、订单、金额、币种和商品元数据。
- 付款事件、订单状态、日历装饰权益通过本地 D1 事务处理。重复支付通知不重复发放。退款事件去重，撤销装饰；部分退款转 review，保留人工核查状态。晚到的支付通知不会恢复已退款权益。
- 远端会话创建响应不确定时保存 unknown 状态，阻止盲目重复创建。需要用 Waffo 记录核查后再恢复，当前没有自动对账恢复任务。
- 成功返回页仅查询本地已验签确认的订单，不能凭 URL 直接发放权益；装饰保存到日历，主人和好友刷新后都可见。
- 销售已开启：正式环境下 8 个一次性商品可下单，雪花购买计入钱包余额，单封包装、豪华场景与整本装饰随订单应用到日历；免费功能不受购买影响，退款撤销对应付费权益。

## 本地配置

模板：[WAFFO.env.example](./WAFFO.env.example)。复制到项目根目录 `.dev.vars`，仅在本地或 Cloudflare Secrets 填写真实配置，不通过聊天发送私钥。该文件已在忽略规则中。

需要 Waffo Pancake **测试环境**的 Merchant ID、商户私钥，以及上表已提供的 Store/Product ID 和可供回调到达的 HTTPS Origin。不要复用生产密钥做沙盒购买；Waffo API Key 自身所属环境决定下单环境。

测试环境商品 USD 价格应与目录一致；本次服务端也固定含税价格 $7.99。测试 Webhook 订阅 `order.completed`、`refund.succeeded`，URL 为 `https://<测试域名>/api/shop/webhook`。当前实现采用已注册 HTTP Webhook 的 Waffo 环境公钥；未配置 CLI listener protocol 2 的临时公钥转发路径。

PUBLIC_ORIGIN 必须对应访问页面和收银台返回地址。生产必须 HTTPS；正式密钥只存 Cloudflare Secrets，仓库与本地配置不出现真实私钥。先部署测试地址或受控 HTTPS 转发，再测试真实回调。

## 实际验收结果

- `test:commerce`：实际本地 D1 + SDK 验签本地生成的 RSA 通知，检查服务端金额、权限、跨站请求、篡改、店铺/环境错误、并发/重放、退款和 unknown 订单。**远端创建会话的响应是测试替身，不是真实 Waffo 沙盒交易。**
- `test:commerce:browser`：真实 Pages/D1 中使用明确的已付订单样本，验证主人/好友装饰持久化、伪造成功参数不授权、未配置时不收款、退款后免费玩法保留。**未产生实际付款。**
- `test:pricing`：真实价格目录、Waffo 销售说明、免费创建、预览/还原、四档屏宽及主人回流。
- 用户已提供测试 Store/Product ID，测试收银台的名称、$7.99 和 Test Mode 展示已检查。此项是 2026-12-03 的验收记录；当时商户凭据仍缺。2026-12-06 起正式收款已开通，真实付款与退款回调往返按 docs/shipsite/changes/live-payments-verification.md 执行并留档。

## 上线前仍需完成的交易验收

以下仍为已知边界，不属于上线阻塞：远端会话创建响应不确定时订单保存 unknown、需人工核对 Waffo 记录后恢复；旧会话到期后的自助重建尚未实现，不能把当前路径称为完整的自动对账系统。真实付款与真实退款回调已纳入上线核验流程，见 docs/shipsite/changes/live-payments-verification.md。

生产 D1 与正式域名已经上线；商店商业资质审核已通过，正式收款已开通（见上文 2026-12-06 节）。上线状态核对与回滚要求见 DEPLOYMENT.md 与 docs/shipsite/changes/live-payments-verification.md。

## 官方依据

- https://docs.waffo.ai/zh
- https://docs.waffo.ai/integrate/ai-integration.md
- https://docs.waffo.ai/api-reference/endpoints/orders/create-checkout-session.md
- https://docs.waffo.ai/api-reference/webhooks.md

## 本轮部署核验

配置提交 `cd5fba5` 已推送并部署，地址 https://426695aa.holiday-friends-advent.pages.dev 。
Cloudflare production 配置中 Store ID、Product ID、test 环境、销售 false 和 PUBLIC_ORIGIN 五项均与仓库相符。正式站 `/api/shop/status` 返回 `salesOpen:false, environment:test, availableSkus:[]`。

以上为 2026-12-03 的历史核对结果；当前状态以以下复核为准。

## 2026-12-05 收款上线复核

- Cloudflare Pages 已配置上述两项 Secret，但正式站 `/api/shop/status` 仍返回 `salesOpen:false, environment:test`；`wrangler.toml` 的销售开关也是 false。
- 使用现有本地凭据只读查询 Waffo：店铺存在且为 `active`，但 `prodEnabled:false`；当前凭据查询不到已知测试商品。用同一凭据请求 Waffo 测试商品的收银台会话，返回 403 `Store is not approved for production payments`。官方 SDK 的商户请求没有发送 `X-Environment`，而 Waffo 的 API Key 按环境创建；因此“现有密钥属于生产环境而商品仅在测试环境”是待确认的推断，不能当作已验证事实。
- 价格页已准备按服务端状态切换：只有 `salesOpen:true` 且环境为 `prod` 才出现醒目的购买按钮；入口会先定位到主人日历，再显示 Waffo 购买操作。当前线上不会显示为可购买，也没有发生真实付款。浏览器购买路径在模拟就绪状态下通过；本地 D1、验签样本和退款样本通过，真实 Waffo 回调仍未通过。
- [Waffo 官方说明](https://docs.waffo.ai/mor/account-reviews)：商店审核通过后才可收真实款。本站尚无公开 Terms of Service 页面；平台还要求公开完整条款（含退款规则）、隐私政策、价格和真实支持邮箱。条款中的运营者法定身份及退款承诺不能代填或发布占位文本。
- 下一道外部条件由商户账号持有人按 Waffo 要求完成：商店审核、测试环境 API Key 与 Webhook、真实测试付款/退款回调、测试商品同步到生产、生产环境密钥。完成并核对后才能把 `WAFFO_ENVIRONMENT` 改为 `prod`、`WAFFO_SALES_ENABLED` 改为 `true`，再做一笔真实小额交易及自动交付验收。

## 2026-12-05 Waffo 复审反馈核查

- 正式站 `/terms` 与 `/terms/` 均返回 404；仓库 `public/` 没有服务条款文件。首页、价格页、How it works、FAQ、About、Privacy 和 404 页的页脚也没有 Terms 入口。Shipsite 显示项目已上线，但它的状态不能替代正式域名的内容验收；正式首页和价格页与本仓库部署文件哈希一致。
- 上述页面页脚原本均没有客服邮箱。客服邮箱在 About/Privacy 正文中存在，但 Cloudflare Email Address Obfuscation 会把 Privacy 原始 HTML 的邮箱改写为 `[email protected]`；浏览器解码后仍可见。已在所有公开页脚补 `Contact: hello@adventwithfriends.giving`，并按 Cloudflare 文档对该地址禁用单处混淆。部署后须再次确认原始 HTML 和手机布局。
- 服务条款需要由商户账号持有人确认运营主体的真实名称、适用地区及实际退款政策，再写成完整英文页面。应覆盖：产品与无账号身份方式、内容及使用规则、免费日历、当前真正可售的一次性装饰、支付与交付、退款条件和申请方式、免责声明、责任限制、违约处理、终止及联系渠道。Waffo 模板含 AI SaaS/订阅文字，不可原样复制。本项目尚未售卖雪花包；价格页只将其列为计划商品，条款不能宣称它已可购买。
- 完整条款发布后，在所有公共页面页脚加 `/terms` 入口、加入 sitemap，并验收 `GET /terms` 为 200、真实内容可读、页脚原始 HTML 有 Terms 与可识别邮箱、手机端不溢出。随后由商户账号持有人在同一个 Waffo 商店更新资料并提交复审；正式收款仍须等 `prodEnabled:true` 和真实交易验收。

依据：[Waffo 商店审核](https://docs.waffo.ai/mor/account-reviews)、[Waffo 服务条款模板](https://docs.waffo.ai/mor/account-reviews/tos)、[Cloudflare 邮箱混淆](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/)。

## 2026-12-05 网站整改上线与商店状态

- 提交 `3e272a5` 已部署正式站。`GET https://adventwithfriends.giving/terms` 返回 200；条款写明经营者、服务内容、无账号身份、免费与一次性装饰、无订阅、支付交付、退款条件、使用规则、免责声明、责任限制、终止和联系渠道。退款口径为装饰交付并应用后不因改变主意退款；重复扣款、未交付、明显不符且无法纠正及适用法律要求的情况仍处理退款。所有八个公开页面的页脚均有 Terms 和客服邮箱入口，sitemap 已收录 Terms。390/320px 浏览器检查无横向溢出。
- 正式域名原始 HTML 已核对：首页、价格页页脚均含 `/terms` 和明文客服邮箱；条款页无占位符。Cloudflare 对正文地址可能启用邮箱混淆，页脚明文地址已通过 `email_off` 保留。
- 只读查询 Waffo 店铺 `STO_2rJSlknHoq7wJUzneh9v41`：`status=active`，但 `supportEmail=null`、`website=null`、`prodEnabled=false`。这不等于 Business Details 表单内容一定为空，但店铺公开资料尚未返回已验证的客服邮箱和网址。SDK 不能通过普通 `stores.update()` 写入这两个字段。商户账号持有人需在 [Waffo Dashboard](https://pancake.waffo.ai/dashboard) 的 **Settings → Business Details** 核对并填入与网站一致的 `hello@adventwithfriends.giving`、`https://adventwithfriends.giving/`，按要求完成验证，然后在同一店铺重新提交审核。商店复审已通过（`prodEnabled=true`）；`WAFFO_SALES_ENABLED` 已改为 `true`、`WAFFO_ENVIRONMENT` 已改为 `live`，正式收款已开通，上线核验按 docs/shipsite/changes/live-payments-verification.md 执行。
