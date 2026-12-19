# Third-party notices

## gifenc 1.0.3

The Wish Tree uses [gifenc](https://www.npmjs.com/package/gifenc/v/1.0.3) for browser-side animated card export. [MIT license](vendor/gifenc-1.0.3/LICENSE.md).

## MediaPipe Tasks Vision 0.10.14

The Christmas Wish Tree loads the unmodified [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.14) browser module and WebAssembly runtime on camera opt-in. See the [Apache 2.0 license](vendor/mediapipe-0.10.14/LICENSE).

The [Gesture Recognizer model](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task) is served from the same versioned directory. The local copy from the [Baidu CDN](https://resource-static.cdn.bcebos.com/common/gesture_recognizer.task) matches the original model.

## Tabler Icons v3.31.0 — MIT

Source: https://github.com/tabler/tabler-icons/tree/v3.31.0
License: https://github.com/tabler/tabler-icons/blob/v3.31.0/LICENSE

Downloaded unmodified outline SVGs: home, christmas-tree, gift, star, snowflake, bell, link, lock-heart, heart-handshake, photo, help, key, mail, cookie, mug, heart, sock, candy, mood-happy, flag, trash, check.
The local sprite combines their SVG bodies into symbols; gift and star are used in the village and gift reveal. The benefit section, help dialog, theme choices, stickers and reactions use the same local SVG family. Stored emoji tokens remain API values only.
Copyright and full MIT permission notice: [vendor/tabler/LICENSE](vendor/tabler/LICENSE).

## canvas-confetti 1.9.3 — ISC

Source: https://github.com/catdad/canvas-confetti
Exact distributed code: https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js
Exact distributed license: https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/LICENSE

Locally bundled unmodified browser build. Used for the short gift-unwrapping particle burst.
Copyright and full ISC permission notice: [vendor/confetti/LICENSE](vendor/confetti/LICENSE).

The village composition, houses, tree, ornament placement, wrapping paper, and CSS choreography are project-authored. No third-party game scene, music, or sound recording is bundled.

## Waffo Pancake TypeScript SDK 0.29.0 — MIT

Server-side payment integration only; no merchant credentials are shipped to the browser.
Source: https://github.com/waffo-com/waffo-pancake-sdk-ts
Package: @waffo/pancake-ts@0.29.0
Copyright and complete license: [vendor/waffo/LICENSE](vendor/waffo/LICENSE).
