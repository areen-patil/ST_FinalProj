import { useState } from 'react';
import { api, getUser, getToken, saveSession } from '../api.js';

export default function Profile() {
  const u = getUser() || {};
  const [form, setForm] = useState({ name: u.name || '', phone: u.phone || '', address: u.address || '', currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState({ type: '', text: '' });

  const submit = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    if (form.name.trim().length < 2) return setMsg({ type: 'error', text: 'Name must be at least 2 characters' });
    if (form.phone && !/^\d{10}$/.test(form.phone)) return setMsg({ type: 'error', text: 'Phone must be 10 digits' });
    try {
      const body = { name: form.name, phone: form.phone, address: form.address };
      if (form.newPassword) { body.currentPassword = form.currentPassword; body.newPassword = form.newPassword; }
      const { user } = await api('/auth/profile', { method: 'PUT', body });
      saveSession(getToken(), user);
      window.dispatchEvent(new Event('session-changed'));
      setForm({ ...form, currentPassword: '', newPassword: '' });
      setMsg({ type: 'ok', text: 'Profile updated' });
    } catch (err) { setMsg({ type: 'error', text: err.message }); }
  };

  const f = (key, label, type = 'text') => (
    <label>{label}<input data-testid={`profile-${key}`} type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
  );
  return (
    <form className="card narrow" onSubmit={submit} noValidate>
      <h2>My profile</h2>
      <p className="muted" data-testid="profile-email">{u.email}</p>
      {msg.text && <p role="alert" data-testid="profile-msg" className={msg.type === 'ok' ? 'ok' : 'error'}>{msg.text}</p>}
      {f('name', 'Name')}
      {f('phone', 'Phone')}
      {f('address', 'Address')}
      <h4>Change password (optional)</h4>
      {f('currentPassword', 'Current password', 'password')}
      {f('newPassword', 'New password', 'password')}
      <button data-testid="profile-save">Save</button>
    </form>
  );
}
