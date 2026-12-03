// Type-scale lint: the 7-step ladder is the contract, 11px is the floor, and only eyebrows and
// the footer legal line may sit on the floor. Runs without a browser so it can gate a deploy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS_DIR = path.resolve(__dirname, '..', 'public');
const FILES = ['styles.css', 'luxury.css', 'gift-board.css', 'how-it-works.css', 'why-play.css', 'help.css', 'pricing.css'];
const TOKENS = ['--fs-display', '--lh-display', '--fs-h3', '--lh-h3', '--fs-body', '--lh-body', '--fs-body-s', '--lh-body-s', '--fs-label', '--lh-label', '--fs-eyebrow', '--lh-eyebrow', '--fs-legal', '--lh-legal'];
// Glyphs inside fixed-size boxes are decoration, not text: the tick in a 12px dot and the
// sticker inside the 14-22px seal of the 56.5px gift.
const GLYPH_SELECTORS = ['.theme-check', '.compact-themes .theme-check', '.gift-note-seal'];
const FLOOR_SELECTORS = ['.eyebrow', '.site-footer'];

const rules = [];
for (const file of FILES) {
  const text = fs.readFileSync(path.join(CSS_DIR, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of text.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) rules.push({ file, selector: match[1].trim(), body: match[2] });
}

// 1. the ladder exists
const root = rules.find((rule) => rule.selector.includes(':root'));
assert(root, 'styles.css must define the type ladder on :root');
for (const token of TOKENS) assert(root.body.includes(token + ':'), `missing type token ${token}`);

// 2. nothing readable is below the floor; only the documented glyph exceptions may be
const tooSmall = [];
const glyphUses = [];
const floorUses = [];
for (const rule of rules) {
  const isGlyph = GLYPH_SELECTORS.some((s) => rule.selector.split(',').some((part) => part.trim() === s));
  for (const decl of rule.body.split(';')) {
    const match = decl.match(/^\s*font(?:-size)?\s*:\s*(.+)$/);
    if (!match) continue;
    for (const px of match[1].matchAll(/(\d+(?:\.\d+)?)px/g)) {
      const value = Number(px[1]);
      if (value < 11 && isGlyph) glyphUses.push(`${rule.file} ${rule.selector} -> ${value}px`);
      else if (value < 11) tooSmall.push(`${rule.file} ${rule.selector} -> ${value}px`);
      else if (value === 11) floorUses.push({ ...rule, decl: decl.trim() });
    }
  }
}
assert.deepEqual(tooSmall, [], `font sizes below the 11px floor:\n${tooSmall.join('\n')}`);

// 3. the 11px tokens are reserved for eyebrows and footer legal text
assert.match(root.body, /--fs-eyebrow:11px/, 'the eyebrow token must be 11px');
assert.match(root.body, /--fs-legal:11px/, 'the legal token must be 11px');
const isFloorSelector = (selector) => selector.split(',').some((part) => /\.eyebrow$/.test(part.trim()) || /\.site-footer$/.test(part.trim()));
const illegalFloor = [];
for (const rule of rules) {
  if (rule.selector.includes(':root')) continue;
  for (const match of rule.body.matchAll(/font(?:-size)?\s*:\s*([^;]*)/g)) {
    if (/var\(--fs-(eyebrow|legal)\)/.test(match[1]) && !isFloorSelector(rule.selector)) illegalFloor.push(`${rule.file} ${rule.selector} -> ${match[1].trim()}`);
    if (/(\d+)px/.test(match[1]) && Number(RegExp.$1) === 11 && !isFloorSelector(rule.selector)) illegalFloor.push(`${rule.file} ${rule.selector} -> ${match[1].trim()}`);
  }
}
assert.deepEqual(illegalFloor, [], `11px is only allowed on eyebrows and footer legal text:\n${illegalFloor.join('\n')}`);
const floorRuleCount = rules.filter((rule) => isFloorSelector(rule.selector) && /--fs-(eyebrow|legal)/.test(rule.body)).length;

// 4. every eyebrow shares one tracking value
const trackings = new Set();
for (const rule of rules) {
  if (!rule.selector.includes('eyebrow')) continue;
  for (const match of rule.body.matchAll(/letter-spacing\s*:\s*([^;]+)/g)) trackings.add(match[1].trim());
}
assert.deepEqual([...trackings], ['.12em'], `eyebrows must share one letter-spacing, found ${[...trackings].join(' / ')}`);

// 5. self-hosted fonts are loaded from the head and their preload targets exist
const styles = fs.readFileSync(path.join(CSS_DIR, 'styles.css'), 'utf8');
assert(!styles.includes('@import'), 'styles.css must not @import fonts: it serialises the render path');
const index = fs.readFileSync(path.join(CSS_DIR, 'index.html'), 'utf8');
assert(index.includes('rel="stylesheet" href="/fonts.css"'), 'index.html must load the self-hosted font stylesheet');
const fonts = fs.readFileSync(path.join(CSS_DIR, 'fonts.css'), 'utf8');
assert(!/https?:\/\//.test(fonts), 'fonts.css must not request remote fonts');
assert(fonts.includes('font-display: swap'), 'self-hosted fonts must allow fallback text while loading');
const preloads = [...index.matchAll(/<link[^>]*rel="preload"[^>]*href="(\/fonts\/[^"?]+)"[^>]*as="font"/g)];
assert(preloads.length >= 2, 'preload the first-paint body and heading fonts');
for (const [, file] of preloads) assert(fs.existsSync(path.join(CSS_DIR, file.slice(1))), `missing preloaded font ${file}`);

console.log(`PASS: ${TOKENS.length} type tokens, 0 readable sizes under 11px, ${glyphUses.length} documented glyph exceptions, 11px tokens used only by ${floorRuleCount} eyebrow/footer rules, one eyebrow tracking, fonts loaded from <head>.`);
