import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Monitor, Trash2, ShieldCheck } from 'lucide-react';

interface ActiveSession {
  jti: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  isCurrent?: boolean;
}

interface Props {
  light?: boolean;
}

export function ActiveSessionsPanel({ light = false }: Props) {
  const queryClient = useQueryClient();

  const { data: sessions = [], isLoading } = useQuery<ActiveSession[]>({
    queryKey: ['active-sessions'],
    queryFn: async () => {
      const { data } = await api.get('/auth/sessions');
      return Array.isArray(data) ? data : [];
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (jti: string) => {
      await api.delete(`/auth/sessions/${jti}`);
    },
    onSuccess: () => {
      toast.success('Sessão revogada com sucesso.');
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    onError: () => {
      toast.error('Erro ao revogar sessão.');
    },
  });

  const revokeAllOthersMutation = useMutation({
    mutationFn: async () => {
      await api.delete('/auth/sessions');
    },
    onSuccess: () => {
      toast.success('Todas as outras sessões foram revogadas.');
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    onError: () => {
      toast.error('Erro ao encerrar outras sessões.');
    },
  });

  const cardClass = light
    ? 'bg-white border border-gray-200 text-gray-900'
    : 'bg-slate-900 border border-slate-800 text-slate-100';
  const mutedClass = light ? 'text-gray-500' : 'text-slate-400';

  const hasOtherSessions = sessions.some((s) => !s.isCurrent);

  return (
    <div className={`rounded-xl p-6 space-y-4 ${cardClass}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-500" />
            Sessões Ativas
          </h3>
          <p className={`text-sm ${mutedClass}`}>
            Gerencie os dispositivos conectados à sua conta.
          </p>
        </div>
        {hasOtherSessions && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={revokeAllOthersMutation.isPending}
            onClick={() => revokeAllOthersMutation.mutate()}
            className={light ? 'border-red-300 text-red-600 hover:bg-red-50' : 'border-red-500/40 text-red-400 hover:bg-red-500/10'}
          >
            Encerrar outras sessões
          </Button>
        )}
      </div>

      {isLoading ? (
        <p className={`text-sm ${mutedClass}`}>Carregando sessões...</p>
      ) : sessions.length === 0 ? (
        <p className={`text-sm ${mutedClass}`}>Nenhuma sessão ativa encontrada.</p>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <div
              key={session.jti}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border ${
                light ? 'border-gray-200 bg-gray-50' : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <Monitor className={`h-5 w-5 mt-0.5 shrink-0 ${mutedClass}`} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium truncate">
                      {session.userAgent || 'Dispositivo desconhecido'}
                    </span>
                    {session.isCurrent && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-emerald-500/15 text-emerald-500 font-medium">
                        Sessão Atual
                      </span>
                    )}
                  </div>
                  <p className={`text-xs ${mutedClass}`}>
                    IP: {session.ip || 'unknown'} • Iniciada em{' '}
                    {session.createdAt
                      ? new Date(session.createdAt).toLocaleString('pt-BR')
                      : '-'}
                  </p>
                </div>
              </div>
              {!session.isCurrent && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate(session.jti)}
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10 shrink-0"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Revogar
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
