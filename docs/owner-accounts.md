# Owner accounts & site plan

Operating plan for Advent With Friends. Production analytics tags are kept
current by Shipsite in `lib/site-config.json` under `analyticsTags`; the site
event record below is implemented by the client helper in `public/app.js` and
the intake route `functions/api/_site/events.js`.

## Events

Visits and key actions are recorded through one fire-and-forget client helper,
`reportSiteEvent(name, props)` in `public/app.js`. It POSTs
`{ name, path, props }` to `/api/_site/events` at the moment each event
happens — `page_view` when a navigation completes, key actions when they
actually happen, never on page load. Reporting failures are swallowed so
measurement never affects the page.

The route writes one row per event into the `shipsite_events` table in the
site's D1 database (binding `DB`) with columns `id` (`evt_` plus 16 hex),
`name`, `path`, `props` (JSON text) and `occurred_at`. The migration under
`migrations/` is applied to preview and production (`npm run db:local` /
`npm run db:remote`).

Reported events:

| Event | Fires when | Props |
| --- | --- | --- |
| `page_view` | A navigation completes (home, calendar, play, pricing, wallet). | — |
| `calendar_created` | A new calendar is created successfully. | `theme` |
| `note_created` | A friend's note is saved behind a door. | `door` |
| `door_opened` | The calendar maker unwraps a door for the first time. | `door` |
| `calendar_shared` | A completed native share of the calendar link. | — |
| `link_copied` | A calendar link is copied to the clipboard. | — |
| `note_reported` | A note report is submitted. | `reason` |

`props` stay small and never contain note text, personal names, tokens or
other visitor content.
