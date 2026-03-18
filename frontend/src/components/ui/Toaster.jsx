import React, { useState, useEffect, useCallback } from 'react';
import styles from './Toaster.module.css';

let addToast = () => {};

export function toast(opts) { addToast(opts); }

let id = 0;

export function Toaster() {
  const [toasts, setToasts] = useState([]);

  addToast = useCallback(({ type = 'info', message, duration = 4000 }) => {
    const t = { id: ++id, type, message, duration };
    setToasts(prev => [...prev, t]);
    setTimeout(() => setToasts(prev => prev.filter(x => x.id !== t.id)), duration);
  }, []);

  const dismiss = (tid) => setToasts(prev => prev.filter(x => x.id !== tid));

  const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };
  const colors = {
    success: { bg: 'rgba(34,197,94,0.12)',  border: 'rgba(34,197,94,0.3)',  color: '#4ade80' },
    error:   { bg: 'rgba(239,68,68,0.12)',  border: 'rgba(239,68,68,0.3)',  color: '#f87171' },
    info:    { bg: 'rgba(56,180,247,0.12)', border: 'rgba(56,180,247,0.3)', color: '#38b4f7' },
    warning: { bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', color: '#fbbf24' },
  };

  return (
    <div className={styles.container} aria-live="polite">
      {toasts.map(t => {
        const c = colors[t.type] || colors.info;
        return (
          <div
            key={t.id}
            className={styles.toast}
            style={{ background: c.bg, borderColor: c.border }}
          >
            <span className={styles.toastIcon} style={{ color: c.color }}>
              {icons[t.type]}
            </span>
            <span className={styles.toastMsg}>{t.message}</span>
            <button className={styles.dismissBtn} onClick={() => dismiss(t.id)}>✕</button>
          </div>
        );
      })}
    </div>
  );
}