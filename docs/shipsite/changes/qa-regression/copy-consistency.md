# 付费装饰文案一致性比对

- 对照源（事实源）：`public/pricing.html`
- 被检面：`public/faq.html`（可见问答与专节、JSON-LD）、`public/index.html`（首屏付费说明）、`public/styles.css`（首页 JS 视图板脚提示）、`public/help.js`（精品答案）
- 基准提交：24547e223384b5597bd0996f6539abd6f67b88bc
- 判定口径：商品名、金额、计费方式（one-time）、适用范围（per calendar / per note / pack 档位）与可用性（checkout 未开放、未收款、免费范围保留）必须逐项一致；允许按版面压缩措辞，不允许矛盾或新价格。

## A. 定价页事实源（摘录）

- 精品卡：`Velvet &amp; Gold`；`$7.99`；`One-time price · one calendar · checkout not open`；特性 `Embossed emerald wrapping` / `Gold ribbon and embossed Christmas patterns` / `A coordinated look for all 24 gifts`；披露 `Live checkout is not open`、`No real payment is collected yet.`
- 整本装饰目录行：`Velvet &amp; Gold look for all 24 gifts on one calendar` — `$7.99`
- 单封包装目录：`Gold foil $2.99` / `Frosted $4.99` / `Northern lights $9.99` / `Deluxe: choose snow globe, gingerbread house, royal gift, flying reindeer, hot cocoa or candle wreath $19.99`
- 雪花钱包目录：`20 snowflakes $4.99` / `45 snowflakes $9.99` / `100 snowflakes $19.99`
- 规则句：`Snowflakes are used only after a note is successfully sent.`；`Snowflakes have no expiry, are not transferable and cannot be cashed out.`；`The complete core calendar costs $0.`；`Prices are one-time amounts in US dollars. Live checkout is not open yet.`；`Each friend can fill up to three doors per browser identity.`
- styles.css 新增块注释自述：`Paid copy mirrors public/pricing.html (Velvet & Gold, $7.99 one-time per calendar, checkout not open, free notes/play stay included).`

## B. FAQ 可见文案对照 A

- 付费问答：`The <strong>Velvet &amp; Gold</strong> look wraps all 24 gifts on one calendar for a one-time <strong>$7.99</strong>.`；`Live checkout is not open yet and no payment is collected.`；链接 `See the full pricing and current availability.` → `/pricing`
- 专节条目一：`Velvet &amp; Gold — embossed emerald wrapping, gold ribbon and a coordinated look for all 24 gifts on one calendar, $7.99 one time.`（与精品特性逐词对应）
- 专节条目二：`Gold foil $2.99, Frosted $4.99, Northern lights $9.99, or Deluxe with one chosen scene (snow globe, gingerbread house, royal gift, flying reindeer, hot cocoa or candle wreath) $19.99.`（与目录逐项一致）
- 专节条目三：`Snowflake packs — 20 for $4.99, 45 for $9.99 or 100 for $19.99, spent only after a note is successfully sent.`（价格与消耗规则一致；`no expiry / not transferable / cannot be cashed out` 细则仅定价页详述，FAQ 未复述、无冲突）
- 专节收束：`Live checkout is not open yet. No payment is collected and nothing is charged. The free calendar keeps all 24 doors, private notes and shared play; optional styles change appearance only.`
- 首题：`Optional gift wrapping and visual extras are separate one-time purchases, and live checkout is not open yet.`

结果：PASS（名称、五个价位、场景清单、计费方式、可用性全部一致；无新价格、无矛盾）。

## C. 首页首屏对照 A

- index.html hero：`Optional extra: <strong>Velvet &amp; Gold</strong> — a $7.99 one-time price gives all 24 gifts on one calendar embossed emerald wrapping with a gold ribbon. Checkout is not open yet; notes, themes and shared play stay free.` + `See optional prices →` → `/pricing`（`data-pricing-link`）
- styles.css `.home-page .board-foot::after`：`✦ Optional: Velvet & Gold wrap for all 24 gifts — $7.99 one-time per calendar. Checkout is not open yet; notes, themes and shared play stay free.`

逐项核对：名称 ✓；$7.99 ✓；one-time ✓；per calendar（单本日历）✓；全部 24 礼物 ✓；emerald wrapping + gold ribbon ✓；checkout 未开放 ✓；免费范围保留 ✓（与定价页 `Free notes and shared adventures stay included.` 同义）。
非阻塞观察：hero 句 `gives all 24 gifts on one calendar embossed emerald wrapping` 语法略拗口，事实无误。
结果：PASS。

## D. FAQ JSON-LD 对照 A

第 13 题答案：`The Velvet and Gold look wraps all 24 gifts on one calendar for a one-time $7.99. Individual note wraps (Gold foil $2.99, Frosted $4.99, Northern lights $9.99, Deluxe $19.99) and snowflake packs ($4.99 to $19.99) are planned as one-time prices in US dollars. Live checkout is not open yet and no payment is collected. Free notes and shared play stay included.`

- JSON 内 `Velvet and Gold` 不用 `&`（避免转义），与可见版 `Velvet &amp; Gold` 等价
- 全部金额、档位区间 `($4.99 to $19.99)`、`one-time`、`in US dollars`、禁付与免费口径与 A 一致
- 首题答案含 `live checkout is not open yet`，一致

结果：PASS。

## E. 单封笔记包装对照

定价页与 FAQ 专节条目二逐项一致（见 A/B）；定价页兑换细则 `Buy one wrapping credit for one note, or spend 5 / 8 / 12 snowflakes for Gold foil / Frosted / Northern lights.` 未在 FAQ 复述（无冲突）。结果：PASS。

## F. 雪花钱包对照

定价页 `20/45/100 → $4.99/$9.99/$19.99` 与 FAQ 同价位一致；消耗规则同句（见 A/B）。结果：PASS。

## G. 免费范围口径（跨表面）

- pricing：`$0`；`Free to create &amp; enjoy`；`Each friend can fill up to three doors per browser identity.`
- faq：`Creating, sharing and using the whole core calendar is free. No account, app download or payment is needed.`；`Each browser identity can fill up to three gifts per calendar`
- index：`✓ Free · No app · No sign-up`；`Creating and sharing the core calendar is free. No account, download or payment is needed.`
- help.js：`The colorful calendar, notes and shared adventures are free.`（与 FAQ 专节首句同文）；`Purchases are not open, and trying the preview does not charge you.`（与定价 `Live checkout is not open` / `No real payment is collected yet` 口径一致）

结果：PASS。

## 总判定

PASS —— 五个价位（$7.99 / $2.99 / $4.99 / $9.99 / $19.99）、商品名（Velvet & Gold、Gold foil、Frosted、Northern lights、Deluxe、snowflake packs）、计费方式（one-time）、适用范围与可用性（checkout not open、no payment collected、免费范围保留）在 FAQ（可见文案与 JSON-LD）、首页首屏、首页 JS 视图与定价页之间完全一致；未发现矛盾或新增价格。首页 hero 为压缩措辞（观察见 C），非阻塞。
