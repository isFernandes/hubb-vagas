import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

export type ReportTypeOption = 'NO_SHOW' | 'FAKE_JOB' | 'HARASSMENT' | 'OTHER';

interface ReportModalProps {
  reportedAccountId?: string;
  reportedJobId: string;
  defaultType?: ReportTypeOption;
  allowedTypes?: ReportTypeOption[];
  title?: string;
  onClose: () => void;
}

const typeLabels: Record<ReportTypeOption, string> = {
  NO_SHOW: 'Ausência (No-Show)',
  FAKE_JOB: 'Vaga Falsa',
  HARASSMENT: 'Assédio / Abuso',
  OTHER: 'Outro',
};

export function ReportModal({
  reportedAccountId,
  reportedJobId,
  defaultType = 'NO_SHOW',
  allowedTypes,
  title,
  onClose,
}: ReportModalProps) {
  const [type, setType] = useState<ReportTypeOption>(defaultType);
  const [description, setDescription] = useState('');
  const queryClient = useQueryClient();

  const reportMutation = useMutation({
    mutationFn: async () => {
      await api.post('/reports', {
        type,
        description: description.trim(),
        ...(reportedAccountId ? { reportedAccountId } : {}),
        reportedJobId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job-details'] });
      queryClient.invalidateQueries({ queryKey: ['job-details-public'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      toast.success('Denúncia enviada com sucesso!');
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao enviar reporte.'));
    },
  });

  const isValid = description.trim().length >= 10;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl text-red-400">
            {title || (type === 'NO_SHOW' ? 'Reportar Ausência (No-Show)' : 'Denunciar Vaga')}
          </DialogTitle>
          <DialogDescription>
            {type === 'NO_SHOW'
              ? 'Utilize este formulário apenas se o candidato confirmou presença mas não compareceu para realizar o trabalho.'
              : 'Descreva o problema com pelo menos 10 caracteres para que nossa equipe de moderação possa analisar.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {allowedTypes && allowedTypes.length > 1 && (
            <div>
              <Label htmlFor="report-type" className="mb-1 block text-slate-300">Motivo</Label>
              <select
                id="report-type"
                value={type}
                onChange={(e) => setType(e.target.value as ReportTypeOption)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-slate-200 focus:border-red-500 focus:outline-none"
              >
                {allowedTypes.map((opt) => (
                  <option key={opt} value={opt}>
                    {typeLabels[opt]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <Label htmlFor="report-description" className="mb-1 block text-slate-300">Descrição</Label>
            <textarea
              id="report-description"
              className="min-h-[100px] w-full rounded-lg border border-slate-800 bg-slate-950 p-3 text-slate-200 focus:border-red-500 focus:outline-none"
              placeholder="Descreva o ocorrido (mínimo de 10 caracteres)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <p className="mt-1 text-xs text-slate-500">
              {description.trim().length}/10 caracteres mínimos
            </p>
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={reportMutation.isPending} className="text-slate-400 hover:text-white">
              Cancelar
            </Button>
            <Button
              onClick={() => reportMutation.mutate()}
              disabled={reportMutation.isPending || !isValid}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {reportMutation.isPending ? 'Enviando...' : 'Confirmar Reporte'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
