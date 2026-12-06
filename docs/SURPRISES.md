# Christmas surprises — 2026-12-06

Try `/play`: clearly labeled local practice, without a bootstrap page or privileged identity. It can also create a real friends calendar or a separate story calendar. In a friends calendar, guests can add voice, playlist and kindness invitations in the note form; the maker can start a sweater party beneath the gift wall.

## Storage and permission

- `VOICE` binds the private R2 bucket `advent-friends-voice`. There is no public bucket domain or presigned upload credential in the client. Pages accepts canonical 16 kHz, mono, 16-bit PCM WAV through an authenticated upload endpoint, streams a bounded body and validates the RIFF header and sample length. At most 960,044 bytes / 30 seconds per note. One recording per note, attached by its writer within ten minutes and before opening. No arbitrary file uploads.
- Voice playback requires the original writer identity, or maker identity plus unlocked/opened door. Playback tickets expire in five minutes. Responses use private/no-store, nosniff and no-referrer. Removing the recording deletes the object and tickets. Calendar deletion removes its recordings. Already received audio cannot be recalled from someone’s device.
- Reports use the existing note report flow, covering voice as well as text. The maker/writer has an immediate remove-recording control; unresolved reports can be sent to the public support address with a calendar link. No automated speech moderation is claimed.
- Calendar deletion sets a deleting flag before collecting audio keys. New reservations and playback are blocked during deletion; an in-flight upload checks that flag again before becoming ready and removes its object if deletion has begun. If R2 deletion fails, the authenticated maker can retry the calendar delete.
- D1 migration `0008_surprise_games.sql` adds voice metadata/tickets, kindness metadata, poll votes and story mode/votes. The original 24 friend doors remain unchanged in friends mode.

## Play rules

- Sweater voting has three original SVG illustrations. The reveal day is set once, in the maker’s time zone. Votes are scoped to browser identity; changing a vote replaces it. Counts stay server-side until the reveal. Clearing storage can form a new identity; no verified-person voting is claimed. There are no prizes.
- The story is original fiction in `functions/_lib/christmas-story.js`, kept on the server. Each date reveals a chapter. A chapter’s two choices determine the next chapter’s opening paragraph, while its main plot remains authored. Choices close when the next day opens; a tie/no votes follows path one. Original private friend notes are not part of the story. Read progress is local to the device.
- Kindness choices include free actions and one optional official charity external link. The site does not collect donations, verify them, promise a tax benefit, take a commission or claim a partnership. Saving a kind moment is not evidence of a donation.
- Spotify and Apple Music are external playlist links only. URL validation strips tracking queries. Music is not hosted or embedded.

## Sources checked

- [Cloudflare R2 binding API](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/) and [presigned URL guidance](https://developers.cloudflare.com/r2/api/s3/presigned-urls/). We use the binding through the application API, avoiding separate S3 keys and public object URLs.
- [Spotify embeds](https://developer.spotify.com/documentation/embeds); first release uses external links.
- [Feeding America ways to give](https://www.feedingamerica.org/ways-to-give) links to its [official giving page](https://give.feedingamerica.org/a/donate). Verified 2026-12-06. No donation transaction was made during checking.
- [FTC giving guidance](https://consumer.ftc.gov/articles/giving-charity). No assertions about this product’s donation conversion or American cultural preference are made.

The sweater art and story were written for this project. No competitor artwork, licensed music or third-party story was copied.

## Checks

`npm run test:surprises` exercises R2 upload limits, privacy, expiry, reporting, removal, one-browser votes, sealed results and all 24 story chapters. With `WRANGLER_BIN=./node_modules/wrangler/bin/wrangler.js` on localhost, it also moves only its temporary calendars into the previous year to check date transitions, then deletes them. No clock bypass exists in the public API.

`npm run test:surprises:browser` records from Chromium’s fake microphone, uploads, replays and removes audio; checks the real charity link, starts/votes in a sweater party and creates/chooses in a story calendar. Screenshots go to ignored `test-results/surprises/`. Automated Chromium checks do not establish Safari/iPhone or physical microphone compatibility. Text remains available if a browser cannot record.
