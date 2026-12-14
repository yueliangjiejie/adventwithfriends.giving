export function playlistLink(value) {
  if (!value) return null;
  if (typeof value !== "string" || value.length > 4096) return false;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    if (url.origin === 'https://voicetosong.org' && url.pathname === '/music-gift/' && !url.search && /^#open=[a-zA-Z0-9._-]+$/.test(url.hash)) return url.href;
    const spotify = url.hostname === "open.spotify.com" && /^\/playlist\/[a-zA-Z0-9]+\/?$/.test(url.pathname);
    const apple = url.hostname === "music.apple.com" && /^\/[a-z]{2}\/playlist\/[^/]+\/pl\.[a-zA-Z0-9.-]+\/?$/.test(url.pathname);
    const beat = url.searchParams.get('beat');
    if (url.hostname === 'aibeatmaker.org' && url.pathname === '/' && !url.hash && url.searchParams.getAll('beat').length === 1 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(beat || '')) return `${url.origin}/?beat=${encodeURIComponent(beat)}`;
    return spotify || apple ? `${url.origin}${url.pathname}` : false;
  } catch { return false; }
}
