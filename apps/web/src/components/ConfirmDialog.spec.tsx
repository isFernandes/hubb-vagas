import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders title, description and calls onConfirm', () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Reembolsar transação?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Reembolsar"
        variant="destructive"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Reembolsar transação?')).toBeInTheDocument();
    expect(screen.getByText('Esta ação não pode ser desfeita.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reembolsar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onOpenChange(false) when cancelling', () => {
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Confirmar?" onConfirm={() => {}} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables actions while loading', () => {
    render(
      <ConfirmDialog open onOpenChange={() => {}} title="Confirmar?" isLoading onConfirm={() => {}} />,
    );

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Processando/i })).toBeDisabled();
  });

  it('renders nothing when closed', () => {
    render(<ConfirmDialog open={false} onOpenChange={() => {}} title="Oculto" onConfirm={() => {}} />);
    expect(screen.queryByText('Oculto')).not.toBeInTheDocument();
  });
});
