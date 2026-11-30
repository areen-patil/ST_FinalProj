# ShopEase - Test Plan (CSE731 final project)

## 1. Scope and test level
**End-to-end (E2E) black-box functional testing** of a MERN web application, driven through the real browser UI with Playwright, plus API-level checks for things the UI cannot reach (client-side *bypass* technique). The suite never reads the application's source code to decide expected results; expectations come from the requirements in section 3.

Out of scope (and why):
| Technique | Why it is not used here |
|---|---|
| Line / branch coverage | Measures source-code execution; suits unit tests. E2E results are reported as *requirement coverage* and *page-flow (navigation graph) coverage* instead (section 7). |
| Property-based testing | Useful for pure functions (e.g. price calculation). Our pricing is verified with boundary/decision-table examples instead. A natural extension at the API layer. |
| Load / security scanning | Not part of the project brief. Basic security-minded negatives (IDOR, forged token, injection payload) are included. |

## 2. Tools
| Need | Tool | Reason |
|---|---|---|
| UI automation | **Playwright Test** | Cross-browser (Chromium, Firefox, WebKit), auto-waiting, `page.route()` for network faults, direct `localStorage` access for session tests, built-in API client (`request`), HTML/JSON reports, traces. |
| API exploration | Postman (optional) | Manual exploration of the same endpoints listed in the README. |
| Test isolation | `POST /api/test/reset` | Opt-in endpoint (`ENABLE_TEST_RESET=true`) that wipes carts/orders/reviews/non-admin users and re-seeds products. Tests run against a separate DB `shopease_test`. |

## 3. Test requirements (what must be true)
| Req | Statement | PDF area |
|---|---|---|
| R1 | A visitor can register; invalid or duplicate data is rejected | Registration/authentication |
| R2 | A registered user can log in/out; wrong credentials are rejected; session persists across reload | Authentication |
| R3 | A user can edit their profile and password; changes persist | Edit existing records |
| R4 | Customers can search, filter, sort and page through products; stock is shown | Workflow |
| R5 | Logged-in customers can add, change and remove cart items within stock and quantity limits (1-10) | Add/edit records |
| R6 | Checkout validates address and payment, applies coupons, shipping and tax correctly, creates an order, decrements stock and empties the cart | Critical workflow |
| R7 | Failed payment or insufficient stock never creates an order or changes stock | Critical workflow / negative |
| R8 | A customer can cancel only a `placed` order; stock is restored | State rules |
| R9 | Only buyers can review a product, once each; rating average updates | Add records |
| R10 | Admin can add/edit/delete products and move orders through legal states only | Add/edit records |
| R11 | Unauthenticated or unauthorized users cannot reach protected pages or data (UI **and** server) | Unauthorized access |
| R12 | Invalid input is rejected by the server even if the UI check is bypassed | Form validation |
| R13 | Network failures and server errors are reported to the user, leave data unchanged, and are recoverable | Network failures |
| R14 | The server never crashes (HTTP 500) on unexpected data types, and stays consistent when identical requests arrive at the same moment | Robustness |
| R15 | Every endpoint and page enforces the access rules of each role (guest, customer, owner, admin); clients cannot raise their privileges or see password hashes | Unauthorized access |
| R16 | A captured session token stops working after logout or a password change; a captured request replayed later does not change data again | Unauthorized access / authentication |
| R17 | Workflows involving a customer and an admin at the same time keep data consistent (lifecycle, restock, price change, deletion, conflicting actions, session expiry) | Critical workflow |
| R18 | Every page and every page transition of the UI works the way a user reaches it | Workflow |

## 4. Test design techniques used
| Technique | Where applied (examples) |
|---|---|
| **Equivalence partitioning** | Registration fields (valid / empty / malformed email / weak password classes), card number classes |
| **Boundary value analysis** | Password 7/8 chars, name 1/2, qty 0/1/10/11, stock 3 vs 4, ZIP 4/5 digits, price 0/0.01, shipping threshold $99.90 / $114.89, FLAT50 minimum $200 |
| **Decision table** | Pricing: coupon x subtotal x shipping x tax (TC-E2E-03..07) |
| **State-transition testing** | Order: placed -> shipped -> delivered, placed -> cancelled; illegal transitions (TC-ADM-11..15, TC-E2E-21..23) |
| **Use-case / scenario testing** | TC-E2E-01 full journey |
| **Error guessing** | Double-click on Place order, regex characters in search, NoSQL-injection payload, malformed JSON, deleted user's token |
| **Client-side: session-data based** | Missing / corrupt / expired / forged tokens, role tampering in `localStorage` (TC-NEG-S01..S14) |
| **Client-side: bypass** | Direct API calls skipping UI validation (TC-NEG-B01..B12) |
| **Fault injection** | `page.route().abort()/fulfill(500)/delay`, offline mode (TC-NEG-N01..N10) |
| **Concurrency / race testing** | Parallel identical requests: registration, checkout, cart, cancel (TC-ROB-01..05) |
| **Wrong-type input (error guessing)** | Numbers/objects/null where strings are expected (TC-ROB-06..11), bcrypt 72-byte limit (TC-ROB-12) |
| **Access-control matrix** | Every API endpoint x role (guest, owner, other customer, admin) with the expected status (TC-AC-01..18); page access per role in the UI (TC-AC-19..21); privilege escalation and data exposure (TC-AC-22..24) |
| **Session replay** | Captured tokens replayed after logout / password change / in another browser (TC-SR-01..03); captured login, checkout, cancel, review and admin requests replayed (TC-SR-04..08) |
| **Metamorphic testing** | Relations between a source and follow-up inputs instead of fixed outputs: search case and prefix relations, sort reversal, pagination concatenation, category partition, price-range splitting, cart additivity / order independence / scaling / inverse operations, three-way price consistency (TC-MET-01..14) |
| **Multi-actor workflow testing** | Customer and admin in two independent browser sessions: order lifecycle, restock, price change, product deletion during checkout, conflicting cancel/ship, session expiry mid-checkout (TC-WF-01..06) |
| **Page-flow coverage** | A page-flow model of the UI (`flow-model.js`, 11 pages, 31 transitions); every navigation in every test is recorded (`fixtures.js`) and `npm run flow` reports page and transition coverage. Gaps found were closed with TC-NAV-01..08 |
| **Mutation testing** | 35 hand-written mutants of the server and client code (relational / arithmetic / constant / condition replacement, statement and middleware deletion); `npm run mutation` runs the suite against each and reports the mutation score (`MUTATION_RESULTS.md`) |
| **Cross-browser** | Whole suite on Chromium, Firefox, WebKit |

## 5. Test data
Seed products (see `server/src/seed.js`): 12 items. Special ones - *LED Desk Lamp* (stock 0), *Software Testing Basics* (stock 3, low), *Smart Watch* (stock 8, $149), *Wireless Headphones* ($79.99, stock 25). Cards: valid `4242 4242 4242 4242`, always-declined `4000 0000 0000 0002`. Coupons: `SAVE10`, `FLAT50` (min $200). Admin `admin@shopease.com` / `Admin@123`. Users are created fresh per test with unique emails.

## 6. Environment and how to run
Prerequisites: Node 18+, MongoDB Community Server running on `127.0.0.1:27017` (installation options in the root `README.md`), ports 5001 and 5174 free (5174 may already run the client).
```
# from the repository root
npm run install:all                       # app dependencies (root, server, client)
cd tests && npm install                   # Playwright test runner
npx playwright install                    # Chromium, Firefox, WebKit browsers
npx playwright test                    # all 3 browsers
npx playwright test --project=chromium # one browser
npx playwright test --headed -g "TC-E2E-01"   # watch a single test
npx playwright show-report             # HTML report
npm run cases                          # regenerate TEST_CASES.md from the specs
npm run flow                           # page-flow coverage of the last run -> PAGE_FLOW_COVERAGE.md
npm run mutation                       # mutation testing (Chromium) -> MUTATION_RESULTS.md
```
Design notes: tests are independent (each resets data), use `data-testid` selectors (stable against styling changes), prefer API calls for *setup* (fast, deterministic) and the UI for the behaviour being tested, and assert on **database side effects** (stock, orders, cart) through the API, not just on what the screen shows.

## 7. Coverage and traceability
Requirement coverage (each R has at least one automated case):

| Req | Test cases |
|---|---|
| R1 | TC-AUTH-01..13, TC-NEG-B01 |
| R2 | TC-AUTH-14..23 |
| R3 | TC-PROF-01..06 |
| R4 | TC-PROD-01..14 |
| R5 | TC-CART-01..12, TC-NEG-B03 |
| R6 | TC-E2E-01..15, 19, 20, 24 |
| R7 | TC-E2E-16, 18 |
| R8 | TC-E2E-21..23 |
| R9 | TC-REV-01..04, TC-NEG-B10 |
| R10 | TC-ADM-01..17 |
| R11 | TC-NEG-S01..S14, TC-NEG-B05, B06 |
| R12 | TC-NEG-B01..B12 |
| R13 | TC-NEG-N01..N10, TC-E2E-24 |
| R14 | TC-ROB-01..14 (open defects BUG-002..005 - see BUG_REPORTS.md) |
| R15 | TC-AC-01..24 |
| R16 | TC-SR-01..08 (open defect BUG-007) |
| R17 | TC-WF-01..06 |
| R18 | TC-NAV-01..08 + page-flow coverage report (`PAGE_FLOW_COVERAGE.md`) |
| R4-R6 (relations) | TC-MET-01..14 |

The full generated list is in `TEST_CASES.md`; the execution summary is in `TEST_RESULTS.md`; raw results per run are in `playwright-report/` and `results/results.json`.

## 8. Bug reporting template
`ID | Title | Severity | Steps to reproduce | Expected | Actual | Test case | Evidence (screenshot/trace)`
See `BUG_REPORTS.md` for the defects found by this suite.

## 9. Entry / exit criteria
Entry: app starts, DB reachable, seed data present. Exit: all test cases executed on all three browsers; every failure is either fixed and re-run or recorded as a bug report with severity.
