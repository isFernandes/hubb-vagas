import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CheckoutModal } from './CheckoutModal';

describe('CheckoutModal', () => {
  it('renders security redirect notice, sandbox badge, checkout link, and cancel button', () => {
    const onClose = vi.fn();
    render(
      <CheckoutModal
        checkoutUrl="https://sandbox.mercadopago.com.br/checkout?pref_id=pref-abc"
        sandbox
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Modo Sandbox/i)).toBeInTheDocument();
    expect(screen.getByText(/Pagamento em ambiente seguro/i)).toBeInTheDocument();
    expect(
      screen.getByText(/ambiente oficial do Mercado Pago/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Abrir Checkout no Mercado Pago/i }),
    ).toHaveAttribute(
      'href',
      'https://sandbox.mercadopago.com.br/checkout?pref_id=pref-abc',
    );

    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
