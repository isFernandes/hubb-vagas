import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft,
  CheckCircle,
  UserCircle,
  MapPin,
  Briefcase,
  Star,
  Calendar,
  Clock,
  AlertTriangle,
  ShieldAlert,
  Pencil,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ReviewModal } from '@/components/ReviewModal';
import { ReportModal } from '@/components/ReportModal';
import { DisputeModal } from '@/components/DisputeModal';
import { CheckoutModal } from '@/components/CheckoutModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QueryErrorState } from '@/components/QueryErrorState';
import { DetailSkeleton } from '@/components/Skeletons';
import { StatusBadge } from '@/components/StatusBadge';
import { getApplicationStatus, getJobStatus } from '@/lib/status';
import { formatCurrency, formatDate } from '@/lib/formatters';

interface JobApplication {
  id: string;
  status: string;
  createdAt: string;
  user?: {
    name?: string;
    account_id?: string;
    averageRating?: number;
    reviewCount?: number;
  };
}

interface JobTransaction {
  id: string;
  applicationId: string;
  status: string;
}

export default function JobDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportedAccountId, setReportedAccountId] = useState<string>('');
  const [isDisputeOpen, setIsDisputeOpen] = useState(false);
  const [disputedTransactionId, setDisputedTransactionId] = useState<string>('');
  const [checkoutData, setCheckoutData] = useState<{
    checkoutUrl: string;
    sandbox?: boolean;
  } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmApproveApp, setConfirmApproveApp] = useState<JobApplication | null>(null);

  const { data: job, isLoading, isError, refetch } = useQuery({
    queryKey: ['job-details', id],
    queryFn: async () => {
      const { data } = await api.get(`/jobs/${id}`);
      return data;
    },
    enabled: !!id,
  });

  const approveMutation = useMutation({
    mutationFn: async (appId: string) => {
      const { data } = await api.patch(`/jobs/${id}/applications/${appId}/approve`);
      return data;
    },
    onSuccess: (data) => {
      setConfirmApproveApp(null);
      const checkoutUrl = data.checkoutUrl || data.init_point || data.sandbox_init_point;
      if (data.checkoutRequired && checkoutUrl) {
        setCheckoutData({
          checkoutUrl,
          sandbox: data.sandbox,
        });
      } else {
        toast.success('Candidato aprovado com sucesso!');
        queryClient.invalidateQueries({ queryKey: ['job-details', id] });
      }
    },
    onError: (err: unknown) => {
      setConfirmApproveApp(null);
      toast.error(
        getApiErrorMessage(err, 'Falha ao aprovar candidato. A vaga pode já estar encerrada.'),
      );
    },
  });

  const updateJobMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.patch(`/jobs/${id}`, payload);
      return data;
    },
    onSuccess: () => {
      toast.success('Vaga atualizada com sucesso!');
      setIsEditing(false);
      queryClient.invalidateQueries({ queryKey: ['job-details', id] });
      queryClient.invalidateQueries({ queryKey: ['company-jobs'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao atualizar vaga.'));
    },
  });

  const deleteJobMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/jobs/${id}`);
    },
    onSuccess: () => {
      toast.success('Vaga excluída com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['company-jobs'] });
      navigate('/dashboard');
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Erro ao excluir vaga.'));
      setConfirmDelete(false);
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 md:p-12">
        <DetailSkeleton className="mx-auto max-w-5xl" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 md:p-12">
        <QueryErrorState
          title="Erro ao carregar detalhes da vaga"
          onRetry={() => refetch()}
          className="mx-auto max-w-2xl"
        />
      </div>
    );
  }
  if (!job) return <div className="min-h-screen bg-slate-950 p-12 text-slate-400">Vaga não encontrada.</div>;

  const applications: JobApplication[] = job.applications || [];
  const mainApplications = applications.filter((a) => a.status !== 'STANDBY');
  const standbyApplications = applications
    .filter((a) => a.status === 'STANDBY')
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const approvedCount = applications.filter((a) => a.status === 'APPROVED').length;

  const startEditing = () => {
    setEditTitle(job.title || '');
    setEditDescription(job.description || '');
    setEditLocation(job.location || '');
    setIsEditing(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-100 md:p-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => navigate('/dashboard')} className="text-slate-400 hover:bg-slate-900 hover:text-white">
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao Painel
          </Button>
          <div className="flex flex-wrap gap-2">
            {job.status === 'DRAFT' && (
              <Button
                size="sm"
                onClick={() => updateJobMutation.mutate({ status: 'PUBLISHED' })}
                disabled={updateJobMutation.isPending}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Publicar Vaga
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={startEditing}
              className="border-slate-700 text-slate-200 hover:bg-slate-800"
            >
              <Pencil className="mr-2 h-4 w-4" /> Editar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDelete(true)}
              className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="mr-2 h-4 w-4" /> Excluir
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8">
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateJobMutation.mutate({
                      title: editTitle,
                      description: editDescription,
                      location: editLocation,
                    });
                  }}
                  className="space-y-4"
                >
                  <h2 className="text-xl font-bold text-white">Editar Vaga</h2>
                  <div>
                    <Label htmlFor="edit-job-title" className="mb-1 block text-slate-300">Título</Label>
                    <input
                      id="edit-job-title"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-white"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit-job-location" className="mb-1 block text-slate-300">Localização</Label>
                    <input
                      id="edit-job-location"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-white"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit-job-description" className="mb-1 block text-slate-300">Descrição</Label>
                    <textarea
                      id="edit-job-description"
                      className="min-h-[120px] w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-white"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" disabled={updateJobMutation.isPending} className="bg-indigo-600 hover:bg-indigo-700">
                      Salvar Alterações
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setIsEditing(false)}>
                      Cancelar
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <h1 className="text-3xl font-bold text-white">{job.title}</h1>
                    <StatusBadge meta={getJobStatus(job.status)} className="shrink-0 px-3 py-1 text-sm" />
                  </div>

                  <div className="mb-6 flex flex-wrap gap-3">
                    <span className="inline-block rounded-full border border-indigo-500/50 bg-indigo-500/20 px-4 py-1.5 text-sm font-semibold text-indigo-300">
                      Vagas disponíveis: {Math.max(0, job.positionsAvailable - approvedCount)}
                    </span>
                    {job.paymentAmountCents > 0 && (
                      <span className="inline-block rounded-full border border-emerald-500/30 bg-emerald-500/15 px-4 py-1.5 text-sm font-bold text-emerald-400">
                        {formatCurrency(job.paymentAmountCents)}
                      </span>
                    )}
                  </div>

                  <div className="mb-8 flex flex-wrap gap-4 text-slate-300">
                    <div className="flex items-center rounded-md bg-slate-950/50 px-3 py-1.5"><MapPin className="mr-2 h-4 w-4 text-indigo-500" /> {job.location}</div>
                    <div className="flex items-center rounded-md bg-slate-950/50 px-3 py-1.5"><Briefcase className="mr-2 h-4 w-4 text-indigo-500" /> {job.contractType}</div>
                    <div className="flex items-center rounded-md bg-slate-950/50 px-3 py-1.5"><Calendar className="mr-2 h-4 w-4 text-indigo-500" /> Expira em: {formatDate(job.expirationDate || job.expiresAt)}</div>
                    {job.executionDate && (
                      <div className="flex items-center rounded-md border border-indigo-500/30 bg-slate-950/50 px-3 py-1.5">
                        <Clock className="mr-2 h-4 w-4 text-indigo-400" />
                        Execução: {formatDate(job.executionDate)} às {new Date(job.executionDate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        {job.durationHours ? ` - Duração: ${job.durationHours}h` : ''}
                      </div>
                    )}
                  </div>

                  <div className="space-y-6 leading-relaxed text-slate-300">
                    <div>
                      <h3 className="mb-2 text-lg font-semibold text-white">Descrição da Vaga</h3>
                      <p className="whitespace-pre-wrap">{job.description}</p>
                    </div>
                    <div>
                      <h3 className="mb-2 text-lg font-semibold text-white">Requisitos</h3>
                      <p className="whitespace-pre-wrap">{job.requirements}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-1">
            <h2 className="text-xl font-bold text-white">Candidaturas ({mainApplications.length})</h2>
            <div className="space-y-4">
              {mainApplications.length === 0 ? (
                <p className="text-sm text-slate-400">Nenhum candidato até o momento.</p>
              ) : (
                mainApplications.map((app) => {
                  const approvedTx = (job.transactions as JobTransaction[] | undefined)?.find(
                    (tx) => tx.applicationId === app.id && tx.status === 'APPROVED',
                  );
                  const canApprove =
                    job.status === 'PUBLISHED' &&
                    (app.status === 'APPLIED' || app.status === 'SCREENING');

                  return (
                    <Card key={app.id} className="border-slate-800 bg-slate-900">
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="flex items-center justify-between gap-2 text-base text-white">
                          <span className="flex items-center gap-2">
                            <UserCircle className="h-5 w-5 text-slate-400" />
                            {app.user?.name || 'Candidato'}
                          </span>
                          {(app.user?.reviewCount ?? 0) > 0 && (
                            <span className="flex items-center text-xs font-normal text-amber-400">
                              <Star className="mr-1 h-3.5 w-3.5 fill-amber-400" />
                              {Number(app.user?.averageRating ?? 0).toFixed(1)} ({app.user?.reviewCount})
                            </span>
                          )}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 p-4 pt-0">
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <span>Status:</span>
                          <StatusBadge meta={getApplicationStatus(app.status)} />
                        </div>

                        {canApprove && (
                          <Button
                            onClick={() => setConfirmApproveApp(app)}
                            disabled={approveMutation.isPending}
                            className="w-full border border-emerald-500/30 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                          >
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Aprovar & Contratar
                          </Button>
                        )}

                        {app.status === 'APPROVED' && (
                          <div className="flex flex-col gap-2">
                            <Button
                              onClick={() => {
                                setSelectedAppId(app.id);
                                setIsReviewOpen(true);
                              }}
                              className="w-full border border-indigo-500/30 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30"
                            >
                              <Star className="mr-2 h-4 w-4" />
                              Avaliar Candidato
                            </Button>
                            {app.user?.account_id && (
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setReportedAccountId(app.user!.account_id!);
                                  setIsReportOpen(true);
                                }}
                                className="w-full border-red-500/30 bg-red-600/10 text-red-400 hover:bg-red-600/20 hover:text-red-300"
                              >
                                <AlertTriangle className="mr-2 h-4 w-4" />
                                Reportar Faltoso (No-Show)
                              </Button>
                            )}
                            {approvedTx && (
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setDisputedTransactionId(approvedTx.id);
                                  setIsDisputeOpen(true);
                                }}
                                className="w-full border-orange-500/30 bg-orange-600/10 text-orange-400 hover:bg-orange-600/20 hover:text-orange-300"
                              >
                                <ShieldAlert className="mr-2 h-4 w-4" />
                                Abrir Disputa Financeira
                              </Button>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>

            {standbyApplications.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-4 text-lg font-bold text-slate-300">
                  Fila de Espera (Standby) ({standbyApplications.length})
                </h3>
                <div className="space-y-4">
                  {standbyApplications.map((app, index) => (
                    <Card key={app.id} className="border-slate-800 bg-slate-900">
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="flex items-center justify-between text-base text-white">
                          <div className="flex items-center gap-2">
                            <UserCircle className="h-5 w-5 text-slate-400" />
                            {app.user?.name || 'Candidato'}
                          </div>
                          <span className="text-sm font-normal text-slate-500">#{index + 1} na fila</span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 p-4 pt-0">
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <span>Status:</span>
                          <StatusBadge meta={getApplicationStatus(app.status)} />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmApproveApp)}
        onOpenChange={(open) => !open && setConfirmApproveApp(null)}
        title="Confirmar contratação"
        description={
          job.paymentAmountCents > 0
            ? `Aprovar e contratar ${confirmApproveApp?.user?.name || 'este candidato'} por ${formatCurrency(job.paymentAmountCents)}? Você será direcionado para o checkout seguro do Mercado Pago.`
            : `Confirmar aprovação e contratação de ${confirmApproveApp?.user?.name || 'este candidato'}?`
        }
        confirmLabel="Confirmar Contratação"
        isLoading={approveMutation.isPending}
        onConfirm={() => {
          if (confirmApproveApp) {
            approveMutation.mutate(confirmApproveApp.id);
          }
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir vaga"
        description="Tem certeza que deseja excluir esta vaga? Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        isLoading={deleteJobMutation.isPending}
        onConfirm={() => deleteJobMutation.mutate()}
      />

      {isReviewOpen && (
        <ReviewModal applicationId={selectedAppId} onClose={() => setIsReviewOpen(false)} />
      )}
      {isReportOpen && (
        <ReportModal
          reportedAccountId={reportedAccountId}
          reportedJobId={id!}
          defaultType="NO_SHOW"
          onClose={() => setIsReportOpen(false)}
        />
      )}
      {isDisputeOpen && (
        <DisputeModal
          transactionId={disputedTransactionId}
          onClose={() => setIsDisputeOpen(false)}
        />
      )}
      {checkoutData && (
        <CheckoutModal
          checkoutUrl={checkoutData.checkoutUrl}
          sandbox={checkoutData.sandbox}
          onClose={() => setCheckoutData(null)}
        />
      )}
    </div>
  );
}
