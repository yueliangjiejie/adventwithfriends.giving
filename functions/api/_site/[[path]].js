// The dedicated site-measurement route family. functions/api/_site/events.js
// keeps the exact /api/_site/events match and the implementation; this
// catch-all puts every other path under /api/_site/ on the same handler, so
// the intake can no longer fall through to the generic API and answer 404:
// a valid POST records the event, a refused body answers 400 and another
// method answers 405 — never a silent miss.
import { onRequest } from "./events.js";

export { onRequest };
