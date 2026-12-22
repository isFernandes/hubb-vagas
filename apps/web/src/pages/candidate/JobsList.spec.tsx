import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import JobsList from './JobsList';
import { AuthProvider } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe('JobsList Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('@HubbVagas:token', 'tok');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '1', email: 'cand@test.com', role: 'USER', profileId: 'u1' }),
    );
  });

  it('renders available jobs returned by the API', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: [
        {
          id: 'job-1',
          title: 'Garçom Fim de Semana',
          description: 'Atendimento em eventos',
          location: 'São Paulo - SP',
          contractType: 'Diária',
          paymentAmountCents: 20000,
        },
      ],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <JobsList />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Garçom Fim de Semana')).toBeInTheDocument();
      expect(screen.getByText('São Paulo - SP')).toBeInTheDocument();
    });
  });
});
