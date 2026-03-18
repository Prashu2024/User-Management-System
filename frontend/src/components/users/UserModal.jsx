import React, { useState, useEffect, useRef } from 'react';
import styles from './UserModal.module.css';

const EMPTY = { name: '', email: '', password: '', phone: '', roleId: '', isActive: true };

function validate(form, isEdit) {
  if (!form.name.trim())   return 'Name is required';
  if (!form.email.trim())  return 'Email is required';
  if (!/\S+@\S+\.\S+/.test(form.email)) return 'Invalid email';
  if (!isEdit && form.password.length < 8) return 'Password must be ≥ 8 chars';
  if (!form.roleId)        return 'Select a role';
  return null;
}

export default function UserModal({ title, user, roles, onSubmit, onClose, loading }) {
  const isEdit = !!user;
  const [form, setForm] = useState(
    isEdit
      ? { name: user.name || '', email: user.email || '', password: '', phone: user.phone || '', roleId: user.roleId || user.role || '', isActive: user.isActive !== false }
      : { ...EMPTY }
  );
  const [error, setError] = useState('');
  const overlayRef = useRef(null);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate(form, isEdit);
    if (err) { setError(err); return; }
    const payload = { ...form };
    if (isEdit && !payload.password) delete payload.password;
    await onSubmit(payload);
  };

  return (
    <div className={styles.overlay} ref={overlayRef} onClick={e => e.target === overlayRef.current && onClose()}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {error && (
            <div className={styles.errorBanner}><span>⚠</span> {error}</div>
          )}

          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.label}>Full Name *</label>
              <input name="name" type="text" className={styles.input}
                placeholder="Jane Smith" value={form.name} onChange={handleChange} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Phone</label>
              <input name="phone" type="tel" className={styles.input}
                placeholder="+1 555 000 0000" value={form.phone} onChange={handleChange} />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Email *</label>
            <input name="email" type="email" className={styles.input}
              placeholder="jane@company.com" value={form.email} onChange={handleChange} />
          </div>

          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.label}>
                {isEdit ? 'New Password (leave blank to keep)' : 'Password *'}
              </label>
              <input name="password" type="password" className={styles.input}
                placeholder={isEdit ? 'Leave blank to keep' : 'Min 8 chars'}
                value={form.password} onChange={handleChange} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Role *</label>
              <select name="roleId" className={styles.select} value={form.roleId} onChange={handleChange}>
                <option value="">Select role…</option>
                {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
          </div>

          {isEdit && (
            <label className={styles.checkLabel}>
              <input type="checkbox" name="isActive" checked={form.isActive} onChange={handleChange} className={styles.checkbox} />
              <span>Active account</span>
            </label>
          )}

          <div className={styles.footer}>
            <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? (
                <span className="animate-spin" style={{ display: 'inline-block' }}>◌</span>
              ) : isEdit ? 'Save changes' : 'Create user'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}