import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import { api, getUser, getToken, clearSession } from './api.js';
import Products from './pages/Products.jsx';
import ProductDetail from './pages/ProductDetail.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import { OrderList, OrderDetail } from './pages/Orders.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Profile from './pages/Profile.jsx';
import Admin from './pages/Admin.jsx';

function Protected({ children, admin }) {
  const loc = useLocation();
  if (!getToken()) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (admin && getUser()?.role !== 'admin')
    return <p data-testid="forbidden" className="card error">403 - You are not authorized to view this page.</p>;
  return children;
}

function Nav() {
  const [user, setUser] = useState(getUser());
  const nav = useNavigate();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sync = () => setUser(getUser());
    window.addEventListener('session-changed', sync);
    return () => window.removeEventListener('session-changed', sync);
  }, []);

  useEffect(() => {
    const load = () => {
      if (!getToken()) return setCount(0);
      api('/cart').then((c) => setCount(c.count)).catch(() => setCount(0));
    };
    load();
    window.addEventListener('cart-changed', load);
    return () => window.removeEventListener('cart-changed', load);
  }, []);

  const logout = () => { clearSession(); nav('/login'); window.location.reload(); };
  return (
    <header className="nav">
      <Link to="/" className="brand" data-testid="brand">ShopEase</Link>
      <nav>
        <Link to="/" data-testid="nav-products">Shop</Link>
        {getToken() ? (
          <>
            <Link to="/cart" data-testid="nav-cart">Cart (<span data-testid="cart-count">{count}</span>)</Link>
            <Link to="/orders" data-testid="nav-orders">Orders</Link>
            {user?.role === 'admin' && <Link to="/admin" data-testid="nav-admin">Admin</Link>}
            <Link to="/profile" data-testid="nav-user">{user?.name}</Link>
            <button data-testid="logout-btn" onClick={logout}>Logout</button>
          </>
        ) : (
          <>
            <Link to="/login" data-testid="nav-login">Login</Link>
            <Link to="/register" data-testid="nav-register">Register</Link>
          </>
        )}
      </nav>
    </header>
  );
}

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Routes>
          <Route path="/" element={<Products />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Protected><Cart /></Protected>} />
          <Route path="/checkout" element={<Protected><Checkout /></Protected>} />
          <Route path="/orders" element={<Protected><OrderList /></Protected>} />
          <Route path="/orders/:id" element={<Protected><OrderDetail /></Protected>} />
          <Route path="/profile" element={<Protected><Profile /></Protected>} />
          <Route path="/admin" element={<Protected admin><Admin /></Protected>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<p data-testid="not-found" className="card">404 - Page not found</p>} />
        </Routes>
      </main>
    </>
  );
}
