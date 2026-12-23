import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CardGridSkeleton, TableSkeleton, DetailSkeleton } from './Skeletons';

describe('Skeletons', () => {
  it('renders CardGridSkeleton with the requested number of cards', () => {
    const { container } = render(<CardGridSkeleton count={4} />);
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
    expect(container.querySelectorAll('.rounded-xl')).toHaveLength(4);
  });

  it('renders TableSkeleton with header and rows', () => {
    const { container } = render(<TableSkeleton rows={3} columns={2} />);
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
    // 1 header row + 3 body rows, 2 blocks each
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(8);
  });

  it('renders DetailSkeleton', () => {
    render(<DetailSkeleton />);
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
  });
});
