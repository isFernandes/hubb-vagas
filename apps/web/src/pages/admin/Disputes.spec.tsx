import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AdminDisputes from './Disputes';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe('AdminDisputes Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads disputes from GET /admin/disputes and renders resolution actions', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'tx-123456789',
            amountCents: 15000,
            status: 'DISPUTED',
            job: { title: 'Diária Garçom', company: { name: 'Bar Central' } },
            reports: [{ description: 'Candidato não compareceu' }],
          },
        ],
        total: 1,
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminDisputes />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/admin/disputes', {
        params: { page: 1, limit: 10, status: undefined },
      });
      expect(screen.getByText('Diária Garçom')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reembolsar/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Liberar Pagamento/i })).toBeInTheDocument();
    });
  });
});
