import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, Product, Cart, Order, Review, CATEGORIES, ORDER_STATUSES } from './models.js';
import { seedProducts } from './seed.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const COUPONS = { SAVE10: { type: 'percent', value: 10 }, FLAT50: { type: 'flat', value: 50, min: 200 } };
const DECLINED_CARD = '4000000000000002'; // mock gateway: always declines
const TAX_RATE = 0.05;
const FREE_SHIPPING_AT = 100;
const SHIPPING_FEE = 10;

const round = (n) => Math.round(n * 100) / 100;
const sign = (u) => jwt.sign({ id: String(u._id), role: u.role }, SECRET, { expiresIn: '1h' });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, address: u.address });
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return bad(res, 'Authentication required', 401);
  try { req.user = jwt.verify(h.slice(7), SECRET); next(); }
  catch { bad(res, 'Invalid or expired token', 401); }
}
const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : bad(res, 'Admin access required', 403));
const validId = (req, res, next) => (mongoose.isValidObjectId(req.params.id) ? next() : bad(res, 'Invalid id'));

function validateProduct(b, partial = false) {
  const e = [];
  const has = (k) => !partial || b[k] !== undefined;
  if (has('name') && (typeof b.name !== 'string' || b.name.trim().length < 3 || b.name.trim().length > 100)) e.push('Name must be 3-100 characters');
  if (has('price') && (typeof b.price !== 'number' || !(b.price > 0) || b.price > 100000)) e.push('Price must be a number between 0.01 and 100000');
  if (has('stock') && (!Number.isInteger(b.stock) || b.stock < 0 || b.stock > 100000)) e.push('Stock must be a whole number >= 0');
  if (has('category') && !CATEGORIES.includes(b.category)) e.push('Invalid category');
  if (b.description !== undefined && String(b.description).length > 1000) e.push('Description max 1000 characters');
  return e;
}
const pickProduct = (b) => Object.fromEntries(['name', 'description', 'price', 'stock', 'category'].filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));

async function loadCart(userId) {
  const cart = (await Cart.findOne({ user: userId }).populate('items.product')) || { items: [] };
  // drop items whose product was deleted
  const items = cart.items.filter((i) => i.product).map((i) => ({
    product: i.product, qty: i.qty, lineTotal: round(i.product.price * i.qty),
  }));
  return { items, subtotal: round(items.reduce((s, i) => s + i.lineTotal, 0)), count: items.reduce((s, i) => s + i.qty, 0) };
}

function priceOrder(subtotal, couponCode) {
  let discount = 0;
  let coupon = '';
  if (couponCode) {
    const c = COUPONS[String(couponCode).toUpperCase()];
    if (!c) return { error: 'Invalid coupon code' };
    if (c.min && subtotal < c.min) return { error: `Coupon requires a minimum subtotal of ${c.min}` };
    discount = c.type === 'percent' ? round(subtotal * c.value / 100) : Math.min(c.value, subtotal);
    coupon = String(couponCode).toUpperCase();
  }
  const after = round(subtotal - discount);
  const shipping = after >= FREE_SHIPPING_AT || after === 0 ? 0 : SHIPPING_FEE;
  const tax = round(after * TAX_RATE);
  return { discount, coupon, shipping, tax, total: round(after + shipping + tax) };
}

function validatePayment(method, card) {
  if (method === 'cod') return null;
  if (method !== 'card') return 'Invalid payment method';
  const num = String(card?.number || '').replace(/\s/g, '');
  if (!/^\d{16}$/.test(num)) return 'Card number must be 16 digits';
  const m = /^(\d{2})\/(\d{2})$/.exec(card?.expiry || '');
  if (!m || +m[1] < 1 || +m[1] > 12) return 'Expiry must be MM/YY';
  const now = new Date();
  const expEnd = new Date(2000 + +m[2], +m[1], 1);
  if (expEnd <= now) return 'Card has expired';
  if (!/^\d{3}$/.test(String(card?.cvv || ''))) return 'CVV must be 3 digits';
  return null;
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // ================= AUTH =================
  app.post('/api/auth/register', wrap(async (req, res) => {
    const { name, email, password } = req.body || {};
    const e = [];
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 50) e.push('Name must be 2-50 characters');
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) e.push('Valid email is required');
    if (typeof password !== 'string' || !PASSWORD_RE.test(password)) e.push('Password must be 8+ characters with a letter and a digit');
    if (e.length) return bad(res, e.join('; '));
    if (await User.findOne({ email: email.toLowerCase() })) return bad(res, 'Email already registered', 409);
    const user = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  }));

  app.post('/api/auth/login', wrap(async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) return bad(res, 'Email and password are required');
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) return bad(res, 'Invalid email or password', 401);
    res.json({ token: sign(user), user: publicUser(user) });
  }));

  app.get('/api/auth/me', auth, wrap(async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) return bad(res, 'User not found', 401);
    res.json({ user: publicUser(user) });
  }));

  app.put('/api/auth/profile', auth, wrap(async (req, res) => {
    const { name, phone, address, currentPassword, newPassword } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) return bad(res, 'User not found', 401);
    const e = [];
    if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 50)) e.push('Name must be 2-50 characters');
    if (phone !== undefined && phone !== '' && !/^\d{10}$/.test(phone)) e.push('Phone must be 10 digits');
    if (address !== undefined && String(address).length > 200) e.push('Address max 200 characters');
    if (newPassword !== undefined && newPassword !== '') {
      if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) e.push('Current password is incorrect');
      else if (!PASSWORD_RE.test(newPassword)) e.push('New password must be 8+ characters with a letter and a digit');
      else user.password = await bcrypt.hash(newPassword, 10);
    }
    if (e.length) return bad(res, e.join('; '));
    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;
    await user.save();
    res.json({ user: publicUser(user) });
  }));

  // ================= PRODUCTS =================
  app.get('/api/products', wrap(async (req, res) => {
    const { search, category, minPrice, maxPrice, sort, inStock } = req.query;
    const q = {};
    if (search) q.name = { $regex: escapeRe(String(search)), $options: 'i' };
    if (category) q.category = String(category);
    if (minPrice || maxPrice) {
      q.price = {};
      if (minPrice !== undefined && minPrice !== '') q.price.$gte = Number(minPrice);
      if (maxPrice !== undefined && maxPrice !== '') q.price.$lte = Number(maxPrice);
      if (Object.values(q.price).some(Number.isNaN)) return bad(res, 'Price filters must be numbers');
    }
    if (inStock === 'true') q.stock = { $gt: 0 };
    const sorts = { 'price-asc': { price: 1 }, 'price-desc': { price: -1 }, 'name-asc': { name: 1 }, rating: { rating: -1 }, newest: { createdAt: -1 } };
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 8, 1), 50);
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const total = await Product.countDocuments(q);
    const products = await Product.find(q).sort(sorts[sort] || { name: 1 }).skip((page - 1) * limit).limit(limit);
    res.json({ products, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  }));

  app.get('/api/products/:id', validId, wrap(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) return bad(res, 'Product not found', 404);
    res.json({ product });
  }));

  app.post('/api/products', auth, adminOnly, wrap(async (req, res) => {
    const e = validateProduct(req.body || {});
    if (e.length) return bad(res, e.join('; '));
    res.status(201).json({ product: await Product.create(pickProduct(req.body)) });
  }));

  app.put('/api/products/:id', auth, adminOnly, validId, wrap(async (req, res) => {
    const e = validateProduct(req.body || {}, true);
    if (e.length) return bad(res, e.join('; '));
    const product = await Product.findByIdAndUpdate(req.params.id, pickProduct(req.body), { new: true });
    if (!product) return bad(res, 'Product not found', 404);
    res.json({ product });
  }));

  app.delete('/api/products/:id', auth, adminOnly, validId, wrap(async (req, res) => {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return bad(res, 'Product not found', 404);
    await Cart.updateMany({}, { $pull: { items: { product: product._id } } });
    await Review.deleteMany({ product: product._id });
    res.json({ message: 'Product deleted' });
  }));

  // ---- Reviews ----
  app.get('/api/products/:id/reviews', validId, wrap(async (req, res) => {
    res.json({ reviews: await Review.find({ product: req.params.id }).sort({ createdAt: -1 }) });
  }));

  app.post('/api/products/:id/reviews', auth, validId, wrap(async (req, res) => {
    const { rating, comment = '' } = req.body || {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Rating must be a whole number from 1 to 5');
    if (String(comment).length > 500) return bad(res, 'Comment max 500 characters');
    const product = await Product.findById(req.params.id);
    if (!product) return bad(res, 'Product not found', 404);
    const bought = await Order.exists({ user: req.user.id, 'items.product': product._id, status: { $ne: 'cancelled' } });
    if (!bought) return bad(res, 'Only customers who ordered this product can review it', 403);
    const user = await User.findById(req.user.id);
    try { await Review.create({ product: product._id, user: user._id, userName: user.name, rating, comment }); }
    catch (err) { if (err.code === 11000) return bad(res, 'You already reviewed this product', 409); throw err; }
    const agg = await Review.aggregate([{ $match: { product: product._id } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
    product.rating = round(agg[0].avg);
    product.reviewCount = agg[0].n;
    await product.save();
    res.status(201).json({ message: 'Review added', product });
  }));

  // ================= CART =================
  app.get('/api/cart', auth, wrap(async (req, res) => res.json(await loadCart(req.user.id))));

  app.post('/api/cart/items', auth, wrap(async (req, res) => {
    const { productId, qty = 1 } = req.body || {};
    if (!mongoose.isValidObjectId(productId)) return bad(res, 'Invalid product');
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) return bad(res, 'Quantity must be between 1 and 10');
    const product = await Product.findById(productId);
    if (!product) return bad(res, 'Product not found', 404);
    const cart = (await Cart.findOne({ user: req.user.id })) || new Cart({ user: req.user.id, items: [] });
    const existing = cart.items.find((i) => String(i.product) === productId);
    const newQty = (existing?.qty || 0) + qty;
    if (newQty > 10) return bad(res, 'Maximum 10 units per product', 400);
    if (newQty > product.stock) return bad(res, product.stock === 0 ? 'Product is out of stock' : `Only ${product.stock} left in stock`, 409);
    if (existing) existing.qty = newQty; else cart.items.push({ product: productId, qty });
    await cart.save();
    res.status(201).json(await loadCart(req.user.id));
  }));

  app.put('/api/cart/items/:id', auth, validId, wrap(async (req, res) => {
    const { qty } = req.body || {};
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) return bad(res, 'Quantity must be between 1 and 10');
    const cart = await Cart.findOne({ user: req.user.id });
    const item = cart?.items.find((i) => String(i.product) === req.params.id);
    if (!item) return bad(res, 'Item not in cart', 404);
    const product = await Product.findById(req.params.id);
    if (!product) return bad(res, 'Product no longer available', 404);
    if (qty > product.stock) return bad(res, `Only ${product.stock} left in stock`, 409);
    item.qty = qty;
    await cart.save();
    res.json(await loadCart(req.user.id));
  }));

  app.delete('/api/cart/items/:id', auth, validId, wrap(async (req, res) => {
    await Cart.updateOne({ user: req.user.id }, { $pull: { items: { product: req.params.id } } });
    res.json(await loadCart(req.user.id));
  }));

  app.post('/api/cart/preview', auth, wrap(async (req, res) => {
    const cart = await loadCart(req.user.id);
    const p = priceOrder(cart.subtotal, req.body?.coupon);
    if (p.error) return bad(res, p.error);
    res.json({ subtotal: cart.subtotal, ...p });
  }));

  // ================= ORDERS =================
  app.post('/api/orders', auth, wrap(async (req, res) => {
    const { shippingAddress: a = {}, paymentMethod, card, coupon } = req.body || {};
    const e = [];
    if (!a.fullName || a.fullName.trim().length < 2) e.push('Full name is required');
    if (!a.street || a.street.trim().length < 5) e.push('Street address is required (min 5 characters)');
    if (!a.city || a.city.trim().length < 2) e.push('City is required');
    if (!/^\d{5,6}$/.test(a.zip || '')) e.push('ZIP must be 5-6 digits');
    if (!/^\d{10}$/.test(a.phone || '')) e.push('Phone must be 10 digits');
    const payErr = validatePayment(paymentMethod, card);
    if (payErr) e.push(payErr);
    if (e.length) return bad(res, e.join('; '));

    const cart = await loadCart(req.user.id);
    if (!cart.items.length) return bad(res, 'Your cart is empty');
    const p = priceOrder(cart.subtotal, coupon);
    if (p.error) return bad(res, p.error);

    // stock check first (clear message), payment second, then atomic reservation
    for (const i of cart.items) {
      if (i.product.stock < i.qty) return bad(res, `Insufficient stock for "${i.product.name}" (only ${i.product.stock} left)`, 409);
    }
    if (paymentMethod === 'card' && String(card.number).replace(/\s/g, '') === DECLINED_CARD) return bad(res, 'Payment declined by the card issuer', 402);

    const reserved = [];
    for (const i of cart.items) {
      const r = await Product.updateOne({ _id: i.product._id, stock: { $gte: i.qty } }, { $inc: { stock: -i.qty } });
      if (r.modifiedCount === 0) {
        for (const x of reserved) await Product.updateOne({ _id: x.product._id }, { $inc: { stock: x.qty } });
        return bad(res, `Insufficient stock for "${i.product.name}"`, 409);
      }
      reserved.push(i);
    }
    const order = await Order.create({
      user: req.user.id,
      items: cart.items.map((i) => ({ product: i.product._id, name: i.product.name, price: i.product.price, qty: i.qty })),
      subtotal: cart.subtotal, ...p, paymentMethod,
      shippingAddress: { fullName: a.fullName.trim(), street: a.street.trim(), city: a.city.trim(), zip: a.zip, phone: a.phone },
    });
    await Cart.deleteOne({ user: req.user.id });
    res.status(201).json({ order });
  }));

  app.get('/api/orders', auth, wrap(async (req, res) => {
    res.json({ orders: await Order.find({ user: req.user.id }).sort({ createdAt: -1 }) });
  }));

  app.get('/api/orders/:id', auth, validId, wrap(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) return bad(res, 'Order not found', 404);
    if (String(order.user) !== req.user.id && req.user.role !== 'admin') return bad(res, 'Forbidden', 403);
    res.json({ order });
  }));

  app.post('/api/orders/:id/cancel', auth, validId, wrap(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) return bad(res, 'Order not found', 404);
    if (String(order.user) !== req.user.id) return bad(res, 'Forbidden', 403);
    if (order.status !== 'placed') return bad(res, `Cannot cancel an order that is ${order.status}`, 409);
    order.status = 'cancelled';
    await order.save();
    for (const i of order.items) if (i.product) await Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty } });
    res.json({ order });
  }));

  // ================= ADMIN =================
  app.get('/api/admin/orders', auth, adminOnly, wrap(async (_req, res) => {
    res.json({ orders: await Order.find().sort({ createdAt: -1 }).populate('user', 'name email') });
  }));

  const FLOW = { placed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };
  app.put('/api/admin/orders/:id/status', auth, adminOnly, validId, wrap(async (req, res) => {
    const { status } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) return bad(res, 'Invalid status');
    const order = await Order.findById(req.params.id);
    if (!order) return bad(res, 'Order not found', 404);
    if (!FLOW[order.status].includes(status)) return bad(res, `Cannot move order from ${order.status} to ${status}`, 409);
    order.status = status;
    await order.save();
    if (status === 'cancelled') for (const i of order.items) if (i.product) await Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty } });
    res.json({ order });
  }));

  app.get('/api/admin/stats', auth, adminOnly, wrap(async (_req, res) => {
    const [users, products, orders, rev, lowStock] = await Promise.all([
      User.countDocuments({ role: 'user' }), Product.countDocuments(), Order.countDocuments(),
      Order.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Product.countDocuments({ stock: { $lte: 5 } }),
    ]);
    res.json({ users, products, orders, revenue: round(rev[0]?.total || 0), lowStock });
  }));

  app.get('/api/admin/users', auth, adminOnly, wrap(async (_req, res) => {
    res.json({ users: (await User.find().sort({ createdAt: -1 })).map(publicUser) });
  }));

  // ================= TEST SUPPORT (opt-in) =================
  if (process.env.ENABLE_TEST_RESET === 'true') {
    app.post('/api/test/reset', wrap(async (_req, res) => {
      await Promise.all([Cart.deleteMany({}), Order.deleteMany({}), Review.deleteMany({}), Product.deleteMany({})]);
      await User.deleteMany({ role: { $ne: 'admin' } });
      await seedProducts();
      res.json({ message: 'reset' });
    }));
  }

  app.use((err, _req, res, _next) => {
    // body-parser errors (malformed JSON, payload too large) carry a 4xx status: pass it through
    if (err.status >= 400 && err.status < 500) return bad(res, err.type === 'entity.parse.failed' ? 'Malformed JSON body' : err.message, err.status);
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}
