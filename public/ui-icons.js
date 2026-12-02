// Stored sticker/reaction values stay compatible; artwork is rendered as local SVG.
const stickerArtwork = {
  '🎁': ['gift', 'Christmas gift'], '🍪': ['cookie', 'Gingerbread cookie'],
  '☕': ['mug', 'Cozy cocoa'], '⭐': ['star', 'Christmas star'],
  '❤️': ['heart', 'A little love'], '🧦': ['sock', 'Christmas stocking']
};
function uiIcon(name, className = '') {
  return `<svg class="ui-icon ${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/vendor/tabler/sprite.svg#${name}"/></svg>`;
}
function stickerLabel(value) { return (stickerArtwork[value] || stickerArtwork['🎁'])[1]; }
function renderSticker(value) {
  const [icon, label] = stickerArtwork[value] || stickerArtwork['🎁'];
  return `<span class="illustrated-sticker sticker-${icon}" role="img" aria-label="${label}">${uiIcon(icon)}</span>`;
}
function helpButton() {
  return `<button class="nearby-help" data-help aria-haspopup="dialog" aria-controls="modal">${uiIcon('help')}<span>Help</span></button>`;
}
