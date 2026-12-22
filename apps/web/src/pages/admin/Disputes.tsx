import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { getApiErrorMessage } from '../../lib/error';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';

export default function AdminDisputes() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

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
      refetch();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao resolver disputa.'));
    },
  });

  const items = data?.data || [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">Moderação de Disputas</h1>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden border border-gray-200">
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex gap-4">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="border rounded px-3 py-1.5 text-sm text-gray-800"
          >
            <option value="">Todas as disputas</option>
            <option value="DISPUTED">Em Disputa</option>
            <option value="REFUNDED">Reembolsadas</option>
            <option value="APPROVED">Liberadas</option>
          </select>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Carregando...</div>
        ) : isError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-red-500">Erro ao carregar disputas.</p>
            <Button variant="outline" onClick={() => refetch()}>Tentar Novamente</Button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Transação</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vaga / Empresa</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Valor</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Motivo</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {items.map((tx: any) => (
                    <tr key={tx.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {tx.id.substring(0, 8)}...
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">
                        <div className="font-medium">{tx.job?.title || '-'}</div>
                        <div className="text-xs text-gray-500">{tx.job?.company?.name || '-'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {((tx.amountCents ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">
                        {tx.reports?.[0]?.description || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs rounded-full font-medium ${
                            tx.status === 'DISPUTED'
                              ? 'bg-red-100 text-red-800'
                              : tx.status === 'REFUNDED'
                                ? 'bg-gray-100 text-gray-800'
                                : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {tx.status === 'DISPUTED'
                            ? 'Em Disputa'
                            : tx.status === 'REFUNDED'
                              ? 'Reembolsada'
                              : 'Aprovada'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {tx.status === 'DISPUTED' && (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={resolveMutation.isPending}
                              onClick={() => resolveMutation.mutate({ id: tx.id, action: 'REFUND' })}
                            >
                              Reembolsar
                            </Button>
                            <Button
                              size="sm"
                              disabled={resolveMutation.isPending}
                              className="bg-green-600 hover:bg-green-700 text-white"
                              onClick={() => resolveMutation.mutate({ id: tx.id, action: 'RELEASE' })}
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
                      <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                        Nenhuma disputa encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="bg-white px-4 py-3 border-t border-gray-200 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <span className="text-xs text-gray-500">
                Página {page} • Total: {total}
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
    </div>
  );
}
