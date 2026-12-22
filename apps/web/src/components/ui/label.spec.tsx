import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Label } from './label';

describe('Label', () => {
  it('renders associated text', () => {
    render(<Label htmlFor="email">E-mail</Label>);
    expect(screen.getByText('E-mail')).toBeInTheDocument();
  });
});
