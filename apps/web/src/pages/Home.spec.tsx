import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import Home from './Home';

describe('Home Page', () => {
  it('renders brand headline and auth navigation links', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Hubb Vagas/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fazer Login/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Criar Conta Grátis/i })).toHaveAttribute('href', '/register');
  });
});
