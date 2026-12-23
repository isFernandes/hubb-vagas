import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { getApiErrorMessage } from '../../lib/error';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QueryErrorState } from '@/components/QueryErrorState';
import { TableSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { getTransactionStatus } from '@/lib/status';
import { formatCurrency } from '@/lib/formatters';

interface DisputeItem {
  id: string;
  amountCents?: number;
  status: string;
  job?: { title?: string; company?: { name?: string } };
  reports?: Array<{ description?: string }>;
}

interface PendingAction {
  id: string;
  action: 'REFUND' | 'RELEASE';
  amountCents?: number;
}

export default function AdminDisputes() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-disputes', page, statusFilter],
    queryFn: async () => {
      const response = await api.get('/admin/disputes', {
        params: { page, limit: 10, status: statusFilter || undefined },
      });
      return response.data;
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'REFUND' | 'RELEASE' }) => {
      await api.post(`/admin/disputes/${id}/resolve`, { action });
    },
    onSuccess: () => {
      toast.success('Disputa resolvida com sucesso!');
      setPendingAction(null);
      refetch();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao resolver disputa.'));
    },
  });

  const items: DisputeItem[] = data?.data || [];
  const total: number = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-100">Moderação de Disputas</h1>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex gap-4 border-b border-slate-800 bg-slate-950/60 p-4">
          <select
            aria-label="Filtrar disputas por status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="">Todas as disputas</option>
            <option value="DISPUTED">Em disputa</option>
            <option value="REFUNDED">Reembolsadas</option>
            <option value="APPROVED">Liberadas</option>
          </select>
        </div>

        {isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={5} columns={6} className="border-0 bg-transparent p-0" />
          </div>
        ) : isError ? (
          <QueryErrorState
            title="Erro ao carregar disputas"
            onRetry={() => refetch()}
            className="border-0 rounded-none"
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800">
                <thead className="bg-slate-950/60">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Transação</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Vaga / Empresa</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Valor</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Motivo</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Status</th>
                    <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-slate-400">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900">
                  {items.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-800/50">
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-300">
                        {tx.id.substring(0, 8)}...
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-200">
                        <div className="font-medium">{tx.job?.title || '-'}</div>
                        <div className="text-xs text-slate-400">{tx.job?.company?.name || '-'}</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-100">
                        {formatCurrency(tx.amountCents)}
                      </td>
                      <td className="max-w-xs truncate px-6 py-4 text-sm text-slate-400">
                        {tx.reports?.[0]?.description || '-'}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <StatusBadge meta={getTransactionStatus(tx.status)} />
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium">
                        {tx.status === 'DISPUTED' && (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={resolveMutation.isPending}
                              className="bg-red-600 text-white hover:bg-red-500"
                              onClick={() =>
                                setPendingAction({ id: tx.id, action: 'REFUND', amountCents: tx.amountCents })
                              }
                            >
                              Reembolsar
                            </Button>
                            <Button
                              size="sm"
                              disabled={resolveMutation.isPending}
                              className="bg-emerald-600 text-white hover:bg-emerald-500"
                              onClick={() =>
                                setPendingAction({ id: tx.id, action: 'RELEASE', amountCents: tx.amountCents })
                              }
                            >
                              Liberar Pagamento
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                        Nenhuma disputa encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/40 px-4 py-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <span className="text-xs text-slate-400">
                Página {page} de {totalPages} ({total} itens)
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page * 10 >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Próximo
              </Button>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && setPendingAction(null)}
        title={pendingAction?.action === 'REFUND' ? 'Confirmar reembolso' : 'Confirmar liberação'}
        description={
          pendingAction?.action === 'REFUND'
            ? `Tem certeza que deseja reembolsar ${formatCurrency(pendingAction.amountCents)}? Esta ação não pode ser desfeita.`
            : `Tem certeza que deseja liberar o pagamento de ${formatCurrency(pendingAction?.amountCents)}? Esta ação não pode ser desfeita.`
        }
        confirmLabel={pendingAction?.action === 'REFUND' ? 'Reembolsar' : 'Liberar Pagamento'}
        variant={pendingAction?.action === 'REFUND' ? 'destructive' : 'default'}
        isLoading={resolveMutation.isPending}
        onConfirm={() => {
          if (pendingAction) {
            resolveMutation.mutate({ id: pendingAction.id, action: pendingAction.action });
          }
        }}
      />
    </div>
  );
}
