import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, saveSession } from '../api.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function done(token, user, next) {
  saveSession(token, user);
  window.location.href = next && next.startsWith('/') ? next : '/';
}

export function Login() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(params.get('expired') ? 'Session expired. Please log in again.' : '');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) return setError('Email and password are required');
    setBusy(true);
    try {
      const { token, user } = await api('/auth/login', { method: 'POST', body: form });
      done(token, user, params.get('next'));
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <form className="card narrow" onSubmit={submit} noValidate>
      <h2>Login</h2>
      {error && <p role="alert" data-testid="form-error" className="error">{error}</p>}
      <label>Email
        <input data-testid="login-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </label>
      <label>Password
        <input data-testid="login-password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      </label>
      <button data-testid="login-submit" disabled={busy}>{busy ? 'Logging in...' : 'Login'}</button>
      <p>No account? <Link to="/register">Register</Link></p>
    </form>
  );
}

export function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
    if (!EMAIL_RE.test(form.email)) e.email = 'Enter a valid email';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password)) e.password = 'Password must be 8+ characters with a letter and a digit';
    if (form.confirm !== form.password) e.confirm = 'Passwords do not match';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { token, user } = await api('/auth/register', { method: 'POST', body: { name: form.name, email: form.email, password: form.password } });
      done(token, user, '/');
    } catch (err) { setError(err.message); setBusy(false); }
  };

  const field = (key, label, type = 'text') => (
    <label>{label}
      <input data-testid={`reg-${key}`} type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      {errors[key] && <span className="error" data-testid={`reg-${key}-error`}>{errors[key]}</span>}
    </label>
  );

  return (
    <form className="card narrow" onSubmit={submit} noValidate>
      <h2>Create account</h2>
      {error && <p role="alert" data-testid="form-error" className="error">{error}</p>}
      {field('name', 'Name')}
      {field('email', 'Email', 'email')}
      {field('password', 'Password', 'password')}
      {field('confirm', 'Confirm password', 'password')}
      <button data-testid="reg-submit" disabled={busy}>{busy ? 'Creating...' : 'Register'}</button>
      <p>Have an account? <Link to="/login">Login</Link></p>
    </form>
  );
}
