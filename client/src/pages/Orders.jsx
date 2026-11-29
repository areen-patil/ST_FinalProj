import { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, money } from '../api.js';

export function OrderList() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setOrders((await api('/orders')).orders); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <p role="alert" data-testid="orders-error" className="card error">{error} <button data-testid="retry-btn" onClick={load}>Retry</button></p>;
  if (!orders) return <p data-testid="loading">Loading...</p>;
  return (
    <section className="card">
      <h2>My orders</h2>
      {orders.length === 0 ? <p data-testid="no-orders">You have no orders yet.</p> : (
        <table>
          <thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o._id} data-testid="order-row">
                <td><Link to={`/orders/${o._id}`} data-testid="order-link">#{o._id.slice(-6)}</Link></td>
                <td>{new Date(o.createdAt).toLocaleDateString()}</td>
                <td>{money(o.total)}</td>
                <td><span className={`pill s-${o.status}`} data-testid="order-status">{o.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setError(''); setOrder((await api('/orders/' + id)).order); } catch (e) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const cancel = async () => {
    if (!window.confirm('Cancel this order?')) return;
    try { setError(''); setOrder((await api(`/orders/${id}/cancel`, { method: 'POST' })).order); }
    catch (e) { setError(e.message); }
  };

  if (!order) return error ? <p role="alert" data-testid="order-error" className="card error">{error}</p> : <p data-testid="loading">Loading...</p>;
  const a = order.shippingAddress;
  return (
    <section className="card">
      {params.get('placed') && <p data-testid="order-success" className="ok">Thank you! Your order was placed successfully.</p>}
      <h2>Order #{order._id.slice(-6)} <span className={`pill s-${order.status}`} data-testid="order-status">{order.status}</span></h2>
      {error && <p role="alert" data-testid="order-error" className="error">{error}</p>}
      <table>
        <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Total</th></tr></thead>
        <tbody>
          {order.items.map((i, k) => (
            <tr key={k} data-testid="order-item"><td>{i.name}</td><td>{money(i.price)}</td><td>{i.qty}</td><td>{money(i.price * i.qty)}</td></tr>
          ))}
        </tbody>
      </table>
      <p>Subtotal {money(order.subtotal)} · Discount -{money(order.discount)}{order.coupon && ` (${order.coupon})`} · Shipping {money(order.shipping)} · Tax {money(order.tax)}</p>
      <h3>Total: <span data-testid="order-total">{money(order.total)}</span></h3>
      <p>Payment: {order.paymentMethod === 'card' ? 'Card' : 'Cash on delivery'}</p>
      <p>Ship to: {a.fullName}, {a.street}, {a.city} {a.zip} ({a.phone})</p>
      {order.status === 'placed' && <button data-testid="cancel-order" onClick={cancel}>Cancel order</button>}
    </section>
  );
}
