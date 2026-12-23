import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { QueryErrorState } from './QueryErrorState';

describe('QueryErrorState', () => {
  it('shows a friendly message and retries on click', () => {
    const onRetry = vi.fn();
    render(<QueryErrorState onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders custom title and message', () => {
    render(<QueryErrorState title="Falha X" message="Detalhe Y" onRetry={() => {}} />);
    expect(screen.getByText('Falha X')).toBeInTheDocument();
    expect(screen.getByText('Detalhe Y')).toBeInTheDocument();
  });
});
