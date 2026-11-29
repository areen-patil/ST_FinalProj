import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api, money, cartChanged } from '../api.js';

export default function Cart() {
  const [cart, setCart] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setError(''); setCart(await api('/cart')); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const update = async (productId, qty) => {
    try { setError(''); setCart(await api('/cart/items/' + productId, { method: 'PUT', body: { qty } })); cartChanged(); }
    catch (e) { setError(e.message); }
  };
  const remove = async (productId) => {
    try { setError(''); setCart(await api('/cart/items/' + productId, { method: 'DELETE' })); cartChanged(); }
    catch (e) { setError(e.message); }
  };

  if (!cart && error) return <p role="alert" data-testid="cart-error" className="card error">{error} <button data-testid="retry-btn" onClick={load}>Retry</button></p>;
  if (!cart) return <p data-testid="loading">Loading...</p>;

  return (
    <section className="card">
      <h2>Your cart</h2>
      {error && <p role="alert" data-testid="cart-error" className="error">{error}</p>}
      {cart.items.length === 0 ? (
        <p data-testid="cart-empty">Your cart is empty. <Link to="/">Continue shopping</Link></p>
      ) : (
        <>
          <table>
            <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th><th /></tr></thead>
            <tbody>
              {cart.items.map((i) => (
                <tr key={i.product._id} data-testid="cart-item">
                  <td><Link to={`/products/${i.product._id}`}>{i.product.name}</Link></td>
                  <td>{money(i.product.price)}</td>
                  <td>
                    <button data-testid="qty-dec" disabled={i.qty <= 1} onClick={() => update(i.product._id, i.qty - 1)}>-</button>
                    <span data-testid="item-qty" className="qty">{i.qty}</span>
                    <button data-testid="qty-inc" disabled={i.qty >= 10} onClick={() => update(i.product._id, i.qty + 1)}>+</button>
                  </td>
                  <td data-testid="line-total">{money(i.lineTotal)}</td>
                  <td><button data-testid="remove-item" onClick={() => remove(i.product._id)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Subtotal: <span data-testid="cart-subtotal">{money(cart.subtotal)}</span></h3>
          <Link to="/checkout"><button data-testid="checkout-btn">Proceed to checkout</button></Link>
        </>
      )}
    </section>
  );
}
