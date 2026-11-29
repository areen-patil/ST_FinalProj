# ShopEase - MERN e-commerce app under test (CSE731 final project)

Stack: **MongoDB + Express + React (Vite) + Node.js**. Suggested test tooling: **Playwright** (+ Postman for API checks).

## Run
Prerequisites: Node 18+, MongoDB on `mongodb://127.0.0.1:27017`.
```
npm run install:all
npm run dev
```
- Web: http://localhost:5174  - API: http://localhost:5001  (change in `server/.env`, see `.env.example`)
- Seeded admin: `admin@shopease.com` / `Admin@123`; 12 products are seeded on first start.
- For tests set `ENABLE_TEST_RESET=true` in `server/.env` to expose `POST /api/test/reset` (clears carts, orders, reviews, non-admin users and re-seeds products).

## Architecture
```
React SPA (Vite :5174) --/api proxy--> Express REST API (:5001) --Mongoose--> MongoDB
                                         JWT (1h), bcrypt, role + ownership checks
Collections: users, products, carts, orders, reviews
```
Session is in `localStorage` keys `token` and `user`.

## Mapping to the PDF's mandatory requirements
| Requirement | Where |
|---|---|
| User registration / authentication | /register, /login, JWT, profile + password change |
| Add / edit records -> DB updates | Cart items, orders, profile, reviews; admin product add/edit/delete; admin order status |
| Critical end-to-end workflow | Register -> browse/search -> add to cart -> coupon -> checkout (address + payment) -> order -> stock decremented -> cancel -> stock restored |
| Form validation errors | Register, login, checkout (address/card), profile, admin product form, review |
| Unauthorized access | Guest -> /cart redirects to login; user -> /admin shows 403; user cannot read others' orders (403); tampered/expired token -> 401 |
| Network failures | List/detail/cart/orders pages show an error + Retry button (`page.route('**/api/**', r => r.abort())`) |

## Features
Customer: product list with search, category, price range, in-stock filter, sort, pagination; product detail with reviews and ratings (only buyers can review, one per product); server-side cart with stock-aware quantity limits (1-10); coupons `SAVE10` (10%) and `FLAT50` ($50 off, min subtotal $200); shipping $10 under $100 (free above); 5% tax; card or cash-on-delivery; order history, order detail, cancel while `placed`; profile editing.
Admin: dashboard stats, product CRUD, order status workflow (placed -> shipped -> delivered, or cancelled), user list.

## Test data hints
- Out-of-stock product: **LED Desk Lamp** (stock 0). Low stock: **Software Testing Basics** (3), **Smart Watch** (8).
- Declined payment: card `4000000000000002`. Valid card: `4242 4242 4242 4242`, expiry in the future (e.g. `12/30`), CVV `123`.
- Password rule: 8+ chars with a letter and a digit. Phone: 10 digits. ZIP: 5-6 digits.
- Order status rules: cancel only when `placed`; admin cannot move `delivered` or `cancelled` orders.

## API summary
| Area | Endpoints |
|---|---|
| Auth | POST /api/auth/register, /login; GET /me; PUT /profile |
| Products | GET /api/products (search, category, minPrice, maxPrice, sort, inStock, page, limit), GET /:id; admin POST, PUT /:id, DELETE /:id |
| Reviews | GET/POST /api/products/:id/reviews |
| Cart | GET /api/cart; POST /items; PUT /items/:productId; DELETE /items/:productId; POST /preview |
| Orders | POST /api/orders; GET /api/orders; GET /:id; POST /:id/cancel |
| Admin | GET /api/admin/stats, /orders, /users; PUT /api/admin/orders/:id/status |

All key UI elements have `data-testid` attributes.
