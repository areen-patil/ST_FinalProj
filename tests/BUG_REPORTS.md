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

## Investigated but not reproduced
TC-ROB-05 (cancel the same order six times at once, expecting stock to be restored only once) failed once in an early run that used only 2 parallel requests, but passed 15 times out of 15 with 6 parallel requests. It is kept as a regression guard and is not claimed as a bug.

## Control tests (expected to pass, and do)
TC-ROB-03 (two buyers racing for the last units: stock never goes negative), TC-ROB-04 (parallel add-to-cart never exceeds 10 or errors), TC-ROB-13 (HTML in a product name is shown as text - no XSS), TC-ROB-14 (an order keeps the price paid after the admin changes the price). These show the suite can tell correct behaviour from incorrect behaviour.

## Test results
- Original 136 tests (specs 01-07): **408 / 408 passed** across Chromium, Firefox and WebKit, confirmed in two full runs; the two timing-sensitive tests passed 90 / 90 repeated runs.
- Robustness tests (spec 08, 14 tests, Chromium): **5 pass, 9 fail**. The failures are the open defects above (TC-ROB-01, 02, 06-12). TC-ROB-02 is intermittent by nature because it is a race.
