# BeatMaker music links — 2026-12-06

The note form opens `https://aibeatmaker.org/#studio` in a separate tab with `noopener noreferrer`. Users choose “Copy share link” there and paste it into the music field. This is an external two-bar rhythm editor, not a full-song AI generation integration. No credentials, note text or calendar ID are passed to the editor link.

The existing `playlist_url` TEXT field also stores a BeatMaker share URL. HTTPS, exact host `aibeatmaker.org`, root path and one `beat` parameter are required; credentials, custom ports, fragments, other paths and inputs over 4096 characters are rejected. The beat parameter uses UTF-8/Base64; standard `+`, `/`, padding and URL-safe variants are retained through percent-encoding. Spotify and Apple Music playlist handling is unchanged. Music links remain hidden behind the same server-side note/date permissions and open externally without hosting or autoplaying music here.

Verification: the real editor’s default “Copy share link” produced a 1,426-character URL, exceeding the previous 300-character limit. A renamed shared pattern restored its title in the real editor. `test:music-links` covers draft preservation during external-tab navigation, long-link persistence, Unicode/Base64 characters, author reread, future-door privacy, unsafe URL rejection and Spotify compatibility. The test intercepts external navigation; it does not generate or purchase audio. Its fixture is a public rhythm share URL, not an access credential. Only this calendar project was modified.

Source: [BeatMaker](https://aibeatmaker.org/), checked December 6, 2026. Its current public description and editor identify a two-bar rhythm tool with MIDI/WAV export and share links.
