# 当前运行与验收记录

## 最新复核（2026-12-03）

- GitHub 仓库 yueliangjiejie/adventwithfriends.giving 已确认私有，main 在本轮开始时与本地 f0dff4e 一致；提交作者已关联 yueliangjiejie。
- Pages 已有生产部署，holiday-friends-advent.pages.dev 返回 200，标题为 Advent Friends。D1 真实 ID 已配置，远程迁移查询无待应用项。
- adventwithfriends.giving 和 www 的 Pages 绑定仍为 Pending，明确错误 CNAME record not set。当前域名请求超时，未声称正式域名可用。
- 本轮重拍四步引导与纪念海报；修复截图脚本和浏览器用例中的旧按钮定位，字号检查改为校验自托管字体，标题检查按真实裁切行为判断。
- 本地构建、字号、四步引导、品牌图标和完整浏览器流程通过。测试使用本地 D1，未创建生产测试留言。
- 新增 test:api 原主人与恢复身份投稿 403、门计数不变回归，通过。test:release 验证干净发布允许、`public/_seed.html` 与占位 D1 拒绝，通过。字体检查与构建再次通过。
- 当前生产与最新不可变部署的 `/_seed.html` 为 404；最早 d95d322d 部署为旧 SPA 200 回退，与随机无效路径响应字节完全相同，无内联脚本或主人身份注入标记。没有历史完整访问日志，不能认定从未被外部访问。
- 更新美国市场评审：标记历史发现与当前完成状态，撤回未经数据支持的邀请转化率、季节营收断言与绝对法律适用判断；保留视觉付费对照、静态价格正文、埋点等未完成事项。
- Waffo 销售未开放；本轮没有修改支付配置或声称完成真实付款。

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
