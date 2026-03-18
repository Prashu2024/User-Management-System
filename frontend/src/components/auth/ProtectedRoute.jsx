import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AppLayout from '../layout/AppLayout';
import LoadingScreen from '../ui/LoadingScreen';

export default function ProtectedRoute({ roles }) {
  const { user, role, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user)   return <Navigate to="/login" replace />;
  if (roles && !roles.includes(role)) return <Navigate to="/dashboard" replace />;

  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}