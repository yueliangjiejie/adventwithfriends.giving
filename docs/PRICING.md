# Pricing 页面与商业化入口

核对日期：2026 年 12 月 3 日（北京时间）。参考：https://adventwithfriends.com/pricing 。参考页将免费创建/分享/留言与可选包装、日历礼物分开；本项目使用自己的品牌、文案和素材，仅展示已实现或明确标注为预览的内容。

## 当前交付

- 独立路由 `/pricing`，支持直接访问、刷新、前进后退，服务端输出独立 title、description、Open Graph 标题和地址。
- 页头、页尾及右侧精品区提供 Pricing 链接；手机保持 Help 与 Pricing 可见，精品包装入口仍在日历右侧/下方操作区。
- 免费版明确 $0，列出 24 门、三主题、分享、贴纸、私密留言、约定、回应、小镇养成、每日签、纪念章/徽章及节后回顾/海报的真实功能。
- Velvet & Gold 使用现有烫金素材展示可选包装，明确 Coming soon、preview only、标出 $7.99/日历并明确尚未开售，没有虚构币包、订单或支付完成状态。
- 预览按钮返回真实日历打开精品预览弹窗，可实际试换和还原包装。从已有日历进入 Pricing 后，可在刷新后回到同一日历，浏览器主人身份保持有效。
- 创建按钮聚焦实际创建表单；独立 FAQ 回答免费范围、当前购买状态、核心功能、订阅与节后回顾；Help 仍正常工作。

用户后续已将商业化范围修正为在线付费，支付服务确定为 Waffo Pancake。已补齐雪花包/单封包装/整本装饰的真实对标价目，当前仅整本 $7.99 装饰写入了本地订单与权益链路；销售关闭，钱包与其他收费装饰尚未交付。详见 WAFFO_INTEGRATION.md 与 MONETIZATION_AND_GAMEPLAY.md。

## 核验

`npm run test:pricing` 连接真实本地 Pages/D1，检查独立页面元数据、真实免费/预览说明、1280/813/390/320px、手机导航、创建/Help、无预览写入、真实换装/还原、主人日历回流、刷新和浏览历史。也检查纸色面板文字可读性与问答切换按钮对齐。

截图：docs/previews/pricing-1280.png、pricing-390.png。代码：public/pricing.js、public/pricing.css；路由位于 public/app.js，服务端元数据位于 functions/_middleware.js。
