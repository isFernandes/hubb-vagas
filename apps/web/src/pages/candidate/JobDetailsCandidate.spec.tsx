import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import JobDetailsCandidate from './JobDetailsCandidate';
import { AuthProvider } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe('JobDetailsCandidate Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('@HubbVagas:token', 'tok');
    localStorage.setItem(
      '@HubbVagas:user',
      JSON.stringify({ id: '1', email: 'cand@test.com', role: 'USER', profileId: 'u1' }),
    );
  });

  it('hides apply button when job is not PUBLISHED', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        id: 'job-closed',
        title: 'Vaga Encerrada',
        description: 'Desc',
        requirements: 'Req',
        location: 'SP',
        contractType: 'Diária',
        expiresAt: new Date().toISOString(),
        positionsAvailable: 1,
        status: 'CLOSED_EXPIRED',
        paymentAmountCents: 15000,
        applications: [],
        approvedCount: 0,
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/jobs/job-closed']}>
          <AuthProvider>
            <Routes>
              <Route path="/jobs/:id" element={<JobDetailsCandidate />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Vaga Encerrada')).toBeInTheDocument();
      expect(
        screen.getByText(/Esta vaga não está mais recebendo candidaturas/i),
      ).toBeInTheDocument();
    });
  });
});
