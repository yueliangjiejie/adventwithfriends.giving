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

2026-12-15 已解决 Shipsite 的 site_pages_storage_shared。正式站保留原 DB 和 VOICE，新的 Pages 预览通过 wrangler.toml 的 env.preview 使用独立的 holiday-friends-advent-preview 和 advent-friends-voice-preview，预览关闭收款。使用新预览验收，历史预览版本仍可能引用正式资源，不能用它们造测试数据。后续预览迁移只针对预览库，禁止把正式数据复制到预览环境。

发布前运行 npm run test:release 和 node scripts/check-deploy.mjs。发布后核对 Pages 两个环境的实际绑定，确认预览写入的测试事件 ID 在正式库中为 0。再检查 Shipsite 订单读取中的 siteSync.ok 和分析页 Site events 的 connected / verified。providerRead 单独表示支付平台读取状态，出现 waffo_site_not_found 时不能据此推断零销量，也不要用工作区默认配置覆盖已核对的正式店铺。

## 12 月 15 日补充 · 个人倒数礼物和付款核查

- 三个价格页入口分别使用原有 wrap_gold、wrap_frosted 和 calendar_gold。两种单份礼物均可选语音和音乐，区别在揭晓效果。原有八种商品、价格和免费多人日历保持不变。
- /countdown 可编辑预填的 12 或 24 封信。以制作者时区在 12 月 13 日或 1 日开始，到 24 日结束。预览仅在本机进行。继续购买时创建普通日历，支付完成回到同一标签页，再点击创建私密链接。已购整本装饰的主人可从日历进入。每本支持一条有效私密链接，与原有朋友留言分开。发出后可以撤回再重建。收礼端按服务端日期读取，未来的信件不下发。
- 发布前须应用 0017_personal_countdowns.sql。读取日历和创建私人链接依赖新表，代码回滚应保留新表和原有支付记录。不要将实际链接、恢复码、数据库备份或录音提交 Git。
- 正式 Waffo 店铺只读核对已包含 order.completed、refund.succeeded 和 checkout.expired。新版本收到确认过期且没有支付订单的通知后才允许重新创建付款。在途、未确认和旧订单继续待核查。真实支付与退款未执行。
- 价格入口曝光与选中分别为 gift_shown 和 gift_selected。checkout_completed 表示签名校验通过且订单状态已更新，purchase 表示权益发放成功。独立链接成功创建分别为 first_paid_use 或 countdown_created。汇总售出的 calendar_gold 同时包含普通装饰，不能全算作个人倒数礼物。
- Shipsite 若提示 site_pages_storage_shared，先核对生产绑定。确认 DB 指向本站后，使用下列只读命令获取过去七天匿名事件和订单汇总。结果包含未标记的人工验收。事件次数无法换算独立买家。商店到账仍须看 Waffo。

```sh
node_modules/.bin/wrangler d1 execute DB --remote --command "$(cat scripts/conversion-report.sql)"
```
