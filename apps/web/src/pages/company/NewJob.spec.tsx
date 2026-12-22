import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import NewJob from './NewJob';

describe('NewJob Page', () => {
  it('renders job creation form including initial status option', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <NewJob />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Criar Nova Vaga/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Status inicial/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Publicar Vaga/i })).toBeInTheDocument();
  });
});
