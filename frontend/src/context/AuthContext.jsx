import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';
import { catalystService } from '../services/catalystService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]           = useState(null);
  const [org, setOrg]             = useState(null);
  const [role, setRole]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);

  // Restore session on mount
  useEffect(() => {
    const restore = async () => {
      try {
        const token = localStorage.getItem('ums_token');
        if (!token) { setLoading(false); return; }
        const { user: u, org: o, role: r } = await authService.validateToken(token);
        setUser(u); setOrg(o); setRole(r);
      } catch {
        localStorage.removeItem('ums_token');
      } finally {
        setLoading(false);
      }
    };
    restore();
  }, []);

  const login = useCallback(async (email, password) => {
    setError(null);
    try {
      const data = await authService.login(email, password);
      localStorage.setItem('ums_token', data.token);
      setUser(data.user);
      setOrg(data.org);
      setRole(data.role);
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }, []);

  const signup = useCallback(async (payload) => {
    setError(null);
    try {
      const data = await authService.signup(payload);
      localStorage.setItem('ums_token', data.token);
      setUser(data.user);
      setOrg(data.org);
      setRole(data.role);
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    await authService.logout().catch(() => {});
    localStorage.removeItem('ums_token');
    setUser(null); setOrg(null); setRole(null);
  }, []);

  const hasRole = useCallback((...roles) => {
    return roles.includes(role);
  }, [role]);

  const can = useCallback((permission) => {
    const permissions = {
      admin:   ['create_user','update_user','delete_user','view_users','manage_org','view_audit'],
      manager: ['view_users','update_user'],
      user:    ['view_profile'],
    };
    return (permissions[role] || []).includes(permission);
  }, [role]);

  return (
    <AuthContext.Provider value={{
      user, org, role, loading, error,
      login, signup, logout, hasRole, can,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};