import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CheckoutModal } from './CheckoutModal';

vi.mock('@mercadopago/sdk-react', () => ({
  initMercadoPago: vi.fn(),
  Wallet: ({ initialization }: any) => (
    <div data-testid="mp-wallet">{initialization?.preferenceId}</div>
  ),
}));

describe('CheckoutModal', () => {
  it('renders Wallet brick, sandbox badge, and fallback link', () => {
    const onClose = vi.fn();
    render(
      <CheckoutModal
        preferenceId="pref-abc"
        checkoutUrl="https://sandbox.mercadopago.com.br/checkout?pref_id=pref-abc"
        publicKey="TEST-pk"
        sandbox
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Modo Sandbox/i)).toBeInTheDocument();
    expect(screen.getByTestId('mp-wallet')).toHaveTextContent('pref-abc');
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
