import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUsers } from '../hooks/useUsers';
import { userService } from '../services/userService';
import UserTable from '../components/users/UserTable';
import UserModal from '../components/users/UserModal';
import DeleteConfirm from '../components/users/DeleteConfirm';
import Pagination from '../components/ui/Pagination';
import styles from './UsersPage.module.css';

export default function UsersPage() {
  const { can } = useAuth();
  const {
    users, total, page, search, roleFilter, loading, submitting, error,
    setPage, setSearch, setRoleFilter,
    createUser, updateUser, deleteUser, totalPages,
  } = useUsers();

  const [roles, setRoles]       = useState([]);
  const [modal, setModal]       = useState(null);   // null | { type: 'create' | 'edit' | 'delete', user? }

  useEffect(() => {
    userService.getRoles().then(r => setRoles(r.roles || [])).catch(() => {});
  }, []);

  const handleCreate = async (data) => {
    await createUser(data);
    setModal(null);
  };

  const handleUpdate = async (data) => {
    await updateUser(modal.user.id, data);
    setModal(null);
  };

  const handleDelete = async () => {
    await deleteUser(modal.user.id);
    setModal(null);
  };

  return (
    <div className={styles.page}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.searchBox}>
            <span className={styles.searchIcon}>◈</span>
            <input
              className={styles.searchInput}
              placeholder="Search users…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select
            className={styles.select}
            value={roleFilter}
            onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
          >
            <option value="">All roles</option>
            {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div className={styles.toolbarRight}>
          <span className={styles.totalBadge}>{total} user{total !== 1 ? 's' : ''}</span>
          {can('create_user') && (
            <button className={styles.createBtn} onClick={() => setModal({ type: 'create' })}>
              + New User
            </button>
          )}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className={styles.errorBanner}>
          ⚠ {error}
        </div>
      )}

      {/* Table */}
      <UserTable
        users={users}
        loading={loading}
        onEdit={can('update_user') ? (u) => setModal({ type: 'edit', user: u }) : null}
        onDelete={can('delete_user') ? (u) => setModal({ type: 'delete', user: u }) : null}
        roles={roles}
      />

      {/* Pagination */}
      {totalPages > 1 && (
        <Pagination current={page} total={totalPages} onChange={setPage} />
      )}

      {/* Modals */}
      {modal?.type === 'create' && (
        <UserModal
          title="Create New User"
          roles={roles}
          onSubmit={handleCreate}
          onClose={() => setModal(null)}
          loading={submitting}
        />
      )}
      {modal?.type === 'edit' && (
        <UserModal
          title="Edit User"
          user={modal.user}
          roles={roles}
          onSubmit={handleUpdate}
          onClose={() => setModal(null)}
          loading={submitting}
        />
      )}
      {modal?.type === 'delete' && (
        <DeleteConfirm
          user={modal.user}
          onConfirm={handleDelete}
          onClose={() => setModal(null)}
          loading={submitting}
        />
      )}
    </div>
  );
}