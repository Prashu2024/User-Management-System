import { useState, useEffect, useCallback, useRef } from 'react';
import { userService } from '../services/userService';
import { useToast } from './useToast';

export function useUsers() {
  const [users, setUsers]         = useState([]);
  const [total, setTotal]         = useState(0);
  const [page, setPage]           = useState(1);
  const [search, setSearch]       = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading]     = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]         = useState(null);
  const { toast }                 = useToast();
  const abortRef                  = useRef(null);
  const LIMIT = 10;

  const fetchUsers = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    setLoading(true);
    setError(null);
    try {
      const res = await userService.getUsers({ page, limit: LIMIT, search, role: roleFilter });
      setUsers(res.users || []);
      setTotal(res.total || 0);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
        toast({ type: 'error', message: err.message });
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const createUser = useCallback(async (data) => {
    setSubmitting(true);
    try {
      const res = await userService.createUser(data);
      toast({ type: 'success', message: 'User created successfully' });
      await fetchUsers();
      return res;
    } catch (err) {
      toast({ type: 'error', message: err.message });
      throw err;
    } finally {
      setSubmitting(false);
    }
  }, [fetchUsers]);

  const updateUser = useCallback(async (id, data) => {
    setSubmitting(true);
    try {
      const res = await userService.updateUser(id, data);
      setUsers(prev => prev.map(u => u.id === id ? { ...u, ...data } : u));
      toast({ type: 'success', message: 'User updated successfully' });
      return res;
    } catch (err) {
      toast({ type: 'error', message: err.message });
      throw err;
    } finally {
      setSubmitting(false);
    }
  }, []);

  const deleteUser = useCallback(async (id) => {
    setSubmitting(true);
    try {
      await userService.deleteUser(id);
      setUsers(prev => prev.filter(u => u.id !== id));
      setTotal(prev => prev - 1);
      toast({ type: 'success', message: 'User deleted' });
    } catch (err) {
      toast({ type: 'error', message: err.message });
      throw err;
    } finally {
      setSubmitting(false);
    }
  }, []);

  return {
    users, total, page, search, roleFilter, loading, submitting, error,
    setPage, setSearch, setRoleFilter,
    createUser, updateUser, deleteUser, refetch: fetchUsers,
    totalPages: Math.ceil(total / LIMIT),
  };
}