import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AdminDashboard from './Dashboard';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn() },
}));

describe('AdminDashboard Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders formatted currency metrics without NaN when GMV is missing', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        totalUsers: 12,
        totalCompanies: 4,
        totalJobs: 8,
        totalApplications: 25,
        recentTransactions: [],
        usersOverTime: [],
        jobsOverTime: [],
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminDashboard />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Total de Vagas')).toBeInTheDocument();
      expect(screen.getByText('12')).toBeInTheDocument();
      expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
    });
  });
});
