import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Input } from './input';

describe('Input', () => {
  it('accepts typed input values', () => {
    const onChange = vi.fn();
    render(<Input placeholder="Digite aqui" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText('Digite aqui'), { target: { value: 'hello' } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
