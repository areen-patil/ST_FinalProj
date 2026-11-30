// Hand-written mutants for mutation testing of the E2E suite.
// Each mutant changes ONE small piece of application code the way a developer mistake would.
// [id, file (relative to the repo root), original text (must occur exactly once), mutated text, operator, description]
// Operators: ROR relational operator replacement, AOR arithmetic operator replacement, CRP constant
// replacement, SDL statement deletion, COR condition replacement, MWD middleware deletion.
export const MUTANTS = [
  // ---- pricing ----
  ['M01', 'server/src/app.js', 'after >= FREE_SHIPPING_AT || after === 0', 'after > FREE_SHIPPING_AT || after === 0', 'ROR', 'free shipping starts above $100 instead of at $100'],
  ['M02', 'server/src/app.js', 'if (c.min && subtotal < c.min)', 'if (c.min && subtotal <= c.min)', 'ROR', 'FLAT50 refused at exactly the $200 minimum'],
  ['M03', 'server/src/app.js', 'const TAX_RATE = 0.05;', 'const TAX_RATE = 0.06;', 'CRP', 'tax rate 6% instead of 5%'],
  ['M04', 'server/src/app.js', 'round(subtotal * c.value / 100)', 'round(subtotal * c.value / 10)', 'AOR', 'percentage coupon 10x too large'],
  ['M05', 'server/src/app.js', 'Math.min(c.value, subtotal)', 'Math.max(c.value, subtotal)', 'COR', 'flat coupon cap uses max instead of min'],
  // ---- access control ----
  ['M06', 'server/src/app.js', "if (String(order.user) !== req.user.id && req.user.role !== 'admin') return bad(res, 'Forbidden', 403);", '', 'SDL', 'ownership check removed from order detail'],
  ['M07', 'server/src/app.js', "if (String(order.user) !== req.user.id) return bad(res, 'Forbidden', 403);", '', 'SDL', 'ownership check removed from order cancel'],
  ['M08', 'server/src/app.js', "app.post('/api/products', auth, adminOnly, wrap(", "app.post('/api/products', auth, wrap(", 'MWD', 'admin check removed from product creation'],
  ['M09', 'server/src/app.js', "req.user.role === 'admin' ? next()", "req.user.role !== 'guest' ? next()", 'COR', 'every logged-in user passes the admin check'],
  ['M10', 'server/src/app.js', 'jwt.verify(h.slice(7), SECRET)', 'jwt.verify(h.slice(7), SECRET, { ignoreExpiration: true })', 'COR', 'expired tokens accepted'],
  ['M11', 'server/src/app.js', 'if (!user || !(await bcrypt.compare(password, user.password)))', 'if (!user)', 'SDL', 'login does not check the password'],
  ['M12', 'server/src/app.js', 'if (!bought) return bad(', 'if (false) return bad(', 'COR', 'anyone can review without buying'],
  // ---- cart and stock ----
  ['M13', 'server/src/app.js', "if (newQty > 10) return bad(res, 'Maximum 10 units per product', 400);", "if (newQty > 11) return bad(res, 'Maximum 10 units per product', 400);", 'ROR', 'cart allows 11 units of a product'],
  ['M14', 'server/src/app.js', 'if (newQty > product.stock) return bad(', 'if (newQty > product.stock + 1) return bad(', 'AOR', 'cart allows one unit more than the stock'],
  ['M15', 'server/src/app.js', '{ $inc: { stock: -i.qty } }', '{ $inc: { stock: -1 } }', 'CRP', 'checkout decrements stock by 1 regardless of quantity'],
  // (4 leading spaces make this unique: the admin-cancel copy of the loop is preceded by "if (...) ")
  ['M16', 'server/src/app.js', '    for (const i of order.items) if (i.product) await Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty } });', '', 'SDL', 'customer cancel does not restore stock'],
  ['M17', 'server/src/app.js', 'if (i.product.stock < i.qty) return bad(', 'if (i.product.stock < i.qty - 1) return bad(', 'AOR', 'pre-payment stock check off by one'],
  ['M18', 'server/src/app.js', 'await Cart.updateMany({}, { $pull: { items: { product: product._id } } });', '', 'SDL', 'deleted product is not removed from carts'],
  ['M19', 'server/src/app.js', "=== DECLINED_CARD) return bad(res, 'Payment declined", "=== 'never') return bad(res, 'Payment declined", 'CRP', 'declined card is accepted'],
  // ---- order state machine ----
  ['M20', 'server/src/app.js', "if (order.status !== 'placed') return bad(res, `Cannot cancel", "if (order.status === 'delivered') return bad(res, `Cannot cancel", 'COR', 'customer can cancel a shipped order'],
  ['M21', 'server/src/app.js', "shipped: ['delivered']", "shipped: ['delivered', 'cancelled']", 'CRP', 'admin can cancel a shipped order'],
  ['M22', 'server/src/app.js', "placed: ['shipped', 'cancelled']", "placed: ['shipped', 'cancelled', 'delivered']", 'CRP', 'admin can skip shipping (placed -> delivered)'],
  ['M23', 'server/src/app.js', "{ $match: { status: { $ne: 'cancelled' } } }", '{ $match: {} }', 'COR', 'revenue includes cancelled orders'],
  // ---- registration ----
  ['M24', 'server/src/app.js', "if (await User.findOne({ email: email.toLowerCase() })) return bad(res, 'Email already registered', 409);", '', 'SDL', 'duplicate-email check removed'],
  ['M25', 'server/src/app.js', 'const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\\d).{8,}$/;', 'const PASSWORD_RE = /^(?=.*[A-Za-z]).{8,}$/;', 'COR', 'server accepts passwords without a digit'],
  // ---- catalogue ----
  ['M26', 'server/src/app.js', "q.name = { $regex: escapeRe(String(search)), $options: 'i' }", "q.name = { $regex: escapeRe(String(search)), $options: '' }", 'CRP', 'search becomes case-sensitive'],
  ['M27', 'server/src/app.js', "q.name = { $regex: escapeRe(String(search)), $options: 'i' }", "q.name = { $regex: String(search), $options: 'i' }", 'SDL', 'regex characters in search are not escaped'],
  ['M28', 'server/src/app.js', 'q.stock = { $gt: 0 }', 'q.stock = { $gte: 0 }', 'ROR', 'in-stock filter includes out-of-stock products'],
  ['M29', 'server/src/app.js', 'q.price.$gte = Number(minPrice)', 'q.price.$gt = Number(minPrice)', 'ROR', 'minimum price bound becomes exclusive'],
  ['M30', 'server/src/app.js', "'price-desc': { price: -1 }", "'price-desc': { price: 1 }", 'CRP', 'price high-low sorts low-high'],
  ['M31', 'server/src/app.js', '.skip((page - 1) * limit)', '.skip((page - 1) * (limit - 1))', 'AOR', 'pages overlap by one product'],
  // ---- client (React) ----
  ['M32', 'client/src/App.jsx', 'if (!getToken()) return <Navigate', 'if (false) return <Navigate', 'COR', 'route guard does not redirect guests'],
  ['M33', 'client/src/api.js', 'if (res.status === 401 && getToken()) {', 'if (res.status === 499 && getToken()) {', 'CRP', 'client ignores 401 (session not cleared)'],
  ['M34', 'client/src/pages/Auth.jsx', "if (!/^(?=.*[A-Za-z])(?=.*\\d).{8,}$/.test(form.password)) e.password", "if (!/^.{8,}$/.test(form.password)) e.password", 'COR', 'register form accepts passwords without a letter/digit'],
  ['M35', 'client/src/pages/Checkout.jsx', '<button data-testid="place-order" disabled={busy}>', '<button data-testid="place-order" disabled={false}>', 'CRP', 'Place-order button is not disabled while submitting'],
];

// Equivalent mutants: the mutated program behaves exactly like the original for every input, so no test
// can kill them. They are reported but excluded from the mutation score.
export const EQUIVALENT = {
  M18: 'loadCart() already drops cart lines whose product no longer exists, so carts look and price the same with or without the clean-up',
};
