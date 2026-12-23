import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AdminUsers from './Users';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

describe('AdminUsers Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders users table and disables Next page when total fits on page 1', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'acc-1',
            email: 'alice@test.com',
            role: 'USER',
            status: 'ACTIVE',
            created_at: new Date().toISOString(),
            user: { name: 'Alice' },
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminUsers />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('alice@test.com')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Próximo/i })).toBeDisabled();
    });
  });

  it('opens actions menu with Gerenciar Status, Auditoria, and Revogar Sessão and revokes sessions', async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'acc-1',
            email: 'alice@test.com',
            role: 'USER',
            status: 'ACTIVE',
            created_at: new Date().toISOString(),
            user: { name: 'Alice' },
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    });
    (api.delete as any).mockResolvedValueOnce({
      data: { message: 'Sessões revogadas com sucesso.', revokedCount: 1 },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AdminUsers />
      </QueryClientProvider>,
    );

    const trigger = await screen.findByRole('button', { name: /Ações para alice@test\.com/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('menuitem', { name: /Gerenciar Status/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Auditoria/i })).toBeInTheDocument();
    const revokeItem = screen.getByRole('menuitem', { name: /Revogar Sessão/i });
    expect(revokeItem).toBeInTheDocument();

    fireEvent.click(revokeItem);

    const confirmBtn = await screen.findByRole('button', { name: /Revogar Sessão/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/admin/users/acc-1/sessions');
    });
  });
});
