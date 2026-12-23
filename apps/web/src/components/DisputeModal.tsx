import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';

interface DisputeModalProps {
  transactionId: string;
  onClose: () => void;
}

export function DisputeModal({ transactionId, onClose }: DisputeModalProps) {
  const [reason, setReason] = useState('');
  const queryClient = useQueryClient();

  const disputeMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/disputes', {
        transactionId,
        reason,
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Disputa aberta com sucesso. A administração analisará o caso.');
      queryClient.invalidateQueries({ queryKey: ['job-details'] });
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Falha ao abrir disputa.'));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 10) {
      toast.error('O motivo deve ter pelo menos 10 caracteres.');
      return;
    }
    disputeMutation.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <ShieldAlert className="h-6 w-6 text-red-500" />
            Abrir Disputa
          </DialogTitle>
          <DialogDescription>
            Utilize este canal para reportar problemas financeiros, falhas de serviço ou solicitar análise administrativa sobre um pagamento aprovado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <Label htmlFor="dispute-reason" className="mb-2 block text-slate-300">
              Motivo da Disputa
            </Label>
            <textarea
              id="dispute-reason"
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-slate-950 p-3 text-slate-100 placeholder:text-slate-600 transition-all focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/50"
              placeholder="Descreva detalhadamente o motivo da disputa..."
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={disputeMutation.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {disputeMutation.isPending ? 'Enviando...' : 'Confirmar Abertura'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
