import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money } from '../api.js';

const CATS = ['Electronics', 'Books', 'Clothing', 'Home'];

export default function Products() {
  const [f, setF] = useState({ search: '', category: '', minPrice: '', maxPrice: '', sort: 'name-asc', inStock: false, page: 1 });
  const [data, setData] = useState({ products: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams(Object.entries({ ...f, inStock: f.inStock || '' }).filter(([, v]) => v !== '' && v !== false)).toString();
    api('/products?' + qs)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [f, tick]);

  const set = (patch) => setF((p) => ({ ...p, page: 1, ...patch }));

  return (
    <>
      <section className="card filters">
        <input data-testid="search" placeholder="Search products" value={f.search} onChange={(e) => set({ search: e.target.value })} />
        <select data-testid="filter-category" value={f.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">All categories</option>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input data-testid="filter-min" type="number" placeholder="Min $" value={f.minPrice} onChange={(e) => set({ minPrice: e.target.value })} />
        <input data-testid="filter-max" type="number" placeholder="Max $" value={f.maxPrice} onChange={(e) => set({ maxPrice: e.target.value })} />
        <select data-testid="sort" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="name-asc">Name A-Z</option>
          <option value="price-asc">Price low-high</option>
          <option value="price-desc">Price high-low</option>
          <option value="rating">Top rated</option>
          <option value="newest">Newest</option>
        </select>
        <label className="inline"><input data-testid="filter-instock" type="checkbox" checked={f.inStock} onChange={(e) => set({ inStock: e.target.checked })} /> In stock</label>
      </section>

      {error && <p role="alert" data-testid="list-error" className="card error">{error} <button data-testid="retry-btn" onClick={() => setTick(tick + 1)}>Retry</button></p>}
      {loading ? <p data-testid="loading">Loading...</p>
        : !error && data.products.length === 0 ? <p data-testid="empty-state" className="card">No products match your filters.</p>
        : (
          <div className="grid" data-testid="product-grid">
            {data.products.map((p) => (
              <Link to={`/products/${p._id}`} key={p._id} className="product" data-testid="product-card">
                <div className="thumb">{p.name[0]}</div>
                <h3 data-testid="product-name">{p.name}</h3>
                <p className="muted">{p.category} · {p.rating ? `★ ${p.rating} (${p.reviewCount})` : 'No reviews'}</p>
                <strong data-testid="product-price">{money(p.price)}</strong>
                {p.stock === 0 ? <span className="pill out" data-testid="product-stock">Out of stock</span>
                  : p.stock <= 5 ? <span className="pill low" data-testid="product-stock">Only {p.stock} left</span> : null}
              </Link>
            ))}
          </div>
        )}

      <div className="pager" data-testid="pager">
        <button data-testid="prev-page" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>Prev</button>
        <span data-testid="page-info">Page {f.page} of {data.pages}</span>
        <button data-testid="next-page" disabled={f.page >= data.pages} onClick={() => setF({ ...f, page: f.page + 1 })}>Next</button>
      </div>
    </>
  );
}
