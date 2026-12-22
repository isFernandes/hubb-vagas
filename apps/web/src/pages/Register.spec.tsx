import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import Register from './Register';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: { post: vi.fn() },
}));

describe('Register Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('switches between Candidate and Company modes and submits sanitized CNPJ', async () => {
    (api.post as any).mockResolvedValueOnce({ data: { id: 'acc-1' } });
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <Register />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Sou Empresa/i }));
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'hr@acme.com' } });
    fireEvent.change(screen.getByLabelText(/Senha/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/Nome da Empresa/i), { target: { value: 'Acme Corp' } });
    fireEvent.change(screen.getByLabelText(/CNPJ/i), { target: { value: '12.345.678/0001-90' } });
    fireEvent.change(screen.getByLabelText(/Contato/i), { target: { value: '11999999999' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar Conta/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/accounts', {
        email: 'hr@acme.com',
        password: 'password123',
        role: 'COMPANY',
        name: 'Acme Corp',
        cnpj: '12345678000190',
        contact: '11999999999',
      });
    });
  });
});
