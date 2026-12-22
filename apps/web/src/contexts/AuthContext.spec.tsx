import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn().mockResolvedValue({}),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

function TestConsumer() {
  const { user, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="auth-state">{isAuthenticated ? user?.email : 'logged-out'}</span>
      <button onClick={() => login('tok-1', { id: '1', email: 'a@b.com', role: 'USER', profileId: 'u1' })}>
        do-login
      </button>
      <button onClick={() => logout('/login')}>do-logout</button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('persists session on login and clears + revokes on logout', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['some-key'], 'cached');

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<TestConsumer />} />
              <Route path="/jobs" element={<TestConsumer />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
    fireEvent.click(screen.getByText('do-login'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('a@b.com');
    });
    expect(localStorage.getItem('@HubbVagas:token')).toBe('tok-1');

    fireEvent.click(screen.getByText('do-logout'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
    });
    expect(api.post).toHaveBeenCalledWith('/auth/logout');
    expect(localStorage.getItem('@HubbVagas:token')).toBeNull();
    expect(qc.getQueryData(['some-key'])).toBeUndefined();
  });

  it('logs out when auth:unauthorized event is dispatched', async () => {
    localStorage.setItem('@HubbVagas:token', 'tok-2');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '2', email: 'u@b.com', role: 'USER', profileId: 'u2' }),
    );
    const qc = new QueryClient();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/jobs']}>
          <AuthProvider>
            <Routes>
              <Route path="/jobs" element={<TestConsumer />} />
              <Route path="/login" element={<TestConsumer />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('auth-state')).toHaveTextContent('u@b.com');
    window.dispatchEvent(new Event('auth:unauthorized'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
    });
  });
});
