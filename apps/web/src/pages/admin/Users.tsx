import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { MoreVertical, Shield, History, LogOut } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QueryErrorState } from '@/components/QueryErrorState';
import { TableSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { Label } from '@/components/ui/label';
import { getAccountStatus, getRole } from '@/lib/status';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/error';

type AccountStatusValue = 'ACTIVE' | 'SUSPENDED' | 'BANNED';

type Account = {
  id: string;
  email: string;
  role: 'USER' | 'COMPANY' | 'ADMIN';
  status: AccountStatusValue;
  created_at: string;
  user?: { name: string };
  company?: { name: string };
};

type AuditLog = {
  id: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  createdAt: string;
  adminId: string;
  admin?: { email?: string };
};

export default function AdminUsers() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Modal state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [newStatus, setNewStatus] = useState<AccountStatusValue>('ACTIVE');
  const [reason, setReason] = useState('');

  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [auditAccount, setAuditAccount] = useState<Account | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Account | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    account: Account;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-actions-menu]') && !target?.closest('[data-actions-trigger]')) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const handleScroll = () => setOpenMenu(null);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [openMenu]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-users', page, debouncedSearch],
    queryFn: async () => {
      const response = await api.get('/admin/users', {
        params: { page, limit: 10, search: debouncedSearch },
      });
      return response.data;
    },
  });

  const { data: auditLogs = [], isLoading: isLoadingAudit } = useQuery<AuditLog[]>({
    queryKey: ['admin-user-audit-logs', auditAccount?.id],
    queryFn: async () => {
      const response = await api.get(`/admin/users/${auditAccount!.id}/audit-logs`);
      return response.data;
    },
    enabled: Boolean(auditAccount?.id),
  });

  useEffect(() => {
    if (isError) {
      toast.error('Falha ao carregar usuários');
    }
  }, [isError]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!selectedAccount) return;
      const response = await api.patch(`/admin/users/${selectedAccount.id}/status`, {
        status: newStatus,
        reason,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Status atualizado com sucesso');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      closeStatusModal();
    },
    onError: () => {
      toast.error('Falha ao atualizar o status');
    },
  });

  const adminMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post(`/admin/admins`, {
        email: adminEmail,
        passwordPlain: adminPassword,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Administrador criado com sucesso');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setIsAdminModalOpen(false);
      setAdminEmail('');
      setAdminPassword('');
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Falha ao criar administrador'));
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: async (accountId: string) => {
      const response = await api.delete(`/admin/users/${accountId}/sessions`);
      return response.data;
    },
    onSuccess: (res: { revokedCount?: number }) => {
      toast.success(
        res?.revokedCount
          ? `${res.revokedCount} sessão(ões) revogada(s) com sucesso`
          : 'Sessões revogadas com sucesso',
      );
      setRevokeTarget(null);
    },
    onError: () => {
      toast.error('Falha ao revogar sessão do usuário');
    },
  });

  const openStatusModal = (account: Account) => {
    setSelectedAccount(account);
    setNewStatus(account.status);
    setReason('');
    setIsStatusModalOpen(true);
  };

  const closeStatusModal = () => {
    setIsStatusModalOpen(false);
    setSelectedAccount(null);
  };

  const handleStatusChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error('O motivo é obrigatório');
      return;
    }
    mutation.mutate();
  };

  const getName = (account: Account) => {
    if (account.role === 'USER' && account.user) return account.user.name;
    if (account.role === 'COMPANY' && account.company) return account.company.name;
    return 'Admin';
  };

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-100">Usuários</h1>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <input
            type="text"
            aria-label="Pesquisar usuários"
            placeholder="Pesquisar por email, nome ou documento..."
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 sm:w-64"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setIsAdminModalOpen(true)}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Criar Administrador
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        {isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={5} columns={5} className="border-0 bg-transparent p-0" />
          </div>
        ) : isError ? (
          <QueryErrorState
            title="Erro ao carregar usuários"
            onRetry={() => refetch()}
            className="border-0 rounded-none"
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800">
                <thead className="bg-slate-950/60">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Nome / Email</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Tipo</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Data de Entrada</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-400">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900">
                  {data?.data.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-400">Nenhum usuário encontrado.</td>
                    </tr>
                  ) : (
                    data?.data.map((account: Account) => (
                      <tr key={account.id} className="hover:bg-slate-800/50">
                        <td className="whitespace-nowrap px-6 py-4">
                          <div className="text-sm font-medium text-slate-100">{getName(account)}</div>
                          <div className="text-sm text-slate-400">{account.email}</div>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4">
                          <StatusBadge meta={getRole(account.role)} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-4">
                          <StatusBadge meta={getAccountStatus(account.status)} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-400">
                          {formatDate(account.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium">
                          <button
                            type="button"
                            data-actions-trigger
                            aria-label={`Ações para ${account.email}`}
                            aria-haspopup="menu"
                            aria-expanded={openMenu?.account.id === account.id}
                            onClick={(e) => {
                              if (openMenu?.account.id === account.id) {
                                setOpenMenu(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const menuHeight = 148;
                              const top =
                                rect.bottom + 6 + menuHeight > window.innerHeight
                                  ? Math.max(8, rect.top - menuHeight - 6)
                                  : rect.bottom + 6;
                              setOpenMenu({
                                account,
                                top,
                                left: Math.max(8, rect.right - 208),
                              });
                            }}
                            className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <MoreVertical className="h-5 w-5" />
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

      {/* Status Change Modal */}
      <Dialog open={isStatusModalOpen && Boolean(selectedAccount)} onOpenChange={(open) => !open && closeStatusModal()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Alterar Status de {selectedAccount?.email}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleStatusChange} className="space-y-4">
            <div>
              <Label htmlFor="user-new-status" className="text-slate-300">Novo Status</Label>
              <select
                id="user-new-status"
                className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as AccountStatusValue)}
              >
                <option value="ACTIVE">Ativo</option>
                <option value="SUSPENDED">Suspenso</option>
                <option value="BANNED">Banido</option>
              </select>
            </div>
            <div>
              <Label htmlFor="user-status-reason" className="text-slate-300">Motivo (Obrigatório para Log de Auditoria)</Label>
              <textarea
                id="user-status-reason"
                className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                rows={3}
                placeholder="Explique o motivo desta ação..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeStatusModal}
                className="rounded-md border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={mutation.isPending}
                className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {mutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Admin Modal */}
      <Dialog open={isAdminModalOpen} onOpenChange={setIsAdminModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Criar Novo Administrador</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              adminMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="new-admin-email" className="text-slate-300">Endereço de Email</Label>
              <input
                id="new-admin-email"
                type="email"
                required
                className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="new-admin-password" className="text-slate-300">Senha Temporária</Label>
              <input
                id="new-admin-password"
                type="password"
                required
                minLength={8}
                className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(false)}
                className="rounded-md border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={adminMutation.isPending}
                className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {adminMutation.isPending ? 'Criando...' : 'Criar Administrador'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Audit Modal */}
      <Dialog open={Boolean(auditAccount)} onOpenChange={(open) => !open && setAuditAccount(null)}>
        <DialogContent className="max-h-[80vh] overflow-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Auditoria — {auditAccount?.email}</DialogTitle>
          </DialogHeader>
          {isLoadingAudit ? (
            <div role="status" aria-label="Carregando" className="space-y-3">
              <div className="h-16 animate-pulse rounded-md bg-slate-800" />
              <div className="h-16 animate-pulse rounded-md bg-slate-800" />
            </div>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhum evento de auditoria registrado.</p>
          ) : (
            <div className="space-y-3">
              {auditLogs.map((log) => (
                <div key={log.id} className="rounded-md border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-300">
                  <p className="font-medium text-slate-100">
                    {getAccountStatus(log.previousStatus).label} → {getAccountStatus(log.newStatus).label}
                  </p>
                  <p className="text-slate-300">{log.reason}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Por {log.admin?.email || log.adminId} • {formatDateTime(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title="Revogar sessões"
        description={`Tem certeza que deseja encerrar todas as sessões ativas de ${revokeTarget?.email}?`}
        confirmLabel="Revogar Sessão"
        variant="destructive"
        isLoading={revokeSessionsMutation.isPending}
        onConfirm={() => {
          if (revokeTarget) {
            revokeSessionsMutation.mutate(revokeTarget.id);
          }
        }}
      />

      {openMenu && (
        <div
          data-actions-menu
          role="menu"
          style={{ top: openMenu.top, left: openMenu.left }}
          className="fixed z-50 w-52 rounded-lg border border-slate-700 bg-slate-900 py-1 text-sm text-slate-200 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const acc = openMenu.account;
              setOpenMenu(null);
              openStatusModal(acc);
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-slate-800"
          >
            <Shield className="h-4 w-4 text-indigo-400" />
            Gerenciar Status
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const acc = openMenu.account;
              setOpenMenu(null);
              setAuditAccount(acc);
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-slate-800"
          >
            <History className="h-4 w-4 text-slate-400" />
            Auditoria
          </button>
          <div className="my-1 border-t border-slate-800" />
          <button
            type="button"
            role="menuitem"
            disabled={revokeSessionsMutation.isPending}
            onClick={() => {
              const acc = openMenu.account;
              setOpenMenu(null);
              setRevokeTarget(acc);
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-red-400 hover:bg-red-500/10 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            Revogar Sessão
          </button>
        </div>
      )}
    </div>
  );
}
