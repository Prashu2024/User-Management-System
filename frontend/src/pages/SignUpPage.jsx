import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './AuthPages.module.css';

const INITIAL = { name: '', email: '', password: '', confirm: '', orgName: '' };

function validate(form) {
  if (!form.name.trim())     return 'Full name is required';
  if (!form.email.trim())    return 'Email is required';
  if (!/\S+@\S+\.\S+/.test(form.email)) return 'Invalid email address';
  if (form.password.length < 8)  return 'Password must be at least 8 characters';
  if (!/[A-Z]/.test(form.password)) return 'Password needs an uppercase letter';
  if (!/[0-9]/.test(form.password)) return 'Password needs a number';
  if (form.password !== form.confirm) return 'Passwords do not match';
  if (!form.orgName.trim())  return 'Organisation name is required';
  return null;
}

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate   = useNavigate();
  const [form, setForm]     = useState(INITIAL);
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState('');

  const handleChange = e => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate(form);
    if (err) { setError(err); return; }
    setLoading(true);
    try {
      await signup({ name: form.name, email: form.email, password: form.password, orgName: form.orgName });
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  const strength = (() => {
    const p = form.password;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();

  const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['', '#ef4444', '#f59e0b', '#22c55e', '#38b4f7'];

  return (
    <div className={styles.page}>
      <div className={styles.grid} />
      <div className={styles.card} style={{ maxWidth: 460 }}>
        <div className={styles.cardHeader}>
          <span className={styles.logoMark}>⬡</span>
          <h1 className={styles.title}>Create workspace</h1>
          <p className={styles.subtitle}>Set up your organisation in seconds</p>
        </div>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {error && (
            <div className={styles.errorBanner}><span>⚠</span> {error}</div>
          )}

          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.label}>Full Name</label>
              <input name="name" type="text" className={styles.input}
                placeholder="Jane Smith" value={form.name} onChange={handleChange} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Organisation</label>
              <input name="orgName" type="text" className={styles.input}
                placeholder="Acme Corp" value={form.orgName} onChange={handleChange} />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input name="email" type="email" className={styles.input}
              placeholder="jane@acme.com" value={form.email} onChange={handleChange} />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Password</label>
            <input name="password" type="password" className={styles.input}
              placeholder="Min 8 chars, uppercase, number" value={form.password} onChange={handleChange} />
            {form.password && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <div style={{ display: 'flex', gap: 3, flex: 1 }}>
                  {[1,2,3,4].map(i => (
                    <div key={i} style={{
                      flex: 1, height: 3, borderRadius: 2,
                      background: i <= strength ? strengthColors[strength] : 'var(--border-subtle)',
                      transition: 'all 0.3s',
                    }} />
                  ))}
                </div>
                <span style={{ fontSize: 11, color: strengthColors[strength] }}>
                  {strengthLabels[strength]}
                </span>
              </div>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Confirm Password</label>
            <input name="confirm" type="password" className={styles.input}
              placeholder="••••••••" value={form.confirm} onChange={handleChange} />
          </div>

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading ? <span className="animate-spin" style={{ display: 'inline-block' }}>◌</span>
                     : 'Create workspace'}
          </button>
        </form>

        <p className={styles.switchText}>
          Already have an account? <Link to="/login" className={styles.switchLink}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}