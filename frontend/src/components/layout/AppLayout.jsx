import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import styles from './AppLayout.module.css';

const NAV = [
  { path: '/dashboard', label: 'Dashboard', icon: '⬡' },
  { path: '/users',     label: 'Users',     icon: '◈', roles: ['admin','manager'] },
  { path: '/profile',   label: 'Profile',   icon: '◉' },
];

export default function AppLayout({ children }) {
  const { user, org, role, logout } = useAuth();
  const location = useLocation();
  const navigate  = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleNav = NAV.filter(n => !n.roles || n.roles.includes(role));

  const roleColors = { admin: '#38b4f7', manager: '#f59e0b', user: '#22c55e' };

  return (
    <div className={`${styles.shell} ${collapsed ? styles.collapsed : ''}`}>
      {/* ── Sidebar ── */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHead}>
          <div className={styles.logo}>
            <span className={styles.logoMark}>⬡</span>
            {!collapsed && <span className={styles.logoText}>UMS</span>}
          </div>
          <button className={styles.collapseBtn} onClick={() => setCollapsed(c => !c)}>
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        {!collapsed && org && (
          <div className={styles.orgBadge}>
            <span className={styles.orgDot} />
            <span className={styles.orgName}>{org.name}</span>
          </div>
        )}

        <nav className={styles.nav}>
          {visibleNav.map(({ path, label, icon }) => (
            <Link
              key={path}
              to={path}
              className={`${styles.navItem} ${location.pathname === path ? styles.active : ''}`}
            >
              <span className={styles.navIcon}>{icon}</span>
              {!collapsed && <span className={styles.navLabel}>{label}</span>}
              {location.pathname === path && <span className={styles.activePip} />}
            </Link>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userRow} onClick={() => setUserMenuOpen(o => !o)}>
            <div className={styles.avatar}>
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            {!collapsed && (
              <div className={styles.userInfo}>
                <span className={styles.userName}>{user?.name || 'User'}</span>
                <span className={styles.userRole} style={{ color: roleColors[role] || '#7a9cc4' }}>
                  {role}
                </span>
              </div>
            )}
          </div>
          {userMenuOpen && (
            <div className={styles.userMenu}>
              <Link to="/profile" className={styles.userMenuItem} onClick={() => setUserMenuOpen(false)}>
                Profile
              </Link>
              <button className={styles.userMenuItem} onClick={handleLogout}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main ── */}
      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <h1 className={styles.pageTitle}>
              {visibleNav.find(n => n.path === location.pathname)?.label || 'UMS'}
            </h1>
          </div>
          <div className={styles.topbarRight}>
            <span className={styles.orgTag}>{org?.name}</span>
          </div>
        </header>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}