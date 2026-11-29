import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api, money, cartChanged, getUser } from '../api.js';

export default function Checkout() {
  const nav = useNavigate();
  const [cart, setCart] = useState(null);
  const [addr, setAddr] = useState({ fullName: getUser()?.name || '', street: '', city: '', zip: '', phone: '' });
  const [method, setMethod] = useState('card');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [couponInput, setCouponInput] = useState('');
  const [pricing, setPricing] = useState(null);
  const [couponMsg, setCouponMsg] = useState({ type: '', text: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPricing = async (coupon) => {
    const p = await api('/cart/preview', { method: 'POST', body: { coupon } });
    setPricing(p);
    return p;
  };

  useEffect(() => {
    (async () => {
      try { setCart(await api('/cart')); await loadPricing(''); }
      catch (e) { setError(e.message); }
    })();
  }, []);

  const applyCoupon = async () => {
    setCouponMsg({ type: '', text: '' });
    try { await loadPricing(couponInput); setCouponMsg({ type: 'ok', text: couponInput ? 'Coupon applied' : '' }); }
    catch (e) { setCouponMsg({ type: 'error', text: e.message }); loadPricing('').catch(() => {}); }
  };

  const validate = () => {
    const e = {};
    if (addr.fullName.trim().length < 2) e.fullName = 'Full name is required';
    if (addr.street.trim().length < 5) e.street = 'Street address is required (min 5 characters)';
    if (addr.city.trim().length < 2) e.city = 'City is required';
    if (!/^\d{5,6}$/.test(addr.zip)) e.zip = 'ZIP must be 5-6 digits';
    if (!/^\d{10}$/.test(addr.phone)) e.phone = 'Phone must be 10 digits';
    if (method === 'card') {
      if (!/^\d{16}$/.test(card.number.replace(/\s/g, ''))) e.number = 'Card number must be 16 digits';
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) e.expiry = 'Expiry must be MM/YY';
      if (!/^\d{3}$/.test(card.cvv)) e.cvv = 'CVV must be 3 digits';
    }
    return e;
  };

  const place = async (ev) => {
    ev.preventDefault();
    setError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        body: { shippingAddress: addr, paymentMethod: method, card: method === 'card' ? card : undefined, coupon: couponInput || undefined },
      });
      cartChanged();
      nav(`/orders/${order._id}?placed=1`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  if (!cart) return error ? <p role="alert" data-testid="checkout-error" className="card error">{error}</p> : <p data-testid="loading">Loading...</p>;
  if (cart.items.length === 0) return <p data-testid="cart-empty" className="card">Your cart is empty. <Link to="/">Shop now</Link></p>;

  const f = (key, label, obj, setObj, extra = {}) => (
    <label>{label}
      <input data-testid={`co-${key}`} value={obj[key]} onChange={(e) => setObj({ ...obj, [key]: e.target.value })} {...extra} />
      {errors[key] && <span className="error" data-testid={`co-${key}-error`}>{errors[key]}</span>}
    </label>
  );

  return (
    <form className="checkout" onSubmit={place} noValidate>
      <section className="card">
        <h2>Shipping address</h2>
        {f('fullName', 'Full name', addr, setAddr)}
        {f('street', 'Street', addr, setAddr)}
        {f('city', 'City', addr, setAddr)}
        {f('zip', 'ZIP', addr, setAddr)}
        {f('phone', 'Phone', addr, setAddr)}

        <h2>Payment</h2>
        <label className="inline"><input type="radio" data-testid="pay-card" checked={method === 'card'} onChange={() => setMethod('card')} /> Card</label>
        <label className="inline"><input type="radio" data-testid="pay-cod" checked={method === 'cod'} onChange={() => setMethod('cod')} /> Cash on delivery</label>
        {method === 'card' && (
          <>
            {f('number', 'Card number', card, setCard, { placeholder: '4242 4242 4242 4242' })}
            {f('expiry', 'Expiry (MM/YY)', card, setCard, { placeholder: '12/30' })}
            {f('cvv', 'CVV', card, setCard, { type: 'password' })}
          </>
        )}
      </section>

      <section className="card">
        <h2>Order summary</h2>
        {cart.items.map((i) => <p key={i.product._id} data-testid="summary-item">{i.product.name} × {i.qty} — {money(i.lineTotal)}</p>)}
        <div className="row">
          <input data-testid="coupon-input" placeholder="Coupon (SAVE10, FLAT50)" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} />
          <button type="button" data-testid="coupon-apply" onClick={applyCoupon}>Apply</button>
        </div>
        {couponMsg.text && <p data-testid="coupon-msg" role="alert" className={couponMsg.type === 'ok' ? 'ok' : 'error'}>{couponMsg.text}</p>}
        {pricing && (
          <table className="totals">
            <tbody>
              <tr><td>Subtotal</td><td data-testid="sum-subtotal">{money(pricing.subtotal)}</td></tr>
              <tr><td>Discount</td><td data-testid="sum-discount">-{money(pricing.discount)}</td></tr>
              <tr><td>Shipping</td><td data-testid="sum-shipping">{money(pricing.shipping)}</td></tr>
              <tr><td>Tax (5%)</td><td data-testid="sum-tax">{money(pricing.tax)}</td></tr>
              <tr><th>Total</th><th data-testid="sum-total">{money(pricing.total)}</th></tr>
            </tbody>
          </table>
        )}
        {error && <p role="alert" data-testid="checkout-error" className="error">{error}</p>}
        <button data-testid="place-order" disabled={busy}>{busy ? 'Placing order...' : 'Place order'}</button>
      </section>
    </form>
  );
}
