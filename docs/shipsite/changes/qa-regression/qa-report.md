# QA 回归记录：改写 /faq 内容并提升首页转化

- 变更标题：改写 /faq 内容并提升首页转化（更快上手、更愿付费）
- QA 任务：验证 faq 与首页改动无回归
- 集成基准提交：24547e223384b5597bd0996f6539abd6f67b88bc（含 FAQ 重写与首页首屏转化两个子变更的集成结果）
- 审查面：`public/faq.html`、`public/index.html`、`public/styles.css`
- 对照材料：`public/pricing.html`、`public/help.js`、`tests/calendar-first.cjs`、`tests/preview-create.cjs`、`tests/help.cjs`、`tests/pricing.cjs`、`docs/CURRENT_VERIFICATION.md`
- 文案逐条比对明细：见 [copy-consistency.md](./copy-consistency.md)

## 方法与边界

本记录为快照静态审查：付费装饰文案逐条比对、faq 链接枚举比对、测试依赖选择器重叠分析、HTML/JSON-LD 结构与编码检查。QA 代理不执行构建、浏览器套件或部署；`shipsite-check` 与各 Playwright 套件由确定性运行时在本记录之后执行并记录，本报告不代为声明其运行结果。本报告所有 PASS 均限定为静态/diff 层面结论；若运行时记录与本静态结论不一致，以运行时记录为准。

## 检查结果一览

| # | 检查项 | 结果 | 依据摘要 |
| --- | --- | --- | --- |
| 1 | FAQ 可见付费装饰文案与定价页一致 | PASS | copy-consistency.md A/B/E/F |
| 2 | FAQ JSON-LD 与定价页一致 | PASS | copy-consistency.md D |
| 3 | 首页首屏付费价值点与定价页一致 | PASS | copy-consistency.md C |
| 4 | 免费范围口径跨表面一致 | PASS | copy-consistency.md G |
| 5 | help.js 精品说明与定价页口径一致 | PASS | 现行文案与定价披露一致（copy-consistency.md G） |
| 6 | faq.html 无断链 | PASS | 全部 href 枚举比对通过（见下文） |
| 7 | 首页首屏无需滚动即可开始创建 | PASS（静态） | hero CTA 为正文首个交互元素，指向 `/#make-calendar` |
| 8 | 首页付费价值点首屏可见 | PASS（静态） | `.hero-paid-note` 紧随 CTA 行；JS 视图板脚常驻文案 |
| 9 | 首页创建入口测试无回归 | PASS（diff 层面） | 与 test:preview-create 依赖零重叠（见下文） |
| 10 | 布局/预览回归 | PASS（diff 层面） | styles.css 仅新增作用域规则，无遮挡层或固定高度；视口断言由运行时 test:layout 复核 |
| 11 | help 相关回归 | PASS（diff 层面） | help 流程依赖选择器不在变更面内；help.js 现行文案无冲突 |
| 12 | 静态页面冒烟 | PASS | 结构/编码/meta/JSON-LD 13 问 1:1 对齐 |
| 13 | shipsite-check | 运行时所有 | Required check 由确定性运行时执行并记录，不在本报告自我声明 |

总体结论：PASS（0 FAIL）。未发现付费文案矛盾、faq 断链或首页创建入口回归。

## faq.html 链接枚举（检查 6）

全部 href 按路由归并列出（出现次数）：

- `/` ×4（品牌链接、正文两处 home page、页脚）
- `/how-it-works/` ×3（导航、相关阅读、页脚）
- `/faq/` ×1（导航 aria-current，与 canonical 一致）
- `/pricing` ×5（导航、付费问答、付费专节、相关阅读、页脚；全站统一不带尾斜杠）
- `/#make-calendar` ×2（问答内 CTA、相关阅读；锚点由首页应用提供，tests/preview-create.cjs 直接导航该哈希并完成创建流程，pricing.html 亦链接同一锚点）
- `/privacy` ×2（相关阅读、页脚）
- `/about/` ×1、`/terms` ×1（页脚）
- 资源：`/favicon.ico?v=20261204-glossy`、`/favicon-96.png?v=20261204-glossy`、`/fonts.css`、`/styles.css`、`/seo-pages.css`（均与 index.html 引用一致）
- 外部：`https://plausible.shipsolo.io/js/script.js`（与 index/pricing 相同，未改动）；`mailto:hello@adventwithfriends.giving`（语法有效）
- JSON-LD 内 `https://adventwithfriends.giving/faq/` 与 canonical 相符，`/#website` 引用 index.html 的 @graph ID

结果：0 断链（静态比对；本步骤无网络抓取，线上解析由运行时冒烟覆盖）。

## 创建入口与无回归分析（检查 7–11）

test:preview-create（首页创建入口）依赖：`#owner-name`、`[data-preview-door]`、`#preview-create`、`#modal`、`.toast.visible`、`.create-cta`、`#delete-calendar`、`[data-door]` 及 `/#make-calendar` 导航。以上选择器均由首页应用脚本渲染，不在本次变更面（faq.html、index.html 静态首屏标记、styles.css 末尾新增块）定义或覆盖的范围之内。变更面接触点逐项评估：

- styles.css：末尾新增块（注释自述 `Paid copy mirrors public/pricing.html (Velvet & Gold, $7.99 one-time per calendar, checkout not open, free notes/play stay included)`）仅定义新作用域选择器 `.seo-fallback .hero-cta-row / .hero-cta / .hero-trust-line / .hero-paid-note`、`.home-page .board-foot::after`、`.home-page .mobile-create-link`（≤760px 媒体查询），未修改任何既有规则。`::after` 仅为一段 `flex:1 1 100%` 的文本行（约两行折行），无固定高度、不引入遮挡层或 pointer-events 变化；`mobile-create-link` 的 sticky 规则保持文档流内（注释明确其不会拦截 `.create-cta` 点击）。
- index.html：改动局限于 `.seo-fallback` 内新增的 CTA 行、信任行与付费说明标记；hero CTA 指向 `/#make-calendar`，与 preview-create 套件验证的哈希入口同源。`#app`、`#modal`、页脚按钮与脚本清单保持完整，未被首屏新增触及。
- faq.html：独立静态内容页，不参与创建/帮助/定价流程，仅新增指向既有路由的链接。

test:layout（tests/calendar-first.cjs）视口断言依赖的 `.gift-board`、`.create-panel`、`.gift-art` 不在变更面内；新增 CSS 无固定高度或负外边距叠加，付费提示行限制在预览板脚内部，视口表现由运行时套件复核。test:help 依赖的 `.nearby-help`、`.help-question`、`#help-continue` 交互不在变更面内；faq.html 不在 help 流程内。test:pricing 依赖的 pricing.html/pricing.js 不在本次变更面内，其静态结构及对 `/faq/` 的反向链接完好；FAQ 反向链接 `/pricing` 保持有效。

## 静态页面冒烟（检查 12）

- faq.html：13 个 `<details>` 与 JSON-LD `FAQPage` 的 13 个 `Question` 同序 1:1 对应；可见答案与 JSON-LD 答案内容一致（可见版含 `<strong>` 与弯引号排版，JSON-LD 为纯文本）。canonical、OG/Twitter 标签、description 均在且描述付费装饰；UTF-8 声明在位；HTML 内 `&` 均转义为 `&amp;`（styles.css `content` 内裸 `&` 为合法 CSS）。
- index.html：title/canonical/OG/JSON-LD @graph 保持完整；hero CTA、信任行与付费说明位于 `.seo-fallback` 顶部；四步列表与页脚未改动。
- help.js 精品答案与 FAQ 专节同句：`The colorful calendar, notes and shared adventures are free.`；恢复、丢链、三门限制、隐私、删除等问答与 help.js 对应答案无矛盾。
- 新增符号仅 `✓`、`✦`、`→`，均非 emoji 呈现字符，不触发 tests/help.cjs 的 noEmoji 检查。

## 备注

1. 首页 hero 的付费说明是定价页事实的压缩表述（产品名、$7.99 一次性、单本日历全部 24 礼物、emerald wrapping + gold ribbon、checkout 未开放、免费范围保留逐项一致），措辞非逐字复制，符合「表述与定价页一致」的验收口径；明细见 copy-consistency.md。
2. FAQ 中 `daily reminder … at 9 AM` 为行为性描述，无法在本次可读文件集内与 app.js 交叉验证（超出 Readable 范围），列为信息项，非阻塞。
3. 外部 plausible 脚本与 share-card.jpg 未做网络可达性验证（静态审查无网络）。
4. 运行时将执行 `shipsite-check` 与相关套件并记录实际结果；如与本文静态结论冲突，以运行时记录为准。
