import React from 'react';
import styles from './UserTable.module.css';

const ROLE_COLORS = {
  admin:   { bg: 'rgba(56,180,247,0.12)',  color: '#38b4f7' },
  manager: { bg: 'rgba(245,158,11,0.12)',  color: '#f59e0b' },
  user:    { bg: 'rgba(34,197,94,0.12)',   color: '#22c55e' },
};

function RoleBadge({ role }) {
  const c = ROLE_COLORS[role?.toLowerCase()] || { bg: 'var(--bg-hover)', color: 'var(--text-muted)' };
  return (
    <span className={styles.roleBadge} style={{ background: c.bg, color: c.color }}>
      {role || '—'}
    </span>
  );
}

function StatusDot({ active }) {
  return (
    <span className={styles.statusDot} style={{
      background: active ? 'var(--accent-green)' : 'var(--text-muted)',
      boxShadow: active ? '0 0 6px var(--accent-green)' : 'none',
    }} />
  );
}

function SkeletonRow() {
  return (
    <tr className={styles.skeletonRow}>
      {[40, 120, 160, 70, 80, 70].map((w, i) => (
        <td key={i}><div className="skeleton" style={{ height: 16, width: w, borderRadius: 4 }} /></td>
      ))}
    </tr>
  );
}

export default function UserTable({ users, loading, onEdit, onDelete, roles }) {
  const getRoleName = (roleId) => {
    const r = roles?.find(r => r.id === roleId || r.name === roleId);
    return r?.name || roleId || '—';
  };

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr className={styles.thead}>
            <th className={styles.th}>#</th>
            <th className={styles.th}>Name</th>
            <th className={styles.th}>Email</th>
            <th className={styles.th}>Role</th>
            <th className={styles.th}>Status</th>
            <th className={styles.th}>Joined</th>
            {(onEdit || onDelete) && <th className={styles.th}>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
          ) : users.length === 0 ? (
            <tr>
              <td colSpan={7} className={styles.emptyCell}>
                <div className={styles.empty}>
                  <span className={styles.emptyIcon}>◈</span>
                  <p>No users found</p>
                  <span>Try adjusting your search or filters</span>
                </div>
              </td>
            </tr>
          ) : users.map((u, idx) => (
            <tr key={u.id} className={styles.row}>
              <td className={styles.td} style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {idx + 1}
              </td>
              <td className={styles.td}>
                <div className={styles.nameCell}>
                  <div className={styles.avatar}>
                    {u.name?.charAt(0).toUpperCase() || '?'}
                  </div>
                  <span className={styles.nameText}>{u.name}</span>
                </div>
              </td>
              <td className={styles.td}>
                <span className={styles.emailText}>{u.email}</span>
              </td>
              <td className={styles.td}>
                <RoleBadge role={getRoleName(u.roleId || u.role)} />
              </td>
              <td className={styles.td}>
                <div className={styles.statusCell}>
                  <StatusDot active={u.isActive !== false} />
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {u.isActive !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </td>
              <td className={styles.td} style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
              </td>
              {(onEdit || onDelete) && (
                <td className={styles.td}>
                  <div className={styles.actions}>
                    {onEdit && (
                      <button className={`${styles.actionBtn} ${styles.editBtn}`} onClick={() => onEdit(u)}>
                        Edit
                      </button>
                    )}
                    {onDelete && (
                      <button className={`${styles.actionBtn} ${styles.deleteBtn}`} onClick={() => onDelete(u)}>
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}