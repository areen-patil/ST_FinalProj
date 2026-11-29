import { useEffect, useState, useCallback } from 'react';
import { api, money } from '../api.js';

const EMPTY = { name: '', description: '', price: '', stock: '', category: 'Electronics' };
const NEXT = { placed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };

function Stats() {
  const [s, setS] = useState(null);
  useEffect(() => { api('/admin/stats').then(setS).catch(() => {}); }, []);
  if (!s) return <p data-testid="loading">Loading...</p>;
  return (
    <div className="grid stats" data-testid="stats">
      <div className="card"><small>Customers</small><h3 data-testid="stat-users">{s.users}</h3></div>
      <div className="card"><small>Products</small><h3 data-testid="stat-products">{s.products}</h3></div>
      <div className="card"><small>Orders</small><h3 data-testid="stat-orders">{s.orders}</h3></div>
      <div className="card"><small>Revenue</small><h3 data-testid="stat-revenue">{money(s.revenue)}</h3></div>
      <div className="card"><small>Low stock (≤5)</small><h3 data-testid="stat-lowstock">{s.lowStock}</h3></div>
    </div>
  );
}

function ProductsAdmin() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try { setError(''); setProducts((await api('/products?limit=50')).products); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const price = Number(form.price);
    const stock = Number(form.stock);
    if (form.name.trim().length < 3) return setFormError('Name must be at least 3 characters');
    if (form.price === '' || !(price > 0)) return setFormError('Price must be greater than 0');
    if (form.stock === '' || !Number.isInteger(stock) || stock < 0) return setFormError('Stock must be a whole number >= 0');
    try {
      const body = { ...form, price, stock };
      if (editingId) await api('/products/' + editingId, { method: 'PUT', body });
      else await api('/products', { method: 'POST', body });
      setForm(EMPTY); setEditingId(null); load();
    } catch (err) { setFormError(err.message); }
  };
  const edit = (p) => { setEditingId(p._id); setForm({ name: p.name, description: p.description, price: String(p.price), stock: String(p.stock), category: p.category }); };
  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.name}"?`)) return;
    try { await api('/products/' + p._id, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); }
  };

  return (
    <>
      <form className="card" onSubmit={submit} noValidate>
        <h3>{editingId ? 'Edit product' : 'Add product'}</h3>
        {formError && <p role="alert" data-testid="product-form-error" className="error">{formError}</p>}
        <label>Name<input data-testid="ap-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Description<textarea data-testid="ap-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <div className="row">
          <label>Price<input data-testid="ap-price" type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          <label>Stock<input data-testid="ap-stock" type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></label>
          <label>Category
            <select data-testid="ap-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {['Electronics', 'Books', 'Clothing', 'Home'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <button data-testid="ap-submit">{editingId ? 'Update product' : 'Add product'}</button>
        {editingId && <button type="button" data-testid="ap-cancel" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel</button>}
      </form>
      {error && <p role="alert" data-testid="admin-error" className="error">{error}</p>}
      <table className="card" data-testid="admin-product-table">
        <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th /></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p._id} data-testid="admin-product-row">
              <td data-testid="ap-row-name">{p.name}</td><td>{p.category}</td><td>{money(p.price)}</td><td data-testid="ap-row-stock">{p.stock}</td>
              <td><button data-testid="ap-edit" onClick={() => edit(p)}>Edit</button><button data-testid="ap-delete" onClick={() => remove(p)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function OrdersAdmin() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setOrders((await api('/admin/orders')).orders); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const move = async (o, status) => {
    try { await api(`/admin/orders/${o._id}/status`, { method: 'PUT', body: { status } }); load(); } catch (e) { setError(e.message); }
  };
  return (
    <>
      {error && <p role="alert" data-testid="admin-error" className="error">{error}</p>}
      <table className="card" data-testid="admin-order-table">
        <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o._id} data-testid="admin-order-row">
              <td>#{o._id.slice(-6)}</td><td>{o.user?.email}</td><td>{money(o.total)}</td>
              <td data-testid="admin-order-status">{o.status}</td>
              <td>{NEXT[o.status].map((s) => <button key={s} data-testid={`mark-${s}`} onClick={() => move(o, s)}>Mark {s}</button>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function UsersAdmin() {
  const [users, setUsers] = useState([]);
  useEffect(() => { api('/admin/users').then((d) => setUsers(d.users)).catch(() => {}); }, []);
  return (
    <table className="card" data-testid="user-table">
      <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
      <tbody>{users.map((u) => <tr key={u.id} data-testid="user-row"><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td></tr>)}</tbody>
    </table>
  );
}

export default function Admin() {
  const [tab, setTab] = useState('dashboard');
  return (
    <>
      <div className="tabs">
        {['dashboard', 'products', 'orders', 'users'].map((t) => (
          <button key={t} data-testid={`tab-${t}`} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'dashboard' && <Stats />}
      {tab === 'products' && <ProductsAdmin />}
      {tab === 'orders' && <OrdersAdmin />}
      {tab === 'users' && <UsersAdmin />}
    </>
  );
}
