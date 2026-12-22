import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import CandidateSettings from './Settings';
import { AuthProvider } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('CandidateSettings Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('@HubbVagas:token', 'tok');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '1', email: 'cand@test.com', role: 'USER', profileId: 'u1' }),
    );
  });

  it('loads current profile data from GET /users/me into form fields', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: { name: 'Maria Silva', cpf: '12345678900', bio: 'Experiência em eventos', avatarUrl: null },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <CandidateSettings />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/users/me');
      expect(screen.getByDisplayValue('Maria Silva')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Experiência em eventos')).toBeInTheDocument();
    });
  });
});
