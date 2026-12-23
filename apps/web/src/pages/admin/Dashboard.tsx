import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { QueryErrorState } from '@/components/QueryErrorState';
import { TableSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { getTransactionStatus } from '@/lib/status';
import { formatCurrency, formatDate } from '@/lib/formatters';

interface RecentTransaction {
  id: string;
  jobTitle: string;
  createdAt: string;
  amountCents: number;
  feeCents: number;
  status: string;
}

export default function AdminDashboard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-dashboard-metrics'],
    queryFn: async () => {
      const response = await api.get('/admin/dashboard-metrics');
      return response.data;
    },
  });

  useEffect(() => {
    if (isError) {
      toast.error('Falha ao carregar as métricas. Tente novamente.');
    }
  }, [isError]);

  if (isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Carregando">
        <div className="h-8 w-1/4 animate-pulse rounded bg-slate-800" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-xl border border-slate-800 bg-slate-900" />
          <div className="h-64 animate-pulse rounded-xl border border-slate-800 bg-slate-900" />
        </div>
        <TableSkeleton rows={4} columns={6} />
      </div>
    );
  }

  if (isError) {
    return (
      <QueryErrorState
        title="Erro ao carregar as métricas do painel"
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-100">Painel</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-medium text-slate-400">Total de Usuários</h2>
          <p className="mt-2 text-3xl font-bold text-slate-100">{data?.totalUsers || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-medium text-slate-400">Empresas</h2>
          <p className="mt-2 text-3xl font-bold text-slate-100">{data?.totalCompanies || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-medium text-slate-400">Total de Vagas</h2>
          <p className="mt-2 text-3xl font-bold text-slate-100">{data?.totalJobs || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-medium text-slate-400">Candidaturas</h2>
          <p className="mt-2 text-3xl font-bold text-slate-100">{data?.totalApplications || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-medium text-slate-400">GMV</h2>
          <p className="mt-2 text-3xl font-bold text-slate-100">
            {formatCurrency(data?.totalGmvCents)}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-slate-900 p-4">
          <h2 className="text-sm font-bold text-emerald-400">Receita (Taxas)</h2>
          <p className="mt-2 text-3xl font-bold text-emerald-300">
            {formatCurrency(data?.totalFeeRevenueCents)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-6 font-bold text-slate-200">Usuários ao longo do tempo</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.usersOverTime || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" axisLine={false} tickLine={false} />
                <YAxis stroke="#94a3b8" axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f1f5f9' }}
                />
                <Legend />
                <Line type="monotone" dataKey="count" name="Usuários" stroke="#6366f1" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-6 font-bold text-slate-200">Vagas ao longo do tempo</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.jobsOverTime || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" axisLine={false} tickLine={false} />
                <YAxis stroke="#94a3b8" axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f1f5f9' }}
                />
                <Legend />
                <Bar dataKey="count" name="Vagas" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 p-4">
          <h2 className="text-lg font-bold text-slate-100">Transações Recentes</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800">
            <thead className="bg-slate-950/60">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Vaga</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Data</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Valor</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Taxa</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-900">
              {data?.recentTransactions?.map((tx: RecentTransaction) => (
                <tr key={tx.id} className="hover:bg-slate-800/50">
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-400">{tx.id.substring(0, 8)}...</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-100">{tx.jobTitle}</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-400">{formatDate(tx.createdAt)}</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-100">{formatCurrency(tx.amountCents)}</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-emerald-400">{formatCurrency(tx.feeCents)}</td>
                  <td className="whitespace-nowrap px-6 py-4">
                    <StatusBadge meta={getTransactionStatus(tx.status)} />
                  </td>
                </tr>
              ))}
              {(!data?.recentTransactions || data.recentTransactions.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">Nenhuma transação encontrada.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
