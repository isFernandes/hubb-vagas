import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Dialog, DialogContent, DialogTitle } from './dialog';

describe('Dialog', () => {
  it('renders dialog content when open', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Título do Modal</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText('Título do Modal')).toBeInTheDocument();
  });
});
