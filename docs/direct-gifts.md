# 单人圣诞礼物 · 2026-12-15

## 交付边界

独立制作页在 `/gift`，首页和价格页有入口。原有免费日历和全部八个商品保留。单人礼物使用现有四个单封包装的同款余额，价格为 $2.99、$4.99、$9.99 和 $19.99。雪花仍用于日历留言。预览免费，支付回跳本身不发货。必须有已付的同款权益，发送者点击创建链接后才会消耗一份。收礼无需登录或等待日期。

- 链接格式为 `/gift#<随机 UUID>`。持链接者可读，请私下分享。收礼页不加载第三方统计。请勿把礼物链接、钱包密钥或录音放入日志、验收单或分析平台。
- 发送者在原浏览器打开制作页可以管理已发链接，撤回后无法再从服务器打开。撤回不返还已用包装。若丢失浏览器数据，应保留原链接和钱包恢复密钥。
- 单人礼物返回 checkout 时使用同一标签页的草稿。日历留言的语音备份为独立临时副本，恢复即清除，超过 30 分钟不恢复。
- 支付中断时保留订单号。仅在验签确认会话过期且没有关联支付订单后才释放重试。没有收到确认的订单需核对商户记录。退款后保留基础留言，撤销装饰。

## 发布前

1. 本次本地分支从 GitHub main 的 569fa13 建立。合并前比对最新 main、Shipsite 待处理变更及正式 Pages 实际部署。不要用旧 Shipsite 快照覆盖新文件。
2. 正式站和预览不得共用测试数据。核实 D1 数据库、备份、R2 的 VOICE 绑定和环境后，在对应环境先应用 0015、0016，再部署依赖新字段的 Functions 和静态资源。两条迁移仅在本地副本验证过。代码回滚时保留账本、直接礼物和已用额度。
3. Waffo 正式回调原有 order.completed、refund.succeeded。额外订阅 checkout.expired 之前先确认当前会话版本支持该事件。保持原有回调 URL。未收到明确无订单的过期事件时只允许查询或联系支持。
4. 经授权发布后核对域名、主要资源哈希、8 个在售商品和原有日历。真实付款由站主本人操作，检查支付、签名回调、同一份余额、回跳、跨浏览器开礼、撤回、退款及权益撤销。没有真实支付与退款证据时不能声称完成商户验收。
5. 本地用独立测试配置、空白 D1、测试 R2 和关闭销售的 localhost:8788 跑测试。新增测试为 npm run test:gifts、npm run test:gifts:browser、npm run test:wrap-preview、node tests/gift-events.cjs。浏览器测试通过 PLAYWRIGHT_MODULE 和 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH 指向已安装的 Playwright 与 Chrome。支付服务和麦克风使用测试替身。服务端测试另用本地签名验证支付通知。

## 判断效果

按相同时间窗统计站内浏览、开始填写、完成预览、付费曝光、点击、成功创建收银台、支付、生成链接和复制分享。浏览和点击是事件次数，不能计算独立买家率。退款与订单分别以 Waffo 和 D1 账本核实。收礼人不追踪。排除测试及团队验收。

```sql
SELECT name, count(*) AS events
FROM shipsite_events
WHERE path = '/gift' AND occurred_at >= ? AND occurred_at < ?
GROUP BY name;

SELECT sku, status, count(*) AS orders
FROM shop_orders
WHERE checkout_source = 'gift' AND environment = 'prod'
  AND created_at >= ? AND created_at < ?
GROUP BY sku, status;
```

Shipsite 已回报本轮只读审查和价格页建议。现有生产 D1 能读到事件，Shipsite 的 site_pages_storage_shared 同步异常尚未验证解决。不能凭该提示删除数据库绑定。待合并后再核对平台实际使用的源码版本、同步时间与上述汇总。
