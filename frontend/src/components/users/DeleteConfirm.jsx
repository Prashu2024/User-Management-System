import React, { useEffect, useRef } from 'react';
import styles from './DeleteConfirm.module.css';

export default function DeleteConfirm({ user, onConfirm, onClose, loading }) {
  const overlayRef = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className={styles.overlay} ref={overlayRef} onClick={e => e.target === overlayRef.current && onClose()}>
      <div className={styles.modal} role="alertdialog" aria-modal="true">
        <div className={styles.iconWrap}>
          <span className={styles.icon}>⚠</span>
        </div>
        <h2 className={styles.title}>Delete user?</h2>
        <p className={styles.body}>
          You're about to permanently delete{' '}
          <strong>{user?.name}</strong> ({user?.email}).
          This action cannot be undone and all their data will be removed.
        </p>
        <div className={styles.footer}>
          <button className={styles.cancelBtn} onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className={styles.deleteBtn} onClick={onConfirm} disabled={loading}>
            {loading
              ? <span className="animate-spin" style={{ display: 'inline-block' }}>◌</span>
              : 'Yes, delete'}
          </button>
        </div>
      </div>
    </div>
  );
}