# ShopEase - Test case list (generated)

| ID | Area | Test case | Spec file |
|---|---|---|---|
| TC-ADM-01 | Admin | dashboard shows platform statistics | 06-admin.spec.js |
| TC-ADM-02 | Admin | admin can add a product, and it appears in the shop | 06-admin.spec.js |
| TC-ADM-03 | Admin | admin can edit price and stock; the database is updated | 06-admin.spec.js |
| TC-ADM-04 | Admin | admin can delete a product after confirming | 06-admin.spec.js |
| TC-ADM-05 | Admin | dismissing the delete confirmation keeps the product | 06-admin.spec.js |
| TC-ADM-06 | Admin | name shorter than 3 chars | 06-admin.spec.js |
| TC-ADM-07 | Admin | price of 0 (boundary) | 06-admin.spec.js |
| TC-ADM-08 | Admin | negative stock | 06-admin.spec.js |
| TC-ADM-09 | Admin | fractional stock | 06-admin.spec.js |
| TC-ADM-10 | Admin | boundary - stock of 0 and the smallest price 0.01 are accepted | 06-admin.spec.js |
| TC-ADM-11 | Admin | admin moves an order placed -> shipped -> delivered | 06-admin.spec.js |
| TC-ADM-12 | Admin | admin cancelling a placed order restores stock | 06-admin.spec.js |
| TC-ADM-13 | Admin | illegal transition placed -> delivered is rejected by the API | 06-admin.spec.js |
| TC-ADM-14 | Admin | unknown status value is rejected | 06-admin.spec.js |
| TC-ADM-15 | Admin | customer can no longer cancel once the order is shipped | 06-admin.spec.js |
| TC-ADM-16 | Admin | revenue on the dashboard counts the order; cancelled orders are excluded | 06-admin.spec.js |
| TC-ADM-17 | Admin | user list shows registered customers | 06-admin.spec.js |
| TC-AUTH-01 | Authentication | new user can register and is logged in | 01-auth.spec.js |
| TC-AUTH-02 | Authentication | registering an existing email shows an error | 01-auth.spec.js |
| TC-AUTH-03 | Authentication | email is case-insensitive for duplicates and login | 01-auth.spec.js |
| TC-AUTH-04 | Authentication | name too short (1 char) | 01-auth.spec.js |
| TC-AUTH-05 | Authentication | email without @ | 01-auth.spec.js |
| TC-AUTH-06 | Authentication | email without domain dot | 01-auth.spec.js |
| TC-AUTH-07 | Authentication | password without a digit | 01-auth.spec.js |
| TC-AUTH-08 | Authentication | password without a letter | 01-auth.spec.js |
| TC-AUTH-09 | Authentication | password boundary: 7 chars (invalid) | 01-auth.spec.js |
| TC-AUTH-10 | Authentication | confirm password mismatch | 01-auth.spec.js |
| TC-AUTH-11 | Authentication | validation - all fields empty shows every error | 01-auth.spec.js |
| TC-AUTH-12 | Authentication | boundary - password of exactly 8 chars is accepted | 01-auth.spec.js |
| TC-AUTH-13 | Authentication | boundary - name of exactly 2 chars is accepted | 01-auth.spec.js |
| TC-AUTH-14 | Authentication | registered user can log in | 01-auth.spec.js |
| TC-AUTH-15 | Authentication | wrong password is rejected with a generic message | 01-auth.spec.js |
| TC-AUTH-16 | Authentication | unknown email gives the same generic message (no user enumeration) | 01-auth.spec.js |
| TC-AUTH-17 | Authentication | empty login form shows required message | 01-auth.spec.js |
| TC-AUTH-18 | Authentication | login is case-insensitive on email | 01-auth.spec.js |
| TC-AUTH-19 | Authentication | logout clears the session and protected pages redirect to login | 01-auth.spec.js |
| TC-AUTH-20 | Authentication | session survives a page reload | 01-auth.spec.js |
| TC-AUTH-21 | Authentication | login redirects back to the page the user originally wanted | 01-auth.spec.js |
| TC-AUTH-22 | Authentication | unknown route shows 404 page | 01-auth.spec.js |
| TC-AUTH-23 | Authentication | API health endpoint is reachable | 01-auth.spec.js |
| TC-CART-01 | Cart | guest clicking "Add to cart" is sent to login and returned to the product afterwards | 04-cart.spec.js |
| TC-CART-02 | Cart | adding a product updates the cart badge and the cart page | 04-cart.spec.js |
| TC-CART-03 | Cart | adding the same product twice merges into one line | 04-cart.spec.js |
| TC-CART-04 | Cart | quantity can be increased and decreased in the cart; totals recalculate | 04-cart.spec.js |
| TC-CART-05 | Cart | removing the last item shows the empty cart | 04-cart.spec.js |
| TC-CART-06 | Cart | cannot add more than the available stock (Testing Basics has 3) | 04-cart.spec.js |
| TC-CART-07 | Cart | boundary - exactly the available stock (3) is accepted | 04-cart.spec.js |
| TC-CART-08 | Cart | boundary - quantity 11 and 0 are rejected | 04-cart.spec.js |
| TC-CART-09 | Cart | boundary - 10 units is the maximum per product | 04-cart.spec.js |
| TC-CART-10 | Cart | cart is stored on the server and survives logout/login | 04-cart.spec.js |
| TC-CART-11 | Cart | carts are private - another user starts with an empty cart | 04-cart.spec.js |
| TC-CART-12 | Cart | when an admin deletes a product it disappears from carts | 04-cart.spec.js |
| TC-E2E-01 | Checkout / E2E | full purchase journey - register, search, add to cart, pay by card, view order | 05-checkout-e2e.spec.js |
| TC-E2E-02 | Checkout / E2E | cash on delivery order needs no card details | 05-checkout-e2e.spec.js |
| TC-E2E-03 | Checkout / E2E | coupon SAVE10 reduces the total correctly | 05-checkout-e2e.spec.js |
| TC-E2E-04 | Checkout / E2E | invalid coupon is rejected and totals are unchanged | 05-checkout-e2e.spec.js |
| TC-E2E-05 | Checkout / E2E | FLAT50 is rejected below its $200 minimum and accepted above it | 05-checkout-e2e.spec.js |
| TC-E2E-06 | Checkout / E2E | shipping fee of $10 applies below the free-shipping threshold | 05-checkout-e2e.spec.js |
| TC-E2E-07 | Checkout / E2E | boundary - shipping flips from $10 to free as the subtotal crosses $100 | 05-checkout-e2e.spec.js |
| TC-E2E-08 | Checkout / E2E | checkout form validation - empty form shows every field error | 05-checkout-e2e.spec.js |
| TC-E2E-09 | Checkout / E2E | ZIP with 4 digits (boundary below 5) | 05-checkout-e2e.spec.js |
| TC-E2E-10 | Checkout / E2E | phone with 9 digits | 05-checkout-e2e.spec.js |
| TC-E2E-11 | Checkout / E2E | street shorter than 5 chars | 05-checkout-e2e.spec.js |
| TC-E2E-12 | Checkout / E2E | card number with 15 digits | 05-checkout-e2e.spec.js |
| TC-E2E-13 | Checkout / E2E | expiry month 13 | 05-checkout-e2e.spec.js |
| TC-E2E-14 | Checkout / E2E | CVV with 2 digits | 05-checkout-e2e.spec.js |
| TC-E2E-15 | Checkout / E2E | an expired card passes the UI format check but is rejected by the server | 05-checkout-e2e.spec.js |
| TC-E2E-16 | Checkout / E2E | declined card - error shown, cart kept, stock and orders unchanged | 05-checkout-e2e.spec.js |
| TC-E2E-17 | Checkout / E2E | empty cart cannot be checked out | 05-checkout-e2e.spec.js |
| TC-E2E-18 | Checkout / E2E | stock conflict - last units bought by someone else while in my cart | 05-checkout-e2e.spec.js |
| TC-E2E-19 | Checkout / E2E | order list and detail show the placed order with line items | 05-checkout-e2e.spec.js |
| TC-E2E-20 | Checkout / E2E | order history is empty for a new customer | 05-checkout-e2e.spec.js |
| TC-E2E-21 | Checkout / E2E | cancelling a placed order restores stock | 05-checkout-e2e.spec.js |
| TC-E2E-22 | Checkout / E2E | dismissing the cancel confirmation keeps the order | 05-checkout-e2e.spec.js |
| TC-E2E-23 | Checkout / E2E | a cancelled order cannot be cancelled again (API state rule) | 05-checkout-e2e.spec.js |
| TC-E2E-24 | Checkout / E2E | double-clicking "Place order" creates only one order | 05-checkout-e2e.spec.js |
| TC-NEG-B01 | Negative (client-side) | weak password / bad email accepted by UI rules are still rejected by the server | 07-negative-client-side.spec.js |
| TC-NEG-B02 | Negative (client-side) | NoSQL-injection style login payload is rejected | 07-negative-client-side.spec.js |
| TC-NEG-B03 | Negative (client-side) | cart quantity edge values are rejected server-side (0, 11, 1.5, "2", -1) | 07-negative-client-side.spec.js |
| TC-NEG-B04 | Negative (client-side) | invalid or unknown ids give 400 / 404, not 500 | 07-negative-client-side.spec.js |
| TC-NEG-B05 | Negative (client-side) | a normal user cannot create, edit or delete products (403) | 07-negative-client-side.spec.js |
| TC-NEG-B06 | Negative (client-side) | unauthenticated calls to protected endpoints return 401 | 07-negative-client-side.spec.js |
| TC-NEG-B07 | Negative (client-side) | admin product API validation (price, stock, category, name) | 07-negative-client-side.spec.js |
| TC-NEG-B08 | Negative (client-side) | price/total sent by the client are ignored - the server prices from the database | 07-negative-client-side.spec.js |
| TC-NEG-B09 | Negative (client-side) | checkout API validation (address, phone, zip, card, payment method) | 07-negative-client-side.spec.js |
| TC-NEG-B10 | Negative (client-side) | review API validation (rating range, comment length, purchase required) | 07-negative-client-side.spec.js |
| TC-NEG-B11 | Negative (client-side) | list query edge values - bad price filter 400, huge limit capped, page 0 treated as 1 | 07-negative-client-side.spec.js |
| TC-NEG-B12 | Negative (client-side) | malformed JSON body returns a client error, not a crash | 07-negative-client-side.spec.js |
| TC-NEG-N01 | Negative (client-side) | product list request aborted -> error + Retry recovers | 07-negative-client-side.spec.js |
| TC-NEG-N02 | Negative (client-side) | server error 500 on product list shows the error message | 07-negative-client-side.spec.js |
| TC-NEG-N03 | Negative (client-side) | login request aborted shows a network error and keeps the user on the form | 07-negative-client-side.spec.js |
| TC-NEG-N04 | Negative (client-side) | registration request aborted shows a network error and creates no account | 07-negative-client-side.spec.js |
| TC-NEG-N05 | Negative (client-side) | order placement fails mid-checkout -> error shown, no order created, cart intact, retry succeeds | 07-negative-client-side.spec.js |
| TC-NEG-N06 | Negative (client-side) | cart page request aborted shows an error with Retry | 07-negative-client-side.spec.js |
| TC-NEG-N07 | Negative (client-side) | add-to-cart request aborted shows an error and the cart badge is unchanged | 07-negative-client-side.spec.js |
| TC-NEG-N08 | Negative (client-side) | slow network - loading indicator is shown, then the data appears | 07-negative-client-side.spec.js |
| TC-NEG-N09 | Negative (client-side) | order list server error 500 shows error and Retry | 07-negative-client-side.spec.js |
| TC-NEG-N10 | Negative (client-side) | offline mode (browser context offline) shows a network error | 07-negative-client-side.spec.js |
| TC-NEG-S01 | Negative (client-side) | Guest visiting /cart is redirected to login | 07-negative-client-side.spec.js |
| TC-NEG-S02 | Negative (client-side) | Guest visiting /checkout is redirected to login | 07-negative-client-side.spec.js |
| TC-NEG-S03 | Negative (client-side) | Guest visiting /orders is redirected to login | 07-negative-client-side.spec.js |
| TC-NEG-S04 | Negative (client-side) | Guest visiting /profile is redirected to login | 07-negative-client-side.spec.js |
| TC-NEG-S05 | Negative (client-side) | Guest visiting /admin is redirected to login | 07-negative-client-side.spec.js |
| TC-NEG-S06 | Negative (client-side) | a normal user opening /admin sees 403 and no admin data | 07-negative-client-side.spec.js |
| TC-NEG-S07 | Negative (client-side) | tampering localStorage role to "admin" shows the admin UI but the server still refuses | 07-negative-client-side.spec.js |
| TC-NEG-S08 | Negative (client-side) | corrupt token -> 401 -> session cleared and redirected with "expired" message | 07-negative-client-side.spec.js |
| TC-NEG-S09 | Negative (client-side) | expired (but correctly signed) token is rejected | 07-negative-client-side.spec.js |
| TC-NEG-S10 | Negative (client-side) | token signed with the wrong secret and role=admin is rejected (forgery) | 07-negative-client-side.spec.js |
| TC-NEG-S11 | Negative (client-side) | removing the token mid-session blocks the next protected navigation | 07-negative-client-side.spec.js |
| TC-NEG-S12 | Negative (client-side) | IDOR - a user cannot open another user\'s order (UI and API) | 07-negative-client-side.spec.js |
| TC-NEG-S13 | Negative (client-side) | IDOR - a user cannot cancel another user\'s order | 07-negative-client-side.spec.js |
| TC-NEG-S14 | Negative (client-side) | a deleted user\'s still-valid token no longer works | 07-negative-client-side.spec.js |
| TC-PROD-01 | Catalogue | first page shows 8 of 12 products with pager | 03-products.spec.js |
| TC-PROD-02 | Catalogue | pagination - next page shows the remaining 4 products | 03-products.spec.js |
| TC-PROD-03 | Catalogue | search by name (case-insensitive, partial) | 03-products.spec.js |
| TC-PROD-04 | Catalogue | search with no match shows empty state | 03-products.spec.js |
| TC-PROD-05 | Catalogue | search treats regex characters literally (no crash) | 03-products.spec.js |
| TC-PROD-06 | Catalogue | filter by category | 03-products.spec.js |
| TC-PROD-07 | Catalogue | filter by price range (inclusive bounds) | 03-products.spec.js |
| TC-PROD-08 | Catalogue | sort by price ascending and descending | 03-products.spec.js |
| TC-PROD-09 | Catalogue | "In stock" filter hides out-of-stock products | 03-products.spec.js |
| TC-PROD-10 | Catalogue | stock badges - out of stock and low stock | 03-products.spec.js |
| TC-PROD-11 | Catalogue | combined filters (category + search) | 03-products.spec.js |
| TC-PROD-12 | Catalogue | product card opens the detail page | 03-products.spec.js |
| TC-PROD-13 | Catalogue | out-of-stock product cannot be added (button disabled) | 03-products.spec.js |
| TC-PROD-14 | Catalogue | unknown product id shows an error on the detail page | 03-products.spec.js |
| TC-PROF-01 | Profile | user can update name, phone and address; change persists in the database | 02-profile.spec.js |
| TC-PROF-02 | Profile | validation - name too short | 02-profile.spec.js |
| TC-PROF-03 | Profile | validation - phone must be 10 digits | 02-profile.spec.js |
| TC-PROF-04 | Profile | password can be changed and the new password works for login | 02-profile.spec.js |
| TC-PROF-05 | Profile | wrong current password blocks the password change | 02-profile.spec.js |
| TC-PROF-06 | Profile | weak new password is rejected | 02-profile.spec.js |
| TC-REV-01 | Reviews | a customer who bought a product can review it and the rating updates | 03-products.spec.js |
| TC-REV-02 | Reviews | a customer who did not buy the product cannot review it | 03-products.spec.js |
| TC-REV-03 | Reviews | guests do not see the review form | 03-products.spec.js |
| TC-REV-04 | Reviews | a second review of the same product is rejected | 03-products.spec.js |
| TC-ROB-01 | Robustness | six simultaneous registrations with the same email -> exactly one account, no 500 | 08-robustness.spec.js |
| TC-ROB-02 | Robustness | the same cart submitted six times at the same moment creates only one order | 08-robustness.spec.js |
| TC-ROB-03 | Robustness | (control) two customers racing for the last units - stock never goes negative | 08-robustness.spec.js |
| TC-ROB-04 | Robustness | simultaneous add-to-cart requests never produce a server error or exceed 10 units | 08-robustness.spec.js |
| TC-ROB-05 | Robustness | cancelling the same order six times at the same moment restores stock only once | 08-robustness.spec.js |
| TC-ROB-06 | Robustness | checkout with a numeric full name / street | 08-robustness.spec.js |
| TC-ROB-07 | Robustness | checkout with shippingAddress = null | 08-robustness.spec.js |
| TC-ROB-08 | Robustness | product description sent as an object | 08-robustness.spec.js |
| TC-ROB-09 | Robustness | product price below one cent (0.005) | 08-robustness.spec.js |
| TC-ROB-10 | Robustness | review comment sent as an object | 08-robustness.spec.js |
| TC-ROB-11 | Robustness | profile address sent as an object | 08-robustness.spec.js |
| TC-ROB-12 | Robustness | passwords longer than 72 bytes must not be silently truncated (bcrypt limit) | 08-robustness.spec.js |
| TC-ROB-13 | Robustness | product names with HTML/script are rendered as text, not executed (XSS) | 08-robustness.spec.js |
| TC-ROB-14 | Robustness | an order keeps the price paid even if the admin changes the product price later | 08-robustness.spec.js |

Total: 150 test cases (per browser).
