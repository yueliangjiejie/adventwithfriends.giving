# Waffo Pancake 接入与当前边界

2026-12-03，北京时间。用户指定 https://docs.waffo.ai/zh ，采用 Waffo Pancake 官方 SDK `@waffo/pancake-ts@0.29.0`，服务端使用，MIT 许可已保留。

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

需要 Waffo Pancake **测试环境**的 Merchant ID、商户私钥、Holiday Friends 对应 Store ID、一次性 DigitalGoods 商品 Product ID，以及可供回调到达的 HTTPS Origin。不要复用生产密钥做沙盒购买；Waffo API Key 自身所属环境决定下单环境。

测试环境商品 USD 价格应与目录一致；本次服务端也固定含税价格 $7.99。测试 Webhook 订阅 `order.completed`、`refund.succeeded`，URL 为 `https://<测试域名>/api/shop/webhook`。当前实现采用已注册 HTTP Webhook 的 Waffo 环境公钥；未配置 CLI listener protocol 2 的临时公钥转发路径。

PUBLIC_ORIGIN 必须对应访问页面和收银台返回地址。生产必须 HTTPS；所有配置与真实测试确认前保持 `WAFFO_SALES_ENABLED=false`。先部署测试地址或受控 HTTPS 转发，再测试真实回调。

## 实际验收结果

- `test:commerce`：实际本地 D1 + SDK 验签本地生成的 RSA 通知，检查服务端金额、权限、跨站请求、篡改、店铺/环境错误、并发/重放、退款和 unknown 订单。**远端创建会话的响应是测试替身，不是真实 Waffo 沙盒交易。**
- `test:commerce:browser`：真实 Pages/D1 中使用明确的已付订单样本，验证主人/好友装饰持久化、伪造成功参数不授权、未配置时不收款、退款后免费玩法保留。**未产生实际付款。**
- `test:pricing`：真实价格目录、Waffo 销售说明、免费创建、预览/还原、四档屏宽及主人回流。
- 尚无项目专属商户配置和测试商品 ID，未创建 Waffo 远端商品、未下真实沙盒订单、未验证平台真实签名回调，也没有开启生产收款。

## 上线前仍需完成的交易验收

真实沙盒付款成功与失败/取消、收银台会话过期与对账恢复、关闭返回页后回调补发、真实退款、支付到账和装饰交付对应、正式素材质量与售价匹配。旧会话到期后的自助重建尚未实现，不能把目前的 unknown/人工核查路径称为完整的自动对账系统。

生产 D1 仍为占位配置，线上发布阻塞与收款阻塞分别处理，见 DEPLOYMENT.md。不得把本地样本验收或公开价格视为生产收费已上线。

## 官方依据

- https://docs.waffo.ai/zh
- https://docs.waffo.ai/integrate/ai-integration.md
- https://docs.waffo.ai/api-reference/endpoints/orders/create-checkout-session.md
- https://docs.waffo.ai/api-reference/webhooks.md
