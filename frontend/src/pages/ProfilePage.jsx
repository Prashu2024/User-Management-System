import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services/userService';
import { toast } from '../components/ui/Toaster';
import styles from './ProfilePage.module.css';

export default function ProfilePage() {
  const { user, org, role } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    currentPassword: '',
    newPassword: '',
  });
  const [saving, setSaving] = useState(false);

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await userService.updateUser(user.id, { name: form.name, phone: form.phone });
      if (form.newPassword) {
        await userService.updateUser(user.id, {
          currentPassword: form.currentPassword,
          password: form.newPassword,
        });
      }
      toast({ type: 'success', message: 'Profile updated' });
    } catch (err) {
      toast({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const roleColors = { admin: '#38b4f7', manager: '#f59e0b', user: '#22c55e' };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        {/* Avatar section */}
        <div className={styles.avatarSection}>
          <div className={styles.avatarLg}>
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div>
            <h2 className={styles.userName}>{user?.name}</h2>
            <p className={styles.userEmail}>{user?.email}</p>
            <span className={styles.roleBadge} style={{ color: roleColors[role] }}>
              {role}
            </span>
          </div>
        </div>

        <div className={styles.divider} />

        {/* Org info */}
        <div className={styles.orgSection}>
          <span className={styles.sectionLabel}>Organisation</span>
          <div className={styles.orgCard}>
            <span className={styles.orgDot} />
            <div>
              <div className={styles.orgName}>{org?.name}</div>
              <div className={styles.orgId}>ID: {org?.id}</div>
            </div>
          </div>
        </div>

        <div className={styles.divider} />

        {/* Edit form */}
        <form className={styles.form} onSubmit={handleSave}>
          <h3 className={styles.formTitle}>Edit Profile</h3>
          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.label}>Full Name</label>
              <input name="name" type="text" className={styles.input}
                value={form.name} onChange={handleChange} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Phone</label>
              <input name="phone" type="tel" className={styles.input}
                value={form.phone} onChange={handleChange} placeholder="Optional" />
            </div>
          </div>

          <h3 className={styles.formTitle} style={{ marginTop: 8 }}>Change Password</h3>
          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.label}>Current Password</label>
              <input name="currentPassword" type="password" className={styles.input}
                value={form.currentPassword} onChange={handleChange} placeholder="Leave blank to keep" />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>New Password</label>
              <input name="newPassword" type="password" className={styles.input}
                value={form.newPassword} onChange={handleChange} placeholder="Min 8 chars" />
            </div>
          </div>

          <div className={styles.formFooter}>
            <button type="submit" className={styles.saveBtn} disabled={saving}>
              {saving
                ? <span className="animate-spin" style={{ display: 'inline-block' }}>◌</span>
                : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}