import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ExternalLink, ShieldCheck, FlaskConical, Lock } from 'lucide-react';
import { observe } from '@/lib/observe';

interface CheckoutModalProps {
  checkoutUrl: string;
  sandbox?: boolean;
  onClose: () => void;
}

export function CheckoutModal({
  checkoutUrl,
  sandbox = false,
  onClose,
}: CheckoutModalProps) {
  useEffect(() => {
    observe.addBreadcrumb({
      message: 'Opened Mercado Pago checkout modal',
      level: 'info',
    });
  }, []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="space-y-5 sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="flex items-center gap-2 text-xl">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                Finalizar Contratação
              </DialogTitle>
              <DialogDescription className="mt-1">
                Conclua o pagamento com Cartão ou PIX pelo Mercado Pago.
              </DialogDescription>
            </div>
            {sandbox && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-400">
                <FlaskConical className="h-3.5 w-3.5" />
                Modo Sandbox
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="flex items-start gap-3 rounded-xl border border-slate-700/80 bg-slate-800/70 p-4">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-white">
              Pagamento em ambiente seguro
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Ao continuar, você será redirecionado para o ambiente oficial do
              Mercado Pago, nosso gateway de pagamentos, para finalizar a
              contratação com Cartão ou PIX. Seus dados financeiros não ficam
              armazenados na nossa plataforma.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <a
            href={checkoutUrl}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-sky-700"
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
      </DialogContent>
    </Dialog>
  );
}
