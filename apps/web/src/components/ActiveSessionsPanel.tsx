import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Monitor, Trash2, ShieldCheck } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QueryErrorState } from '@/components/QueryErrorState';
import { formatDateTime } from '@/lib/formatters';

interface ActiveSession {
  jti: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  isCurrent?: boolean;
}

export function ActiveSessionsPanel() {
  const queryClient = useQueryClient();
  const [revokeTarget, setRevokeTarget] = useState<string | 'ALL_OTHERS' | null>(null);

  const { data: sessions = [], isLoading, isError, refetch } = useQuery<ActiveSession[]>({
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
      setRevokeTarget(null);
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
      setRevokeTarget(null);
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    onError: () => {
      toast.error('Erro ao encerrar outras sessões.');
    },
  });

  const hasOtherSessions = sessions.some((s) => !s.isCurrent);
  const isBusy = revokeMutation.isPending || revokeAllOthersMutation.isPending;

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 text-slate-100">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="h-5 w-5 text-indigo-400" />
            Sessões Ativas
          </h3>
          <p className="text-sm text-slate-400">
            Gerencie os dispositivos conectados à sua conta.
          </p>
        </div>
        {hasOtherSessions && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => setRevokeTarget('ALL_OTHERS')}
            className="border-red-500/40 bg-transparent text-red-400 hover:bg-red-500/10 hover:text-red-300"
          >
            Encerrar outras sessões
          </Button>
        )}
      </div>

      {isLoading ? (
        <div role="status" aria-label="Carregando" className="space-y-3">
          <div className="h-16 animate-pulse rounded-lg bg-slate-800" />
          <div className="h-16 animate-pulse rounded-lg bg-slate-800" />
        </div>
      ) : isError ? (
        <QueryErrorState
          title="Erro ao carregar sessões"
          onRetry={() => refetch()}
          className="border-slate-800 bg-slate-950/60"
        />
      ) : sessions.length === 0 ? (
        <p className="text-sm text-slate-400">Nenhuma sessão ativa encontrada.</p>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <div
              key={session.jti}
              className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-4 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-start gap-3">
                <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {session.userAgent || 'Dispositivo desconhecido'}
                    </span>
                    {session.isCurrent && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                        Sessão Atual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    IP: {session.ip || 'unknown'} • Iniciada em {formatDateTime(session.createdAt)}
                  </p>
                </div>
              </div>
              {!session.isCurrent && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setRevokeTarget(session.jti)}
                  className="shrink-0 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  Revogar
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title={
          revokeTarget === 'ALL_OTHERS'
            ? 'Encerrar outras sessões'
            : 'Revogar sessão'
        }
        description={
          revokeTarget === 'ALL_OTHERS'
            ? 'Todos os outros dispositivos conectados serão desconectados imediatamente.'
            : 'Este dispositivo será desconectado imediatamente.'
        }
        confirmLabel={revokeTarget === 'ALL_OTHERS' ? 'Encerrar todas' : 'Revogar'}
        variant="destructive"
        isLoading={isBusy}
        onConfirm={() => {
          if (revokeTarget === 'ALL_OTHERS') {
            revokeAllOthersMutation.mutate();
          } else if (revokeTarget) {
            revokeMutation.mutate(revokeTarget);
          }
        }}
      />
    </div>
  );
}
