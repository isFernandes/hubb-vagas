import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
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
      queryClient.invalidateQueries();
      toast.success('Denúncia enviada com sucesso!');
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao enviar reporte.'));
    },
  });

  const isValid = description.trim().length >= 10;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-md shadow-xl">
        <h2 className="text-xl font-bold text-red-400 mb-2">
          {title || (type === 'NO_SHOW' ? 'Reportar Ausência (No-Show)' : 'Denunciar Vaga')}
        </h2>
        <p className="text-slate-400 text-sm mb-4">
          {type === 'NO_SHOW'
            ? 'Utilize este formulário apenas se o candidato confirmou presença mas não compareceu para realizar o trabalho.'
            : 'Descreva o problema com pelo menos 10 caracteres para que nossa equipe de moderação possa analisar.'}
        </p>

        {allowedTypes && allowedTypes.length > 1 && (
          <div className="mb-4">
            <label className="block text-sm text-slate-300 mb-1">Motivo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ReportTypeOption)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-red-500"
            >
              {allowedTypes.map((opt) => (
                <option key={opt} value={opt}>
                  {typeLabels[opt]}
                </option>
              ))}
            </select>
          </div>
        )}

        <textarea
          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-slate-200 focus:outline-none focus:border-red-500 mb-1 min-h-[100px]"
          placeholder="Descreva o ocorrido (mínimo de 10 caracteres)..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <p className="text-xs text-slate-500 mb-5">
          {description.trim().length}/10 caracteres mínimos
        </p>

        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose} disabled={reportMutation.isPending} className="text-slate-400 hover:text-white">
            Cancelar
          </Button>
          <Button
            onClick={() => reportMutation.mutate()}
            disabled={reportMutation.isPending || !isValid}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {reportMutation.isPending ? 'Enviando...' : 'Confirmar Reporte'}
          </Button>
        </div>
      </div>
    </div>
  );
}
