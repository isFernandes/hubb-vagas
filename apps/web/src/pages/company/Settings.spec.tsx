import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import CompanySettings from './Settings';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));

describe('CompanySettings Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads current company profile from GET /companies/me', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: { name: 'Restaurante Top', cnpj: '12345678000190', contact: '11999990000', avatarUrl: null },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <CompanySettings />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/companies/me');
      expect(screen.getByDisplayValue('Restaurante Top')).toBeInTheDocument();
    });
  });
});
