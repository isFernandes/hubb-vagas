import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link, useSearchParams } from 'react-router-dom';
import { PlusCircle, Briefcase } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { QueryErrorState } from '@/components/QueryErrorState';
import { CardGridSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { getJobStatus, jobStatusOptions } from '@/lib/status';
import { getApiErrorMessage } from '@/lib/error';

interface CompanyJob {
  id: string;
  title: string;
  location: string;
  contractType: string;
  status: string;
}

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    const payment = searchParams.get('payment');
    if (!payment) return;

    const paymentId =
      searchParams.get('payment_id') || searchParams.get('collection_id');

    const cleanupParams = () => {
      const next = new URLSearchParams(searchParams);
      [
        'payment',
        'payment_id',
        'collection_id',
        'collection_status',
        'status',
        'external_reference',
        'payment_type',
        'merchant_order_id',
        'preference_id',
        'site_id',
        'processing_mode',
        'merchant_account_id',
      ].forEach((k) => next.delete(k));
      setSearchParams(next);
    };

    const handlePaymentReturn = async () => {
      if (payment === 'success' || payment === 'pending') {
        if (paymentId) {
          try {
            await api.post('/payments/confirm', { paymentId });
            queryClient.invalidateQueries({ queryKey: ['company-jobs'] });
            queryClient.invalidateQueries({ queryKey: ['job-details'] });
            if (payment === 'success') {
              toast.success('Pagamento recebido e candidato contratado com sucesso!');
            } else {
              toast.info(
                'Pagamento em processamento. A contratação será confirmada assim que o Mercado Pago aprovar.',
              );
            }
          } catch (err) {
            toast.error(
              getApiErrorMessage(err, 'Não foi possível confirmar o pagamento agora. Tente novamente.'),
            );
          }
        } else if (payment === 'success') {
          toast.success('Pagamento recebido e candidato contratado com sucesso!');
        } else {
          toast.info(
            'Pagamento em processamento. A contratação será confirmada assim que o Mercado Pago aprovar.',
          );
        }
        cleanupParams();
      } else if (payment === 'failure') {
        toast.error(
          'O pagamento foi recusado ou cancelado. A contratação não pôde ser concluída.',
        );
        cleanupParams();
      }
    };

    void handlePaymentReturn();
  }, [searchParams, setSearchParams, queryClient]);

  const { data: jobs, isLoading, isError, refetch } = useQuery<CompanyJob[]>({
    queryKey: ['company-jobs', user?.profileId],
    queryFn: async () => {
      const { data } = await api.get(`/jobs?companyId=${user?.profileId}`);
      return data;
    },
    enabled: !!user?.profileId,
  });

  const filteredJobs = (jobs ?? []).filter((job) =>
    statusFilter ? job.status === statusFilter : true,
  );

  return (
    <div className="min-h-screen bg-slate-950 p-6 md:p-12 text-slate-100">
      <header className="mb-10 flex flex-col items-start justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Painel da Empresa</h1>
          <p className="mt-1 text-slate-400">Gerencie suas vagas e candidatos ({user?.email})</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filtrar vagas por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="">Todos os status</option>
            {jobStatusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <Link to="/dashboard/jobs/new">
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              <PlusCircle className="mr-2 h-4 w-4" /> Nova Vaga
            </Button>
          </Link>
        </div>
      </header>

      {isLoading ? (
        <CardGridSkeleton count={6} />
      ) : isError ? (
        <QueryErrorState
          title="Erro ao carregar suas vagas"
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredJobs.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-800 bg-slate-900/50 py-20 text-center">
              <Briefcase className="mx-auto mb-4 h-12 w-12 text-slate-600" />
              <h3 className="mb-2 text-xl font-medium text-white">
                {statusFilter ? 'Nenhuma vaga neste status' : 'Nenhuma vaga publicada ainda'}
              </h3>
              <p className="mb-6 text-slate-400">
                {statusFilter
                  ? 'Tente selecionar outro filtro de status.'
                  : 'Comece publicando sua primeira vaga para encontrar talentos.'}
              </p>
              {!statusFilter && (
                <Link to="/dashboard/jobs/new">
                  <Button className="bg-indigo-600 hover:bg-indigo-700">
                    <PlusCircle className="mr-2 h-4 w-4" /> Criar Vaga
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            filteredJobs.map((job) => (
              <Card key={job.id} className="border-slate-800 bg-slate-900 transition-colors hover:border-indigo-500/50">
                <CardHeader>
                  <CardTitle className="text-xl text-white">{job.title}</CardTitle>
                  <CardDescription className="text-slate-400">
                    {job.location} • {job.contractType}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 flex items-center justify-between">
                    <StatusBadge meta={getJobStatus(job.status)} />
                  </div>
                  <Link to={`/dashboard/jobs/${job.id}`}>
                    <Button variant="outline" className="w-full border-slate-700 text-white hover:bg-slate-800">
                      Gerenciar
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
