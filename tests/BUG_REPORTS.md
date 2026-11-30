# ShopEase - Bug reports

Record of what the suite found or what was fixed during development:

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
TC-AUTH-20 first failed because the test reloaded the page before the login redirect finished (a race in the test). Fixed by waiting for the logged-in state before reloading. Lesson: a failing test is not automatically an app bug - confirm by reproducing manually.

## BUG-002 - One cart can be turned into several orders by simultaneous checkout requests
| Field | Value |
|---|---|
| Severity | **High** (customer charged and stock removed multiple times) |
| Found by | TC-ROB-02 (concurrency / error guessing) |
| Steps | Put 1 item in the cart, then send 6 `POST /api/orders` requests at the same moment |
| Expected | Exactly one order (201); the others are refused (empty cart / conflict) |
| Actual | Several `201 Created` responses, e.g. 4 or all 6 orders from one cart; stock is reduced once per order. Reproduces in roughly half of the runs because it depends on timing |
| Cause | Checkout reads the cart, reserves stock, creates the order and only then deletes the cart - the steps are not atomic, so parallel requests all see the full cart |
| UI note | The Place-order button disables itself, so the UI test TC-E2E-24 passes; the weakness is only visible by calling the API directly |
| Suggested fix | Claim the cart atomically first (e.g. `findOneAndDelete` on the cart) or use a MongoDB transaction / idempotency key |
| Status | **Open** |

## BUG-003 - Two simultaneous registrations with the same email cause server errors
| Field | Value |
|---|---|
| Severity | Medium |
| Found by | TC-ROB-01 |
| Steps | Send 6 identical `POST /api/auth/register` requests at once |
| Expected | One `201`, five `409 Email already registered` |
| Actual | `201, 500, 500, 500, 500, 500` |
| Cause | "Does this email exist?" check and the insert are separate steps; the database's unique index rejects the later inserts and the error is not handled |
| Suggested fix | Catch duplicate-key error code 11000 and return 409 |
| Status | **Open** |

## BUG-004 - Wrong data types make the server crash with 500 instead of returning 400
| Field | Value |
|---|---|
| Severity | Medium (bad error handling, noisy logs; an attacker can probe for crashes) |
| Found by | TC-ROB-06 to TC-ROB-11 (error guessing, bypass of the UI) |
| Actual | Each of these returns **500** instead of **400**: numeric `fullName`/`street` in checkout (TC-ROB-06); `shippingAddress: null` (07); product `description` as an object (08); product price `0.005`, below the 0.01 minimum the error message promises (09); review `comment` as an object (10); profile `address` as an object (11) |
| Cause | Validation checks length or presence but not the data type, and some rules exist only in the database schema; the failure surfaces as an unhandled cast / TypeError |
| Suggested fix | Check `typeof` for every string field; validate the price minimum in the route; map Mongoose validation/cast errors to 400 in the error handler |
| Status | **Open** |

## BUG-005 - Passwords are silently truncated at 72 characters
| Field | Value |
|---|---|
| Severity | Medium (security) |
| Found by | TC-ROB-12 (boundary analysis on a library limit) |
| Steps | Register with an 85-character password, then log in with the same first 72 characters but a different ending |
| Expected | Login refused (401), or registration rejects over-long passwords |
| Actual | Login succeeds (200) - the bcrypt hash only uses the first 72 bytes |
| Suggested fix | Reject passwords longer than 72 bytes at registration (or pre-hash) |
| Status | **Open** |

## BUG-006 - "Session expired" redirect is sometimes lost on WebKit
| Field | Value |
|---|---|
| Severity | Low (user is still logged out and sent to login - no security impact; only the explanation message is missing) |
| Found by | TC-NEG-S08 (corrupt token) and TC-NEG-S09 (expired token) - session-data technique, cross-browser run |
| Browser | WebKit only, intermittent. 20 repeats per test: TC-NEG-S08 WebKit 19/20, TC-NEG-S09 WebKit 18/20; Chromium and Firefox 20/20. The full runs failed once each (S08 in the first run, S09 in the final run) |
| Steps | Put an invalid token in `localStorage`, open `/orders` |
| Expected | Session cleared, redirect to `/login?expired=1`, message "Session expired" |
| Actual | Session cleared, but the browser ends on `/login?next=%2Forders` without the message |
| Cause | Two requests (navbar cart count and order list) both get 401. The first clears the session and starts a full page load to `/login?expired=1`; the second causes a React re-render, and the `<Protected>` guard (now seeing no token) performs a client-side `<Navigate>` to `/login?next=...`. In WebKit that client-side navigation can cancel the pending page load |
| Suggested fix | Use a single redirect path: have the 401 handler set a flag and let the router navigate, or have `<Protected>` skip its redirect once a 401 redirect is in progress |
| Evidence | Screenshot and trace in `test-results/` for the failing WebKit run |
| Status | **Open** |

## BUG-007 - Session tokens cannot be revoked: logout and password change leave old tokens valid
| Field | Value |
|---|---|
| Severity | **High** (security: a stolen or leaked token gives full account access for up to 1 hour, and the victim cannot end it) |
| Found by | TC-SR-01, TC-SR-02, TC-SR-03 (session replay) |
| Steps | (1) Log in, copy the `token` from `localStorage`, click Logout, call `GET /api/orders` with the copied token. (2) Copy the logged-in browser's storage into a second browser, log out in the first, reload the second. (3) Change the password, then call the API with the token issued before the change |
| Expected | `401` in all three cases; the second browser is sent to the login page |
| Actual | `200` in all three cases; the second browser still shows the victim's orders after the victim logged out |
| Cause | JWTs are stateless and logout only deletes them from the browser (`clearSession()`); the server keeps no session state, and a password change does not invalidate earlier tokens |
| Suggested fix | Add a `tokenVersion` (or `passwordChangedAt`) field to the user, put it in the token and compare it in the `auth` middleware; increment it on logout ("log out everywhere") and on password change. Alternatively keep a server-side deny-list of logged-out token ids until they expire, and shorten the token lifetime |
| Note | Replaying captured *requests* is handled correctly: replayed checkout, cancel, review and admin status requests are refused (TC-SR-04..08 pass) |
| Status | **Open** |

## Investigated but not reproduced
TC-ROB-05 (cancel the same order six times at once, expecting stock to be restored only once) failed once in an early run that used only 2 parallel requests, but passed 15 times out of 15 with 6 parallel requests. It is kept as a regression guard and is not claimed as a bug.

## Control tests (expected to pass, and do)
TC-ROB-03 (two buyers racing for the last units: stock never goes negative), TC-ROB-04 (parallel add-to-cart never exceeds 10 or errors), TC-ROB-13 (HTML in a product name is shown as text - no XSS), TC-ROB-14 (an order keeps the price paid after the admin changes the price). These show the suite can tell correct behaviour from incorrect behaviour.

## Test results
Final run on 30 Nov 2026 (all 216 cases on Chromium, Firefox and WebKit): **611 / 648 passed (94.3%)**. Failures by bug: BUG-002 x2, BUG-003 x3, BUG-004 x18, BUG-005 x3, BUG-006 x1, BUG-007 x9, plus one transient environment error (TC-E2E-02 on Firefox could not reach the dev server once; 20/20 on re-run, not a bug). Details per browser and spec are in `TEST_RESULTS.md`.

TC-ROB-02 (BUG-002) is a race and does not fail on every run; in the final run it failed on Chromium and Firefox and passed on WebKit.
