import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services/userService';
import styles from './DashboardPage.module.css';

function StatCard({ label, value, icon, color, delta }) {
  return (
    <div className={styles.statCard} style={{ '--card-color': color }}>
      <div className={styles.statIcon}>{icon}</div>
      <div className={styles.statBody}>
        <div className={styles.statValue}>{value ?? '—'}</div>
        <div className={styles.statLabel}>{label}</div>
        {delta !== undefined && (
          <div className={styles.statDelta} style={{ color: delta >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
            {delta >= 0 ? '↑' : '↓'} {Math.abs(delta)}% this month
          </div>
        )}
      </div>
    </div>
  );
}

function AuditRow({ log }) {
  const typeColors = {
    CREATE: 'var(--accent-green)',
    UPDATE: 'var(--accent-amber)',
    DELETE: 'var(--accent-red)',
    LOGIN:  'var(--accent-primary)',
  };
  return (
    <div className={styles.auditRow}>
      <span className={styles.auditType} style={{ color: typeColors[log.action] || 'var(--text-muted)' }}>
        {log.action}
      </span>
      <span className={styles.auditMsg}>{log.description}</span>
      <span className={styles.auditTime}>{new Date(log.createdAt).toLocaleString()}</span>
    </div>
  );
}

export default function DashboardPage() {
  const { user, org, role } = useAuth();
  const [stats, setStats]   = useState(null);
  const [audit, setAudit]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      userService.getOrgStats(),
      userService.getAuditLogs({ limit: 8 }),
    ]).then(([s, a]) => {
      setStats(s);
      setAudit(a.logs || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const roleColors = { admin: '#38b4f7', manager: '#f59e0b', user: '#22c55e' };

  return (
    <div className={styles.page}>
      {/* Welcome banner */}
      <div className={styles.welcome}>
        <div>
          <h2 className={styles.welcomeTitle}>
            Good {getGreeting()}, <span>{user?.name?.split(' ')[0]}</span> 👋
          </h2>
          <p className={styles.welcomeSub}>
            {org?.name} workspace · 
            <span style={{ color: roleColors[role], marginLeft: 6, fontWeight: 600, textTransform: 'capitalize' }}>
              {role}
            </span>
          </p>
        </div>
      </div>

      {/* Stats */}
      {loading ? (
        <div className={styles.statsGrid}>
          {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 12 }} />)}
        </div>
      ) : (
        <div className={styles.statsGrid}>
          <StatCard label="Total Users"        value={stats?.totalUsers}    icon="◈" color="var(--accent-primary)" delta={stats?.userGrowth} />
          <StatCard label="Active Users"       value={stats?.activeUsers}   icon="◉" color="var(--accent-green)"  />
          <StatCard label="Roles"              value={stats?.totalRoles}    icon="⬡" color="var(--accent-amber)"  />
          <StatCard label="Audit Events"       value={stats?.auditCount}    icon="▣" color="var(--accent-purple)" />
        </div>
      )}

      {/* Charts row */}
      <div className={styles.chartsRow}>
        <div className={styles.panel}>
          <h3 className={styles.panelTitle}>Users by Role</h3>
          {stats?.roleBreakdown ? (
            <div className={styles.roleBars}>
              {stats.roleBreakdown.map(r => (
                <div key={r.role} className={styles.roleBarRow}>
                  <span className={styles.roleBarLabel}>{r.role}</span>
                  <div className={styles.roleBarTrack}>
                    <div
                      className={styles.roleBarFill}
                      style={{
                        width: `${(r.count / stats.totalUsers) * 100}%`,
                        background: roleColors[r.role] || 'var(--accent-primary)',
                      }}
                    />
                  </div>
                  <span className={styles.roleBarCount}>{r.count}</span>
                </div>
              ))}
            </div>
          ) : <div className={styles.emptyMsg}>No data yet</div>}
        </div>

        <div className={styles.panel} style={{ flex: 1.4 }}>
          <h3 className={styles.panelTitle}>Recent Activity</h3>
          {audit.length ? (
            <div className={styles.auditList}>
              {audit.map((log, i) => <AuditRow key={i} log={log} />)}
            </div>
          ) : <div className={styles.emptyMsg}>No audit logs yet</div>}
        </div>
      </div>
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}