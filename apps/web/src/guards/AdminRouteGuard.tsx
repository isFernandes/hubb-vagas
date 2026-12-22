import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export const AdminRouteGuard = ({ children }: { children: ReactNode }) => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || String(user?.role || '').toUpperCase() !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
