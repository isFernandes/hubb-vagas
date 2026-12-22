import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import MyApplications from './MyApplications';
import { AuthProvider } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));

describe('MyApplications Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('@HubbVagas:token', 'tok');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '1', email: 'cand@test.com', role: 'USER', profileId: 'u1' }),
    );
  });

  it('opens confirmation dialog instead of window.confirm when cancelling', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: [
        {
          id: 'app-1',
          jobId: 'job-1',
          status: 'APPLIED',
          createdAt: new Date().toISOString(),
          job: {
            title: 'Barman',
            location: 'RJ',
            contractType: 'Diária',
            company: { name: 'Bar Legal' },
          },
        },
      ],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AuthProvider>
            <MyApplications />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Barman')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Cancelar$/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Confirmar Cancelamento/i)).toBeInTheDocument();
  });
});
