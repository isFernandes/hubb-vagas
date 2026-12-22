import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import JobDetails from './JobDetails';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('Company JobDetails Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('excludes STANDBY from main application count and hides approve button for REJECTED applicants', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        id: 'job-1',
        title: 'Chef Auxiliar',
        description: 'Cozinha',
        requirements: 'Agilidade',
        location: 'SP',
        contractType: 'Diária',
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        positionsAvailable: 2,
        paymentAmountCents: 25000,
        status: 'PUBLISHED',
        transactions: [],
        applications: [
          { id: 'a1', status: 'REJECTED', createdAt: new Date().toISOString(), user: { id: 'u1', name: 'Carlos', account_id: 'acc1' } },
          { id: 'a2', status: 'STANDBY', createdAt: new Date().toISOString(), user: { id: 'u2', name: 'Ana', account_id: 'acc2' } },
        ],
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/dashboard/jobs/job-1']}>
          <Routes>
            <Route path="/dashboard/jobs/:id" element={<JobDetails />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Candidaturas (1)')).toBeInTheDocument();
      expect(screen.getByText(/Fila de Espera \(Standby\) \(1\)/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Aprovar & Contratar/i })).not.toBeInTheDocument();
    });
  });
});
