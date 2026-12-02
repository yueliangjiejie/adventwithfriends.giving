# Holiday Friends gift icon

The approved identity is the existing **cranberry-red gift with a golden bow**, exactly matching docs/art-originals/gifts/cranberry.png and the user-supplied artwork. The old star/snowflake mark has been replaced in the live header and favicon.

## Delivered assets

- favicon.svg: SVG container embedding the 192px bitmap, preserving the approved textured artwork. This is not a vector redraw.
- favicon-16/32/48/64/96/192/512.png: transparent PNG derivatives with consistent artwork bounds and padding.
- favicon.png: 96px fallback alias.
- favicon.ico: multi-image container holding 16px, 32px and 48px PNGs.
- apple-touch-icon.png: opaque 180px square, with no pre-rounded corners.
- icon-maskable-512.png: opaque square with extra safe-area padding for Android masks.
- site.webmanifest: app name and platform icon entries; no offline/service-worker behavior is claimed.

## Wiring

The homepage, calendar SPA and independent privacy/help document reference this icon family. The live header uses the same 96px derivative, displayed at 32px. WebSite publisher logo metadata uses the 512px derivative. Static references use cache revision `20261203-gift1`; the ICO root remains a conventional unversioned fallback.

## Generation and verification

`npm run icons:generate` uses a browser canvas to create technical derivatives of the approved original. It crops only surrounding transparent padding, performs staged downscaling and retains the red/gold artwork. The source bounds and parameters are recorded in icon-generation.json. Set PLAYWRIGHT_MODULE when using an existing Playwright installation.

`npm run test:icons` checks actual local HTTP MIME types and SHA-256 against the generated files, icon references on both HTML entries, decoded PNG dimensions and red/gold pixels, the three ICO directory entries, manifest metadata, logo structured data, and the header at 390px/320px. It passes. The release build also passes. Opaque corner pixels of the Apple/maskable icons and the ICO dimensions were separately inspected.

Visual proof: docs/previews/gift-icon-set.png. Exact file hashes: docs/icon-checksums.json.

These checks are local. Production publication and cache checks remain part of the blocked production launch; the D1 quota constraint has not been resolved by changing icons.

## 名称统一（2026-12-03）

用户确认页头显示 Advent Friends，功能副标题 Friends Advent Calendar，页面标题 Free Advent Calendar With Friends | Advent Friends，首屏 H1 为 Create an Advent Calendar With Friends。网站结构化数据、隐私页、Pricing、桌面图标名称、分享标题和纪念海报同步。礼物图标本体不变；Manifest 使用 brand2 版本引用，分享 PNG/SVG 使用项目已有礼物与深绿背景重新渲染。内部 Cloudflare 项目名、数据库名与浏览器凭据键未改。

可编辑分享源为 public/share-card.svg，通过 scripts/render-share-card.cjs 输出 1200×630 PNG；命令 npm run share:render。名称、完整 H1、不溢出/不重叠及旧图标资产校验已纳入 test:icons。截图 docs/previews/advent-friends-813.png 和 advent-friends-390.png。
