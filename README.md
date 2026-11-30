# ShopEase - MERN e-commerce web application

ShopEase is a full-stack e-commerce application built with **MongoDB, Express, React (Vite) and Node.js**. It was developed by one of the team members in an earlier course and is used here as the **system under test** for the CSE731 Software Testing final project. Its features were not changed for testing; the only additions are an opt-in test-reset endpoint and fixes for two defects found by the suite (see `tests/BUG_REPORTS.md`). The end-to-end test suite (Playwright) and all testing documents live in [`tests/`](tests/).

| Document | Contents |
|---|---|
| [`tests/TEST_PLAN.md`](tests/TEST_PLAN.md) | Scope, tool choice, requirements, test design techniques, traceability |
| [`tests/TEST_CASES.md`](tests/TEST_CASES.md) | Full list of the 216 test cases (generated from the specs) |
| [`tests/BUG_REPORTS.md`](tests/BUG_REPORTS.md) | Defects found by the suite |
| [`tests/TEST_RESULTS.md`](tests/TEST_RESULTS.md) | Execution summary: pass/fail rates per browser, browser versions |
| [`tests/PAGE_FLOW_COVERAGE.md`](tests/PAGE_FLOW_COVERAGE.md) | Page and transition coverage of the UI navigation graph |
| [`tests/MUTATION_RESULTS.md`](tests/MUTATION_RESULTS.md) | Mutation testing: 35 injected faults, which tests killed them, mutation score |
| [`report/report.tex`](report/report.tex) | Project report (LaTeX source for Overleaf, with the HTML-report screenshots) |

## 1. Installation

### Prerequisites
| Software | Version | Notes |
|---|---|---|
| Node.js + npm | 18 or newer (tested on 24) | https://nodejs.org |
| MongoDB Community Server | 6 or newer (tested on 7.0) | Must listen on `mongodb://127.0.0.1:27017` |
| Git | any | to clone the repository |

**Installing MongoDB** (pick one):
- **Windows / macOS / Linux installer:** download MongoDB Community Server from https://www.mongodb.com/try/download/community and install it "as a service" so it starts automatically.
- **Docker:** `docker run -d --name mongo -p 27017:27017 mongo:7`
- **Portable (no install):** extract the zip from the download page, then run
  `mkdir data && ./bin/mongod --dbpath data --port 27017`

Check it is running: `mongosh --eval "db.runCommand({ ping: 1 })"` (or just start the API - it prints an error if it cannot connect).

### Application
```bash
git clone https://github.com/areen-patil/ST_FinalProj.git
cd ST_FinalProj
npm run install:all          # installs root, server/ and client/ dependencies
cp server/.env.example server/.env   # optional - defaults work without it
```

### Test suite
```bash
cd tests
npm install                  # installs @playwright/test
npx playwright install       # downloads Chromium, Firefox and WebKit
# Linux only, if browsers fail to start: npx playwright install --with-deps
```

## 2. Running

### The application
```bash
npm run dev                  # from the repository root: starts API and web client together
```
- Web: http://localhost:5174 - API: http://localhost:5001 (ports can be changed in `server/.env`)
- Seeded admin: `admin@shopease.com` / `Admin@123`; 12 products are seeded on first start.

### The tests
MongoDB must be running. The Playwright config starts its own API instance against a **separate database `shopease_test`** (so your development data is never touched) and starts the web client if it is not already running.
```bash
cd tests
npx playwright test                         # all specs on Chromium, Firefox and WebKit
npx playwright test --project=chromium      # one browser
npx playwright test --headed -g "TC-E2E-01" # watch one test in a visible browser
npx playwright show-report                  # open the HTML report
npm run cases                               # regenerate TEST_CASES.md from the specs
npm run flow                                # page-flow coverage of the last run -> PAGE_FLOW_COVERAGE.md
npm run mutation                            # mutation testing on Chromium (~30-60 min) -> MUTATION_RESULTS.md
```
Results are written to `tests/playwright-report/` (HTML) and `tests/results/results.json`.

## 3. Architecture
```
Browser ── React SPA (Vite :5174) ──/api proxy──> Express REST API (:5001) ──Mongoose──> MongoDB
           route guard <Protected>                auth middleware: verify JWT (1h)
           token + user in localStorage           adminOnly: role check; ownership checks
                                                  bcrypt password hashing
Collections: users, products, carts, orders, reviews
```
The client keeps the session in `localStorage` (keys `token` and `user`) and sends `Authorization: Bearer <token>` on every request. The client-side route guard only hides pages; every protected endpoint is checked again on the server (JWT signature + expiry, role, ownership). A rendered diagram is in the report.

## 4. Features
**Customer:** product list with search, category, price range, in-stock filter, sort and pagination; product detail with reviews and ratings (only buyers can review, one review per product); server-side cart with stock-aware quantity limits (1-10); coupons `SAVE10` (10%) and `FLAT50` ($50 off, minimum subtotal $200); shipping $10 under $100 (free above); 5% tax; card or cash-on-delivery payment; order history, order detail, cancel while `placed`; profile and password editing.

**Admin:** dashboard statistics, product create/edit/delete, order status workflow (placed -> shipped -> delivered, or cancelled), user list.

All key UI elements carry `data-testid` attributes.

## 5. Testing-related details

### How the application covers the project's testing requirements
| Requirement | Where it is exercised |
|---|---|
| User registration / authentication | /register, /login, JWT, profile + password change |
| Add / edit records -> database updates | Cart items, orders, profile, reviews; admin product add/edit/delete; admin order status |
| Critical end-to-end workflow | Register -> browse/search -> add to cart -> coupon -> checkout (address + payment) -> order -> stock decremented -> cancel -> stock restored |
| Form validation errors | Register, login, checkout (address/card), profile, admin product form, review |
| Unauthorized access | Guest -> /cart redirects to login; user -> /admin shows 403; user cannot read others' orders (403); tampered/expired token -> 401 |
| Network failures | List/detail/cart/orders pages show an error + Retry button (simulated with `page.route('**/api/**', r => r.abort())`) |

### Test isolation endpoint
Setting `ENABLE_TEST_RESET=true` (done automatically by the Playwright config) exposes `POST /api/test/reset`, which clears carts, orders, reviews and non-admin users and re-seeds products. It is off by default.

### Test data
- Out-of-stock product: **LED Desk Lamp** (stock 0). Low stock: **Software Testing Basics** (3), **Smart Watch** (8).
- Declined payment: card `4000000000000002`. Valid card: `4242 4242 4242 4242`, expiry in the future (e.g. `12/30`), CVV `123`.
- Password rule: 8+ chars with a letter and a digit. Phone: 10 digits. ZIP: 5-6 digits.
- Order status rules: cancel only when `placed`; admin cannot move `delivered` or `cancelled` orders.

## 6. API summary
| Area | Endpoints |
|---|---|
| Auth | POST /api/auth/register, /login; GET /me; PUT /profile |
| Products | GET /api/products (search, category, minPrice, maxPrice, sort, inStock, page, limit), GET /:id; admin POST, PUT /:id, DELETE /:id |
| Reviews | GET/POST /api/products/:id/reviews |
| Cart | GET /api/cart; POST /items; PUT /items/:productId; DELETE /items/:productId; POST /preview |
| Orders | POST /api/orders; GET /api/orders; GET /:id; POST /:id/cancel |
| Admin | GET /api/admin/stats, /orders, /users; PUT /api/admin/orders/:id/status |

## 7. Licences
All npm dependencies are open source (MIT, ISC, Apache-2.0, BSD; `caniuse-lite` data is CC-BY-4.0). Playwright is Apache-2.0. MongoDB Community Server is free to use under the SSPL (source-available).
