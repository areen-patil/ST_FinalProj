# ShopEase - Bug reports (reference solution)

The application was built by the course team, so defects are few. Honest record of what the suite found or what was fixed during development:

## BUG-001 - Malformed JSON request body returns 500 instead of 400
| Field | Value |
|---|---|
| Severity | Low-Medium (wrong status code, noisy server log; no data impact) |
| Found by | TC-NEG-B12 (bypass technique: send a request the UI can never produce) |
| Steps | `POST /api/auth/login` with header `Content-Type: application/json` and body `{"email": ` |
| Expected | `400 Bad Request` with a clear message |
| Actual | `500 Internal server error`; stack trace printed on the server (the global error handler ignored the status set by `body-parser`) |
| Fix | Error handler in `server/src/app.js` now passes through 4xx errors (`Malformed JSON body`) |
| Status | Fixed; TC-NEG-B12 passes on Chromium, Firefox and WebKit |

## NOTE-001 - Navbar showed the old name after a profile update (found while writing TC-PROF-01, before running it)
The profile page saved the new name to `localStorage` but the navbar kept the old one until a reload. Fixed by a `session-changed` event the navbar listens to. TC-PROF-01 now asserts the navbar updates.

## Test-code defect (not an app bug)
TC-AUTH-20 first failed because the test reloaded the page before the login redirect finished (a race in the test). Fixed by waiting for the logged-in state before reloading. Lesson for students: a failing test is not automatically an app bug - confirm by reproducing manually.

## Latest full run
Chromium + Firefox + WebKit: **408 / 408 passed** (136 tests x 3 browsers), about 22 minutes.

## Ideas for extra defects (if you want students to find real bugs)
Seed deliberate defects, for example: skip the stock restore on cancel, allow `FLAT50` below the minimum, forget the ownership check on `GET /orders/:id`, accept 9-digit phones server-side. Each maps to existing tests that would then fail.
