import React from 'react';
import styles from './Pagination.module.css';

export default function Pagination({ current, total, onChange }) {
  if (total <= 1) return null;

  const pages = [];
  const delta = 2;
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      pages.push(i);
    }
  }

  // Insert ellipsis
  const withEllipsis = [];
  let prev = null;
  for (const p of pages) {
    if (prev !== null && p - prev > 1) withEllipsis.push('…');
    withEllipsis.push(p);
    prev = p;
  }

  return (
    <div className={styles.wrap}>
      <button
        className={styles.btn}
        disabled={current === 1}
        onClick={() => onChange(current - 1)}
      >
        ‹ Prev
      </button>

      <div className={styles.pages}>
        {withEllipsis.map((p, i) =>
          p === '…'
            ? <span key={`e-${i}`} className={styles.ellipsis}>…</span>
            : (
              <button
                key={p}
                className={`${styles.page} ${p === current ? styles.active : ''}`}
                onClick={() => onChange(p)}
              >
                {p}
              </button>
            )
        )}
      </div>

      <button
        className={styles.btn}
        disabled={current === total}
        onClick={() => onChange(current + 1)}
      >
        Next ›
      </button>
    </div>
  );
}