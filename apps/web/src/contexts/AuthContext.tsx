import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { observe } from '@/lib/observe';

export interface User {
  id: string;
  email: string;
  role: 'COMPANY' | 'USER' | 'ADMIN';
  profileId?: string;
}

interface AuthContextData {
  user: User | null;
  login: (token: string, user: User) => void;
  logout: (redirectTo?: string) => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(() => {
    const storedToken = localStorage.getItem('@HubbVagas:token');
    const storedUser = localStorage.getItem('@HubbVagas:user');

    if (storedToken && storedUser && storedUser !== 'undefined') {
      try {
        return JSON.parse(storedUser);
      } catch (e) {
        console.error('Failed to parse stored user, clearing storage.', e);
        localStorage.removeItem('@HubbVagas:token');
        localStorage.removeItem('@HubbVagas:user');
      }
    }
    return null;
  });
  const navigate = useNavigate();

  const clearSession = useCallback(
    (redirectTo = '/login') => {
      localStorage.removeItem('@HubbVagas:token');
      localStorage.removeItem('@HubbVagas:user');
      queryClient.clear();
      setUser(null);
      navigate(redirectTo, { replace: true });
    },
    [navigate, queryClient],
  );

  useEffect(() => {
    observe.setUser(user ? { id: user.id } : null);
  }, [user]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession('/login');
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [clearSession]);

  const login = (token: string, loggedUser: User) => {
    localStorage.setItem('@HubbVagas:token', token);
    localStorage.setItem('@HubbVagas:user', JSON.stringify(loggedUser));
    setUser(loggedUser);

    const userRole = String(loggedUser.role).toUpperCase();
    if (userRole === 'ADMIN') {
      navigate('/admin', { replace: true });
    } else if (userRole === 'COMPANY') {
      navigate('/dashboard', { replace: true });
    } else {
      navigate('/jobs', { replace: true });
    }
  };

  const logout = (redirectTo = '/login') => {
    const token = localStorage.getItem('@HubbVagas:token');
    if (token) {
      api.post('/auth/logout').catch(() => {});
    }
    clearSession(redirectTo);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
