# 当前运行与验收记录

## 最新收款复核（2026-12-05）

- 正式站 `/api/shop/status` 仍为 `salesOpen:false, environment:test`；未对外开放真实付款。
- Cloudflare Pages Production 环境已有 `WAFFO_MERCHANT_ID` 和 `WAFFO_PRIVATE_KEY` 两项 Secret 名称。使用本地现有凭据只读核查 Waffo，店铺 `active`、`prodEnabled:false`，查询不到已知测试商品；请求该商品收银台会话返回 403，提示商店尚未获准生产付款。密钥是否用错环境仍待商户后台确认。
- 价格页与主人日历的金色购买入口已接好条件显示：只有服务端报告正式销售开启时才显示购买按钮。模拟就绪状态下完成了购买入口、创建日历后进入购买弹窗、主人回流的浏览器验证；没有发起真实付款。真实沙盒支付、回调、退款与正式小额交易仍待验证。详情见 [WAFFO_INTEGRATION.md](./WAFFO_INTEGRATION.md)。

以下为 2026-12-03 的历史验收记录，当时的密钥状态与本节不同。

## 历史复核（2026-12-03，正式站验收完成）

- 正式地址：https://adventwithfriends.giving/ ，www 同样可用；两者 Pages API 状态均为 Active，HTTPS 200 返回正确的 Advent Friends 页面，已脱离停放状态。
- GitHub 私有仓库 main 已推送 e3afb29 与 15a7a27。正式部署源码为 15a7a278de438c06c2f67095af31046ad4b4bd1b，不可变地址：https://a08592d0.holiday-friends-advent.pages.dev/ 。
- D1 真实 ID 已配置，远程迁移无待应用项。本轮正式浏览器流程使用的是真实远程 D1；测试日历已删除，按两种验收名称只读统计剩余 0 本。
- 正式站 test:browser 已通过：带恢复口令创建、另一个浏览器投稿、匿名未来约定保密、署名转义、主人拆门、回应回传、换浏览器恢复和手机宽度。节后回顾/PNG 下载只在本地改往年日期验证，未在生产修改日历日期。
- 正式验收曾发现带口令创建 500：生产日志证实 PBKDF2 120,000 次超过平台 100,000 上限。本轮已修复并部署，使用带版本标识的新哈希，保留旧本地哈希兼容；生产修复前无既有口令记录。test:password 在模拟生产上限下验证新口令及错误口令，并验证旧本地哈希；test:api 和本地完整浏览器也通过。
- 本轮重拍四步引导与纪念海报；修复截图脚本和浏览器用例中的旧按钮定位，字号检查改为校验自托管字体，标题检查按真实裁切行为判断。构建、字号、四步引导和品牌图标检查通过。
- 原主人与恢复主人投稿 403、拒绝后门计数不变的 API 回归通过。test:release 验证干净发布允许、`public/_seed.html` 与占位 D1 拒绝。
- 两正式域名的 `/_seed.html` 和随机无效路径均 404。最早 d95d322d 部署的 200 已确认是旧 SPA 回退，与随机无效路径字节完全相同，无内联脚本或主人身份注入标记。没有完整历史访问日志，不能认定从未被外部访问。
- 邮件：Cloudflare 路由 Ready，公开三条 MX / 单一 SPF，hello 转发规则启用且目标已验证。过去 24 小时有一条北京时间 11:33:16 的 forward / delivered 事件，SPF、DKIM、DMARC 均 pass，无错误且非垃圾标记。用户随后在目标 Gmail 垃圾邮件中找到同一封测试邮件，并提供截图确认。收信链路已实测通过；垃圾邮件归类仍需通过 Gmail 的“不是垃圾邮件”纠正，未声称所有未来邮件都会进入收件箱。
- Waffo 用户测试店铺 `STO_2rJSlknHoq7wJUzneh9v41` / 商品 `PROD_2kUw8bHAhwgRUXzYT4IKFd` 已写入并部署非密钥配置（cd5fba5）。线上配置核对五项一致，salesOpen:false、environment:test。公开商品数据确认 ONE_TIME、USD 7.99、interval:null、无试用。官方测试商品链接实测显示 Advent Friends、Golden Calendar — Velvet & Gold、总价 $7.99 和 Test Mode；没有提交付款。Merchant ID 与测试私钥仍缺，回调/自动交付仍待真实沙盒验收。
- 当前测试配置的 test:commerce 与 test:commerce:browser 通过：本地 D1/官方 SDK 签名样本、金额/环境校验、回调重放、退款撤销、另一个环境的权益不显示、主人与好友刷新持久化。远端会话/付款仍为测试替身或样本，不能算平台真实交易。
- Waffo 销售关闭，正式 `/api/shop/status` 为 salesOpen:false；真实付款、交付、退款与付费恢复未完成。保留期和 EU 目标范围仍待运营确认。
- 美国市场评审已同步完成状态，撤回未经数据支持的邀请转化率、季节营收断言和绝对法律适用判断；付费包装对照、静态价格正文和埋点仍列为待办。

以下为此前各轮历史记录，其中“D1 占位/未部署”等状态已由本节与 DEPLOYMENT.md 更新取代。

核验日期：2026 年 12 月 3 日（北京时间）。

| 项目 | 当前证据与结果 |
| --- | --- |
| 本地服务 | http://localhost:8788/ 返回 HTTP 200；项目内 Wrangler Pages dev 进程运行中 |
| 真实本地 D1 API | test:api 通过：创建、作者/主人权限、匿名保密、三门限制、门占用、字数、按日解锁、重复开门、回应、举报、口令恢复、节后回顾与删除 |
| 双人玩法 API | test:magic 通过：角色及陌生人校验、未开/未来门保护、双确认、重复请求不增章、三章合成、重复合成幂等、签文固定、私有进度隔离 |
| 双浏览器完整流程 | test:browser 通过：真实创建、朋友投稿、匿名约定保密、署名转义、拆信、回应返回、恢复、回顾及 PNG 海报下载 |
| 双浏览器双人收集 | test:magic:browser 通过：两端完成三个约定、烟花、三枚纪念章、双方金徽章、刷新持久化、雪人引导及签文 |
| 首屏与响应式 | test:layout 通过：全部 24 礼物首屏可见、桌面右侧操作、390px/320px 视口及 44px 目标、主题切换、精品预览/还原 |
| 发布编译 | npm run build 成功 |
| 生产 Cloudflare | 查询返回空部署列表；wrangler.toml 仍为占位 D1 ID，远程数据库列表仍有 10 个且没有本项目数据库。本轮未成功部署 |
| 收款 | 精品包装是明确标注的风格预览，没有接入支付或完成购买验收 |

所有当前应用流程测试连接的是实际本地 Pages Functions 与本地 D1，未用模拟 API 代替。为测试节后回顾与全门状态，部分临时本地日历调整为往年；测试结束后删除其临时日历。上一组测试结束后曾仅清空本地请求限流计数，避免同一台机器连续执行多组验收撞到限流；限流逻辑并未关闭。

移动端证据来自 Chromium 浏览器视口，不等于 iPhone、Android 实机和真实跨网络分享验收。未声称生产容量、真实支付或真实用户留存已经验证。

## 本轮美术纠正

旧几何小镇和树已从 live winter-scene.js 删除，旧雪人改用新生成的 /art/lumi-refined.webp；原雪人 SVG 移出 public。新生成的小镇 /art/village-diorama.webp 配有按真实数据变化的 24 灯与 24 饰品图层，既保留成长逻辑，又替换了粗糙画面。原图和完整提示词见 village-art-prompts.json。

当前截图：docs/previews/luxury-calendar-mobile.png、docs/previews/luxury-calendar-desktop.png。导出的实际海报：docs/previews/keepsake-poster.png。

新增第二屏引导验收：test:guide 通过真实截图加载、四步 CTA、锚点定位、放大图片、试写校验和转义、零 API 写入以及 390/320px 排版。test:layout 回归通过，构建成功。截图来源与捕获方法见 HOW_IT_WORKS.md。

新增第三屏价值卡片：test:benefits 通过六卡、图标、全部入口、隐私/约定文案、真实海报加载、创建聚焦、零预览 API 写入、390/320px 排版。构建通过；前两屏的 guide/layout 回归检查通过。

新增就近 Help 与图案统一：test:help 通过首页/主人/好友操作、口令恢复衔接、折叠问答、Esc 和焦点恢复、320/390px、始终可见的底部 CTA 与无界面 emoji 检查。test:browser 通过新 SVG 回应的双浏览器往返与完整主流程；test:layout、test:guide、test:benefits 回归通过，build 编译成功。详见 HELP_AND_ICONS.md。

本次图案更新后，test:magic:browser 也已重跑通过：两端各自确认、烟花、三个章、双方合成金徽章、刷新保留、签文、小雪人和移动布局。capture:guide 已重新导出四张实际页面图。

四步主次与主题插画纠正：主标题改为 Four simple steps to your Christmas calendar，氛围句降为辅助小字，四步标题改为明确动作。新增三枚实物质感透明 WebP 插画（合计约 29 KiB），替换主题选择的线图标。test:guide 验证 1280/813/390/320px 的文字层级；test:layout 验证三枚图片加载、三种主题切换、813px 操作区及既有首屏/手机布局；两项通过，build 通过。capture:guide 已重拍真实截图。

新增 Pricing 页面：test:pricing 通过 /pricing 直达与服务端元数据、$0 免费/精品预览真实说明、四档宽度及可见手机导航、创建与 Help、无预览写入、实际试换/还原、原日历回流、刷新及前进后退。纸色面板标题颜色和 FAQ 按钮对齐已纠正并验证。test:help、test:layout 回归通过，build 成功；四步真实截图同步更新。本次仍为本地交付，未接支付或发布生产域名。

Waffo Pancake 在线销售（当前仍关闭）：已固定官方 SDK 0.29.0，新增 0005 本地迁移、整本装饰服务端下单、订单状态查询、RSA 回调验证、D1 去重事务、退款撤销和主人/好友持久展示。test:commerce 使用真实本地 D1、SDK 验签本地样本，远端会话为替身；test:commerce:browser 使用明确的本地已付订单样本，未发生真实支付。两项通过。test:pricing 对标金额与页面回流通过；免费 test:browser 回归通过；build 通过。商户配置、测试商品和真实 Waffo 沙盒回调未完成，雪花钱包/单封付费包装未实现，不能据此对外宣称付费闭环已上线。详见 WAFFO_INTEGRATION.md。
