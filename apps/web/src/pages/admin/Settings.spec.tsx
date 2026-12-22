import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AdminSettings from './Settings';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));

describe('AdminSettings Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads global settings and admin profile', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/admin/settings') {
        return Promise.resolve({ data: { platformFeePercentage: 12, minimumJobPriceCents: 6000 } });
      }
      return Promise.resolve({ data: { name: 'Super Admin', avatarUrl: null } });
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminSettings />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('12')).toBeInTheDocument();
      expect(screen.getByDisplayValue('6000')).toBeInTheDocument();
    });
  });
});
