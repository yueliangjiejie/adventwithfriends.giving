const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const base = process.env.TEST_URL || 'http://localhost:8788';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local test database.');
const beatUrl = fs.readFileSync('tests/fixtures/beatmaker-share-url.txt', 'utf8').trim();
(async () => {
  const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }); let id, ownerKey;
  try {
    const owner = await browser.newPage({ reducedMotion: 'reduce' }), guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = []; for (const p of [owner, guest]) p.on('pageerror', error => errors.push(error.message));
    await owner.goto(base); await owner.locator('#owner-name').fill('Music link test'); await owner.locator('.create-cta').click();
    await owner.locator('#delete-calendar').waitFor(); id = new URL(owner.url()).pathname.split('/').pop();
    ownerKey = await owner.evaluate(id => localStorage.getItem(`hf-owner-${id}`), id);
    await guest.goto(`${base}/calendar/${id}`); await guest.locator('[data-door="24"]').click();
    await guest.locator('#note-body').fill('A little beat for our cocoa night.'); await guest.locator('#author-name').fill('A friend');
    await guest.locator('.music-maker-link').evaluate(e => e.closest('details').open = true);
    const link = guest.locator('.music-maker-link'); assert.equal(await link.getAttribute('href'), 'https://aibeatmaker.org/#studio');
    assert.equal(await link.getAttribute('target'), '_blank'); assert.match(await link.getAttribute('rel'), /noreferrer/);
    // Intercept the external destination: this test verifies navigation without changing another site.
    await guest.context().route('https://aibeatmaker.org/**', r => r.fulfill({ contentType: 'text/html', body: '<title>BeatMaker external editor</title><h1>Beat editor</h1>' }));
    const popup = guest.waitForEvent('popup'); await link.click(); const external = await popup;
    await external.waitForLoadState(); assert.equal(external.url(), 'https://aibeatmaker.org/#studio'); await external.close();
    assert.equal(await guest.locator('#note-body').inputValue(), 'A little beat for our cocoa night.');
    assert(beatUrl.length > 300 && beatUrl.length <= 4096); await guest.locator('#music-link').fill(beatUrl);
    await guest.locator('#note-form button[type="submit"]').click(); await guest.locator('#reread-my-note').click();
    assert.equal(await guest.locator('.playlist-link').getAttribute('href'), beatUrl);
    assert.match(await guest.locator('.playlist-link').innerText(), /their beat on BeatMaker/);
    const writer = await guest.evaluate(() => localStorage.getItem('hf-writer'));
    const publicView = await (await fetch(`${base}/api/calendars/${id}`)).json();
    assert.equal(publicView.doors[23].note, null); assert(!JSON.stringify(publicView).includes(new URL(beatUrl).searchParams.get('beat')));
    const ownerView = await (await fetch(`${base}/api/calendars/${id}`, { headers: { authorization: `Bearer ${ownerKey}` } })).json();
    assert.equal(ownerView.doors[23].note, null, 'future music stays sealed from the maker');
    async function send(url, door = 1, status = 400) {
      const response = await fetch(`${base}/api/calendars/${id}/notes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ door, writerToken: writer, sticker: '🎁', body: 'A short rhythm for you.', authorName: 'A friend', playlistUrl: url }) });
      assert.equal(response.status, status, await response.text());
    }
    for (const url of ['https://aibeatmaker.org/', beatUrl.replace('aibeatmaker.org', 'aibeatmaker.org.evil.test'), beatUrl.replace('https:', 'http:'), beatUrl.replace('aibeatmaker.org/', 'aibeatmaker.org/account/'), 'https://aibeatmaker.org/?beat=<script>', beatUrl + '&beat=duplicate', 'javascript:alert(1)', beatUrl + 'A'.repeat(4096)]) await send(url);
    const beatState = JSON.parse(Buffer.from(new URL(beatUrl).searchParams.get('beat'), 'base64').toString('utf8'));
    let encoded;
    for (let i = 0; i < 3; i++) { beatState.title = `${'x'.repeat(i)}Christmas 🎄`; encoded = Buffer.from(JSON.stringify(beatState)).toString('base64'); if (/[+/]/.test(encoded)) break; }
    assert(/[+/]/.test(encoded));
    const unicodeBeatUrl = `https://aibeatmaker.org/?beat=${encodeURIComponent(encoded)}`;
    await send(unicodeBeatUrl, 1, 200);
    await send('https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV?tracking=discard', 2, 200);
    await owner.reload(); await owner.locator('[data-door="1"]').click(); await owner.locator('.playlist-link').waitFor();
    assert.equal(await owner.locator('.playlist-link').getAttribute('href'), unicodeBeatUrl);
    assert(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errors, []);
    console.log('PASS: safe external editor tab preserves draft; actual 1,426-character BeatMaker share URL round-trips; future link sealed from maker/visitors; author reread and unlocked owner link work; unsafe hosts/protocols/paths/oversized input rejected; Spotify remains supported. External navigation in this test is a stub, not music generation.');
  } finally {
    if (id) assert((await fetch(`${base}/api/calendars/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${ownerKey}` } })).ok);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
