import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AdminModeration from './Moderation';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));

describe('AdminModeration Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders report rows returned from /admin/reports', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'rep-1',
            type: 'FAKE_JOB',
            description: 'Vaga suspeita de golpe',
            status: 'PENDING',
            createdAt: new Date().toISOString(),
            reporter: { email: 'user@test.com', role: 'USER' },
            reportedJob: { title: 'Vaga Suspeita', companyId: 'c1' },
          },
        ],
        total: 1,
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminModeration />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('user@test.com')).toBeInTheDocument();
      expect(screen.getByText(/Vaga falsa/i)).toBeInTheDocument();
    });
  });
});
