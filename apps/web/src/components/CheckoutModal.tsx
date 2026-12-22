import React, { Component, useEffect } from 'react';
import { initMercadoPago, Wallet } from '@mercadopago/sdk-react';
import { Button } from '@/components/ui/button';
import { ExternalLink, ShieldCheck, FlaskConical } from 'lucide-react';
import { observe } from '@/lib/observe';

interface CheckoutModalProps {
  preferenceId: string;
  checkoutUrl: string;
  publicKey?: string;
  sandbox?: boolean;
  onClose: () => void;
}

class WalletErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    observe.captureError(error, {
      handled: true,
      tags: { component: 'WalletErrorBoundary' },
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <p className="text-xs text-amber-400 text-center py-2">
          Não foi possível carregar o botão embutido do Mercado Pago. Use o botão abaixo para abrir o checkout.
        </p>
      );
    }
    return this.props.children;
  }
}

export function CheckoutModal({
  preferenceId,
  checkoutUrl,
  publicKey,
  sandbox = false,
  onClose,
}: CheckoutModalProps) {
  useEffect(() => {
    observe.addBreadcrumb({
      message: 'Opened Mercado Pago checkout modal',
      level: 'info',
    });
    if (publicKey) {
      try {
        initMercadoPago(publicKey, { locale: 'pt-BR' });
      } catch {
        // Fallback button handles checkout redirect
      }
    }
  }, [publicKey]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              Finalizar Contratação
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Escolha como prefere pagar pelo Mercado Pago (Cartão ou PIX).
            </p>
          </div>
          {sandbox && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
              <FlaskConical className="h-3.5 w-3.5" />
              Modo Sandbox
            </span>
          )}
        </div>

        {publicKey && preferenceId && (
          <WalletErrorBoundary>
            <div className="rounded-lg overflow-hidden bg-white p-2">
              <Wallet initialization={{ preferenceId }} />
            </div>
          </WalletErrorBoundary>
        )}

        <div className="flex flex-col gap-2">
          <a
            href={checkoutUrl}
            className="inline-flex items-center justify-center gap-2 w-full rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium py-2.5 px-4 transition-colors"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir Checkout no Mercado Pago
          </a>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="w-full text-slate-400 hover:text-white"
          >
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
}
