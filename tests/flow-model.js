// Page-flow model of the ShopEase UI: the pages (nodes) and the transitions (edges) a user can trigger.
// Built from the routes in client/src/App.jsx and the links / redirects in client/src/pages/*.jsx.
// Used by scripts/flow-coverage.js to measure page and transition coverage of the E2E suite.

export const PAGES = ['/', '/products/:id', '/login', '/register', '/cart', '/checkout', '/orders', '/orders/:id', '/profile', '/admin', '404'];

export const PROTECTED = ['/cart', '/checkout', '/orders', '/orders/:id', '/profile', '/admin'];

/** Map a concrete pathname to its page node. */
export function pageOf(pathname) {
  if (pathname === '/') return '/';
  if (/^\/products\/[^/]+$/.test(pathname)) return '/products/:id';
  if (/^\/orders\/[^/]+$/.test(pathname)) return '/orders/:id';
  return PAGES.includes(pathname) ? pathname : '404';
}

// [id, from, to, how]. from '*' = any page (navigation bar, present on every page).
export const TRANSITIONS = [
  // catalogue and product
  ['T01', '/', '/products/:id', 'click a product card'],
  ['T02', '/products/:id', '/login', 'guest clicks Add to cart'],
  ['T03', '/login', '/products/:id', 'login returns to the product (?next=)'],
  // authentication pages
  ['T04', '/login', '/', 'successful login without ?next'],
  ['T05', '/register', '/', 'successful registration'],
  ['T06', '/login', '/register', '"Register" link on the login form'],
  ['T07', '/register', '/login', '"Login" link on the register form'],
  // cart and checkout
  ['T08', '/cart', '/checkout', 'Checkout button'],
  ['T09', '/cart', '/products/:id', 'product link in a cart line'],
  ['T10', '/cart', '/', '"Continue shopping" link in the empty cart'],
  ['T11', '/checkout', '/orders/:id', 'order placed -> confirmation page'],
  ['T12', '/checkout', '/', 'shop link shown when the cart is empty'],
  // orders
  ['T13', '/orders', '/orders/:id', 'open an order from the list'],
  // route guard: protected page opened without a session -> login
  ['T14', '/cart', '/login', 'route guard (no session) or expired session'],
  ['T15', '/checkout', '/login', 'route guard (no session) or expired session'],
  ['T16', '/orders', '/login', 'route guard (no session) or expired session'],
  ['T17', '/orders/:id', '/login', 'route guard (no session) or expired session'],
  ['T18', '/profile', '/login', 'route guard (no session) or expired session'],
  ['T19', '/admin', '/login', 'route guard (no session) or expired session'],
  // login returns the user to the protected page they asked for (?next=)
  ['T20', '/login', '/cart', 'login returns to the requested page'],
  ['T21', '/login', '/checkout', 'login returns to the requested page'],
  ['T22', '/login', '/orders', 'login returns to the requested page'],
  ['T23', '/login', '/profile', 'login returns to the requested page'],
  ['T24', '/login', '/admin', 'login returns to the requested page'],
  // navigation bar (available from every page)
  ['T25', '*', '/', 'brand / "Shop" link'],
  ['T26', '*', '/cart', '"Cart" link'],
  ['T27', '*', '/orders', '"Orders" link'],
  ['T28', '*', '/profile', 'user name link'],
  ['T29', '*', '/admin', '"Admin" link (admins only)'],
  ['T30', '*', '/login', '"Login" link or Logout'],
  ['T31', '*', '/register', '"Register" link'],
];
