import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { QueryErrorState } from '@/components/QueryErrorState';
import { TableSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { getReportStatus, getReportType, getRole } from '@/lib/status';
import { formatDate } from '@/lib/formatters';

type ReportStatusValue = 'PENDING' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED';

type Report = {
  id: string;
  type: 'FAKE_JOB' | 'NO_SHOW' | 'HARASSMENT' | 'OTHER';
  description: string;
  status: ReportStatusValue;
  createdAt: string;
  reporter: { email: string; role: string; user?: { name: string }; company?: { name: string } };
  reportedAccount?: { email: string; role: string; user?: { name: string }; company?: { name: string } };
  reportedJob?: { title: string; companyId: string };
};

export default function AdminModeration() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [newStatus, setNewStatus] = useState<ReportStatusValue>('RESOLVED');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-reports', page, statusFilter],
    queryFn: async () => {
      const response = await api.get('/admin/reports', {
        params: { page, limit: 10, status: statusFilter },
      });
      return response.data;
    },
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (!selectedReport) return;
      const response = await api.patch(`/admin/reports/${selectedReport.id}/resolve`, {
        status: newStatus,
        notes: resolutionNotes,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Denúncia resolvida com sucesso');
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      closeModal();
    },
    onError: () => {
      toast.error('Falha ao resolver denúncia');
    },
  });

  const openModal = (report: Report) => {
    setSelectedReport(report);
    setNewStatus(report.status);
    setResolutionNotes('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedReport(null);
  };

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolutionNotes.trim() && (newStatus === 'RESOLVED' || newStatus === 'DISMISSED')) {
      toast.error('Anotações de resolução são obrigatórias para este status');
      return;
    }
    mutation.mutate();
  };

  useEffect(() => {
    if (isError) {
      toast.error('Falha ao carregar denúncias');
    }
  }, [isError]);

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-100">Moderação & Denúncias</h1>
        <div>
          <select
            aria-label="Filtrar denúncias por status"
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos os Status</option>
            <option value="PENDING">Pendente</option>
            <option value="INVESTIGATING">Investigando</option>
            <option value="RESOLVED">Resolvido</option>
            <option value="DISMISSED">Descartado</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        {isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={5} columns={5} className="border-0 bg-transparent p-0" />
          </div>
        ) : isError ? (
          <QueryErrorState
            title="Erro ao carregar denúncias"
            onRetry={() => refetch()}
            className="border-0 rounded-none"
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800">
                <thead className="bg-slate-950/60">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Denunciante</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Tipo / Alvo</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Data</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900">
                  {data?.data.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <AlertCircle className="h-8 w-8 text-slate-500" />
                          <p>Nenhuma denúncia encontrada.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data?.data.map((report: Report) => (
                      <tr key={report.id} className="hover:bg-slate-800/50">
                        <td className="whitespace-nowrap px-6 py-4">
                          <div className="text-sm font-medium text-slate-100">{report.reporter.email}</div>
                          <div className="text-xs text-slate-400">({getRole(report.reporter.role).label})</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-semibold text-slate-100">
                            {getReportType(report.type).label}
                          </div>
                          <div className="max-w-xs truncate text-sm text-slate-400">
                            {report.reportedAccount ? `Usuário: ${report.reportedAccount.email}` : ''}
                            {report.reportedJob ? `Vaga: ${report.reportedJob.title}` : ''}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4">
                          <StatusBadge meta={getReportStatus(report.status)} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-400">
                          {formatDate(report.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium">
                          <button
                            type="button"
                            onClick={() => openModal(report)}
                            className="text-indigo-400 hover:text-indigo-300"
                          >
                            Analisar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/40 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="text-xs text-slate-400">
                Página {page} de {totalPages} ({total} itens)
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={!data || page * 10 >= total}
                className="rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                Próximo
              </button>
            </div>
          </>
        )}
      </div>

      <Dialog open={isModalOpen && Boolean(selectedReport)} onOpenChange={(open) => !open && closeModal()}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Analisar Denúncia</DialogTitle>
          </DialogHeader>
          {selectedReport && (
            <form onSubmit={handleResolve} className="space-y-4">
              <div className="space-y-2 rounded-md border border-slate-800 bg-slate-950/70 p-4 text-sm text-slate-300">
                <p>
                  <strong className="text-slate-100">Denunciante:</strong> {selectedReport.reporter.email} ({getRole(selectedReport.reporter.role).label})
                </p>
                <p>
                  <strong className="text-slate-100">Tipo:</strong> {getReportType(selectedReport.type).label}
                </p>
                {selectedReport.reportedAccount && (
                  <p>
                    <strong className="text-slate-100">Conta Alvo:</strong> {selectedReport.reportedAccount.email}
                  </p>
                )}
                {selectedReport.reportedJob && (
                  <p>
                    <strong className="text-slate-100">Vaga Alvo:</strong> {selectedReport.reportedJob.title}
                  </p>
                )}
                <div className="pt-1">
                  <strong className="text-slate-100">Descrição:</strong>
                  <p className="mt-1 rounded border border-slate-800 bg-slate-900 p-2 italic text-slate-300">
                    {selectedReport.description}
                  </p>
                </div>
              </div>

              <div>
                <Label htmlFor="report-new-status" className="text-slate-300">Atualizar Status</Label>
                <select
                  id="report-new-status"
                  className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as ReportStatusValue)}
                >
                  <option value="PENDING">Pendente</option>
                  <option value="INVESTIGATING">Investigando</option>
                  <option value="RESOLVED">
                    {selectedReport.type === 'NO_SHOW' ? 'Resolvido (Aprovar e Punir No-Show)' : 'Resolvido (Ação Tomada)'}
                  </option>
                  <option value="DISMISSED">Descartado (Sem Ação)</option>
                </select>
              </div>
              <div>
                <Label htmlFor="report-notes" className="text-slate-300">Anotações (Obrigatório para Resolvido/Descartado)</Label>
                <textarea
                  id="report-notes"
                  className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  rows={3}
                  placeholder="Detalhe as ações tomadas..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-md border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {mutation.isPending ? 'Salvando...' : 'Salvar Resolução'}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
