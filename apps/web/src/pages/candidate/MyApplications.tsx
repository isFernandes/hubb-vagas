import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { MapPin, Briefcase, Clock, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QueryErrorState } from '@/components/QueryErrorState';
import { CardGridSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { applicationStatusOptions, getApplicationStatus } from '@/lib/status';
import { formatDate } from '@/lib/formatters';

interface MyApplicationItem {
  id: string;
  jobId: string;
  status: string;
  createdAt: string;
  job: {
    title: string;
    location: string;
    contractType: string;
    executionDate?: string;
    company?: { name?: string };
  };
}

export default function MyApplications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [confirmCancelApp, setConfirmCancelApp] = useState<MyApplicationItem | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const { data: applications, isLoading, isError, refetch } = useQuery<MyApplicationItem[]>({
    queryKey: ['my-applications'],
    queryFn: async () => {
      const { data } = await api.get('/applications/me');
      return data;
    },
    enabled: !!user,
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/applications/${id}/cancel`);
    },
    onSuccess: () => {
      toast.success('Candidatura cancelada com sucesso.');
      setConfirmCancelApp(null);
      queryClient.invalidateQueries({ queryKey: ['my-applications'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao cancelar.'));
    },
  });

  const getCancelWarning = (app: MyApplicationItem) => {
    if (app.status === 'APPROVED' && app.job?.executionDate) {
      const hoursDiff = (new Date(app.job.executionDate).getTime() - Date.now()) / (1000 * 60 * 60);
      if (hoursDiff < 24) {
        return 'Atenção: Como falta menos de 24h para o início deste bico, este cancelamento afetará negativamente sua reputação na plataforma.';
      }
    }
    return 'Tem certeza que deseja cancelar esta candidatura?';
  };

  const filteredApplications = (applications ?? []).filter((app) =>
    statusFilter ? app.status === statusFilter : true,
  );

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-100 md:p-12">
      <header className="mb-10 flex flex-col items-start justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Minhas Candidaturas</h1>
          <p className="mt-1 text-slate-400">Acompanhe o status das vagas que você se candidatou.</p>
        </div>
        <select
          aria-label="Filtrar candidaturas por status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        >
          <option value="">Todos os status</option>
          {applicationStatusOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </header>

      <div className="max-w-4xl space-y-6">
        {isLoading ? (
          <CardGridSkeleton count={3} className="grid-cols-1 md:grid-cols-1 lg:grid-cols-1" />
        ) : isError ? (
          <QueryErrorState
            title="Erro ao carregar suas candidaturas"
            onRetry={() => refetch()}
          />
        ) : filteredApplications.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/30 py-20 text-center">
            <h3 className="mb-2 text-xl font-medium text-slate-300">
              {statusFilter
                ? 'Nenhuma candidatura neste status'
                : 'Você ainda não se candidatou a nenhuma vaga'}
            </h3>
            <p className="mb-6 text-slate-500">
              {statusFilter
                ? 'Tente selecionar outro filtro de status.'
                : 'Explore as vagas disponíveis e dê o primeiro passo!'}
            </p>
            {!statusFilter && (
              <Link to="/jobs">
                <Button className="bg-indigo-600 hover:bg-indigo-700">Ver Vagas Disponíveis</Button>
              </Link>
            )}
          </div>
        ) : (
          filteredApplications.map((app) => (
            <Card key={app.id} className="border-slate-800 bg-slate-900 transition-colors hover:border-slate-700">
              <CardContent className="p-6">
                <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                  <div className="flex-1 space-y-3">
                    <div className="mb-2 flex items-center gap-3">
                      <StatusBadge meta={getApplicationStatus(app.status)} className="px-3 py-1 font-bold" />
                      <span className="text-sm text-slate-500">
                        Candidatou-se em {formatDate(app.createdAt)}
                      </span>
                    </div>

                    <div>
                      <h2 className="mb-1 text-xl font-bold text-white">{app.job.title}</h2>
                      <p className="text-sm font-medium text-indigo-400">{app.job.company?.name || 'Empresa'}</p>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm text-slate-400">
                      <span className="flex items-center"><MapPin className="mr-1.5 h-4 w-4 text-slate-500" /> {app.job.location}</span>
                      <span className="flex items-center"><Briefcase className="mr-1.5 h-4 w-4 text-slate-500" /> {app.job.contractType}</span>
                      {app.job.executionDate && (
                        <span className="flex items-center">
                          <Clock className="mr-1.5 h-4 w-4 text-slate-500" />
                          {formatDate(app.job.executionDate)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex w-full flex-col gap-2 md:w-auto">
                    <Link to={`/jobs/${app.jobId}`}>
                      <Button variant="outline" className="w-full border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white md:w-auto">
                        Ver Vaga <ChevronRight className="ml-2 h-4 w-4" />
                      </Button>
                    </Link>
                    {['APPROVED', 'APPLIED', 'SCREENING', 'STANDBY'].includes(app.status) && (
                      <Button
                        variant="destructive"
                        className="w-full border border-rose-500/30 bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white md:w-auto"
                        onClick={() => setConfirmCancelApp(app)}
                        disabled={cancelMutation.isPending}
                      >
                        Cancelar
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmCancelApp)}
        onOpenChange={(open) => !open && setConfirmCancelApp(null)}
        title="Cancelar Candidatura"
        description={confirmCancelApp ? getCancelWarning(confirmCancelApp) : ''}
        confirmLabel="Confirmar Cancelamento"
        cancelLabel="Voltar"
        variant="destructive"
        isLoading={cancelMutation.isPending}
        onConfirm={() => {
          if (confirmCancelApp) {
            cancelMutation.mutate(confirmCancelApp.id);
          }
        }}
      />
    </div>
  );
}
