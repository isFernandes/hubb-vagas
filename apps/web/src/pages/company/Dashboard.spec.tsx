import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import { AuthProvider } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn() },
}));

describe('Company Dashboard Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('@HubbVagas:token', 'tok');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '1', email: 'hr@acme.com', role: 'COMPANY', profileId: 'c1' }),
    );
  });

  it('displays company jobs returned by API', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: [{ id: 'j1', title: 'Bartender', location: 'SP', status: 'PUBLISHED', contractType: 'Diária' }],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <Dashboard />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bartender')).toBeInTheDocument();
    });
  });
});
