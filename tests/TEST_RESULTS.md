# ShopEase - Test execution summary

## Run details
| Item | Value |
|---|---|
| Date | 30 Nov 2026 |
| Command | `npx playwright test` (all 12 specs, all 3 browsers, `workers: 1`, `retries: 0`) |
| Playwright | 1.65.1 |
| Environment | Windows 11, Node.js 24.16, MongoDB Community Server 7.0.14 (test DB `shopease_test`) |
| Duration | 14.1 min |
| Evidence | `playwright-report/` (HTML report with traces/screenshots of failures), `results/results.json`; screenshots in `report/html-report*.png` |

## Overall
| Executions | Passed | Failed | Flaky | Skipped | Pass rate |
|---|---|---|---|---|---|
| 648 (216 test cases x 3 browsers) | **611** | **37** | 0 | 0 | **94.3%** |

36 of the 37 failures are caused by application defects recorded in `BUG_REPORTS.md`. One (TC-E2E-02 on Firefox) was a transient environment error: the browser could not connect to the Vite dev server for the first page load (`NS_ERROR_CONNECTION_REFUSED`). Re-running it 20 times on Firefox passed 20/20, so it is not reported as a bug.

| Group | Specs | Passed | Rate |
|---|---|---|---|
| Required workflows and negative cases | 01-07 | 424 / 426 | 99.5% |
| Access control, session replay, metamorphic, multi-actor workflows, page flow | 09-12 | 171 / 180 | 95.0% |
| Robustness (designed to find defects) | 08 | 16 / 42 | 38.1% |

## Per browser (browser compatibility)
| Browser project | Engine version | Playwright device | Passed | Failed | Pass rate |
|---|---|---|---|---|---|
| chromium | Chromium 159.0.8154.6 | Desktop Chrome, 1280x720 | 204 | 12 | 94.4% |
| firefox | Firefox 159.0 | Desktop Firefox, 1280x720 | 203 | 13 | 94.0% |
| webkit | WebKit 27.2 (Safari engine) | Desktop Safari, 1280x720 | 204 | 12 | 94.4% |

All three engines behave the same apart from:
- **BUG-006 (WebKit only)**, the session-expired redirect race. In this run it hit TC-NEG-S09; in repeats of 20 runs on WebKit, TC-NEG-S08 passed 19/20 and TC-NEG-S09 18/20. Chromium and Firefox: 20/20.
- **TC-ROB-02 (BUG-002)**, a timing-dependent server race. In this run it failed on Chromium and Firefox and passed on WebKit.
- The one-off Firefox environment error above.

## Per spec file
| Spec | Area | Cases | Chromium | Firefox | WebKit | Total passed |
|---|---|---|---|---|---|---|
| 01-auth | Registration, login, logout, session | 23 | 23/23 | 23/23 | 23/23 | 69/69 |
| 02-profile | Profile and password edit | 6 | 6/6 | 6/6 | 6/6 | 18/18 |
| 03-products | Catalogue, reviews | 18 | 18/18 | 18/18 | 18/18 | 54/54 |
| 04-cart | Cart | 13 | 13/13 | 13/13 | 13/13 | 39/39 |
| 05-checkout-e2e | Checkout, orders, E2E journey | 27 | 27/27 | 26/27 | 27/27 | 80/81 |
| 06-admin | Admin products, orders, dashboard | 18 | 18/18 | 18/18 | 18/18 | 54/54 |
| 07-negative-client-side | Session-data, bypass, network failures | 37 | 37/37 | 37/37 | 36/37 | 110/111 |
| 08-robustness | Concurrency, wrong types, limits | 14 | 5/14 | 5/14 | 6/14 | 16/42 |
| 09-access-control | Access-control matrix, session replay | 32 | 29/32 | 29/32 | 29/32 | 87/96 |
| 10-metamorphic | Metamorphic relations | 14 | 14/14 | 14/14 | 14/14 | 42/42 |
| 11-workflows | Multi-actor workflows | 6 | 6/6 | 6/6 | 6/6 | 18/18 |
| 12-page-flow | Navigation transitions | 8 | 8/8 | 8/8 | 8/8 | 24/24 |
| **Total** | | **216** | **204/216** | **203/216** | **204/216** | **611/648** |

## Failures mapped to bugs
| Bug | Severity | Failing test cases (this run) | Failed executions |
|---|---|---|---|
| BUG-002 checkout race creates several orders | High | TC-ROB-02 (Chromium, Firefox; intermittent) | 2 |
| BUG-003 parallel registration -> 500 | Medium | TC-ROB-01 (all browsers) | 3 |
| BUG-004 wrong data types -> 500 | Medium | TC-ROB-06..11 (all browsers) | 18 |
| BUG-005 bcrypt 72-byte truncation | Medium | TC-ROB-12 (all browsers) | 3 |
| BUG-006 "session expired" redirect lost on WebKit | Low | TC-NEG-S09 (WebKit, intermittent) | 1 |
| BUG-007 session tokens cannot be revoked | High | TC-SR-01, 02, 03 (all browsers) | 9 |
| (environment) dev server connection refused once | - | TC-E2E-02 (Firefox; 20/20 on re-run) | 1 |
| **Total** | | | **37** |

## By requirement
| Req | Area | Result |
|---|---|---|
| R1-R10 | Registration, login, profile, catalogue, cart, checkout, orders, reviews, admin | Pass on all 3 browsers (one environment error, see above) |
| R11 | Unauthorised access (session-data technique) | Pass, except intermittent BUG-006 on WebKit (access is still denied; only the message is lost) |
| R12 | Server-side validation (bypass technique) | Pass on all 3 browsers |
| R13 | Network failures | Pass on all 3 browsers |
| R14 | Robustness | 16/42 - open defects BUG-002..BUG-005 |
| R15 | Access-control matrix, escalation, data exposure | **All 24 pass** on all 3 browsers |
| R16 | Session replay | Request replay protected (SR-04..08 pass); token replay fails - BUG-007 |
| R17 | Multi-actor workflows | All 6 pass on all 3 browsers |
| R18 | Page flow | All 8 pass; page coverage 11/11, transition coverage 31/31 (100%) on every browser |
| R4-R6 relations | Metamorphic testing | All 14 relations hold on all 3 browsers |

## Test-suite quality measurements
| Measurement | Before | After |
|---|---|---|
| Page-flow transition coverage (`npm run flow`) | 18/31 (58.1%) with specs 01-08 | **31/31 (100%)** after TC-NAV-01..08 |
| Mutation score (`npm run mutation`, 35 mutants) | 28/35 killed (80.0%) | **34/34 non-equivalent killed (100%)**; 1 equivalent mutant (M18) |

Details: `PAGE_FLOW_COVERAGE.md`, `MUTATION_RESULTS.md`.
