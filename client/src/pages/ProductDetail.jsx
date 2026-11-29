import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, getToken, money, cartChanged } from '../api.js';

export default function ProductDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [rv, setRv] = useState({ rating: 5, comment: '' });
  const [rvMsg, setRvMsg] = useState({ type: '', text: '' });

  const load = useCallback(async () => {
    try {
      setError('');
      const [p, r] = await Promise.all([api('/products/' + id), api(`/products/${id}/reviews`)]);
      setProduct(p.product);
      setReviews(r.reviews);
    } catch (e) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    setMsg(''); setError('');
    if (!getToken()) return nav(`/login?next=${encodeURIComponent('/products/' + id)}`);
    try {
      await api('/cart/items', { method: 'POST', body: { productId: id, qty: Number(qty) } });
      cartChanged();
      setMsg('Added to cart');
    } catch (e) { setError(e.message); }
  };

  const review = async (e) => {
    e.preventDefault();
    setRvMsg({ type: '', text: '' });
    try {
      await api(`/products/${id}/reviews`, { method: 'POST', body: { rating: Number(rv.rating), comment: rv.comment } });
      setRvMsg({ type: 'ok', text: 'Review submitted' });
      setRv({ rating: 5, comment: '' });
      load();
    } catch (err) { setRvMsg({ type: 'error', text: err.message }); }
  };

  if (error && !product) return <p role="alert" data-testid="detail-error" className="card error">{error} <button onClick={load} data-testid="retry-btn">Retry</button></p>;
  if (!product) return <p data-testid="loading">Loading...</p>;

  return (
    <>
      <section className="card detail">
        <div className="thumb big">{product.name[0]}</div>
        <div>
          <h2 data-testid="detail-name">{product.name}</h2>
          <p className="muted">{product.category} · {product.rating ? `★ ${product.rating} (${product.reviewCount} reviews)` : 'No reviews yet'}</p>
          <p data-testid="detail-desc">{product.description}</p>
          <h3 data-testid="detail-price">{money(product.price)}</h3>
          <p data-testid="detail-stock">{product.stock === 0 ? 'Out of stock' : `${product.stock} in stock`}</p>
          {error && <p role="alert" data-testid="cart-error" className="error">{error}</p>}
          {msg && <p role="status" data-testid="cart-msg" className="ok">{msg}</p>}
          <label className="inline">Qty
            <input data-testid="qty" type="number" min="1" max="10" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 70 }} />
          </label>
          <button data-testid="add-to-cart" onClick={add} disabled={product.stock === 0}>Add to cart</button>
        </div>
      </section>

      <section className="card">
        <h3>Reviews</h3>
        {reviews.length === 0 && <p data-testid="no-reviews" className="muted">No reviews yet.</p>}
        {reviews.map((r) => (
          <div key={r._id} data-testid="review-item" className="review">
            <strong>{r.userName}</strong> <span>{'★'.repeat(r.rating)}</span>
            <p>{r.comment}</p>
          </div>
        ))}
        {getToken() && (
          <form onSubmit={review} noValidate>
            <h4>Write a review</h4>
            {rvMsg.text && <p role="alert" data-testid="review-msg" className={rvMsg.type === 'ok' ? 'ok' : 'error'}>{rvMsg.text}</p>}
            <label>Rating
              <select data-testid="review-rating" value={rv.rating} onChange={(e) => setRv({ ...rv, rating: e.target.value })}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>Comment
              <textarea data-testid="review-comment" value={rv.comment} onChange={(e) => setRv({ ...rv, comment: e.target.value })} />
            </label>
            <button data-testid="review-submit">Submit review</button>
          </form>
        )}
      </section>
    </>
  );
}
