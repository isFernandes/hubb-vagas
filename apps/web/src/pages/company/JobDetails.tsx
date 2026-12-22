import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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

const statusLabels: Record<string, string> = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicada',
  CLOSED_HIRED: 'Fechada (Contratado)',
  CLOSED_EXPIRED: 'Expirada',
};

const appStatusLabels: Record<string, string> = {
  APPLIED: 'Enviado',
  SCREENING: 'Em Análise',
  APPROVED: 'Aprovado',
  REJECTED: 'Recusado',
  STANDBY: 'Standby',
  CANCELLED: 'Cancelado',
};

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
    preferenceId: string;
    checkoutUrl: string;
    publicKey?: string;
    sandbox?: boolean;
  } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: job, isLoading } = useQuery({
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
      const checkoutUrl = data.checkoutUrl || data.init_point || data.sandbox_init_point;
      if (data.checkoutRequired && checkoutUrl) {
        setCheckoutData({
          preferenceId: data.preferenceId || '',
          checkoutUrl,
          publicKey: data.publicKey,
          sandbox: data.sandbox,
        });
      } else {
        toast.success('Candidato aprovado com sucesso!');
        queryClient.invalidateQueries({ queryKey: ['job-details', id] });
      }
    },
    onError: (err: unknown) => {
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

  if (isLoading) return <div className="min-h-screen bg-slate-950 p-12 text-slate-400">Carregando detalhes...</div>;
  if (!job) return <div className="min-h-screen bg-slate-950 p-12 text-slate-400">Vaga não encontrada.</div>;

  const mainApplications = (job.applications || []).filter((a: any) => a.status !== 'STANDBY');
  const standbyApplications = (job.applications || [])
    .filter((a: any) => a.status === 'STANDBY')
    .sort(
      (a: any, b: any) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  const approvedCount = (job.applications || []).filter((a: any) => a.status === 'APPROVED').length;

  const startEditing = () => {
    setEditTitle(job.title || '');
    setEditDescription(job.description || '');
    setEditLocation(job.location || '');
    setIsEditing(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 p-6 md:p-12 text-slate-100">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Button variant="ghost" onClick={() => navigate('/dashboard')} className="text-slate-400 hover:text-white hover:bg-slate-900">
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao Painel
          </Button>
          <div className="flex flex-wrap gap-2">
            {job.status === 'DRAFT' && (
              <Button
                size="sm"
                onClick={() => updateJobMutation.mutate({ status: 'PUBLISHED' })}
                disabled={updateJobMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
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
            {!confirmDelete ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmDelete(true)}
                className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="mr-2 h-4 w-4" /> Excluir
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteJobMutation.isPending}
                  onClick={() => deleteJobMutation.mutate()}
                >
                  Confirmar Exclusão
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-slate-900/50 p-8 rounded-2xl border border-slate-800">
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
                  <input
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                  />
                  <input
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    required
                  />
                  <textarea
                    className="w-full min-h-[120px] p-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    required
                  />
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
                  <div className="flex justify-between items-start gap-4 mb-4">
                    <h1 className="text-3xl font-bold text-white">{job.title}</h1>
                    <span className={`px-3 py-1 text-sm font-semibold rounded-full shrink-0 ${job.status === 'PUBLISHED' ? 'bg-emerald-500/10 text-emerald-400' : job.status === 'CLOSED_HIRED' ? 'bg-indigo-500/10 text-indigo-400' : 'bg-slate-800 text-slate-300'}`}>
                      {statusLabels[job.status] || job.status}
                    </span>
                  </div>

                  <div className="mb-6 flex flex-wrap gap-3">
                    <span className="inline-block bg-indigo-500/20 border border-indigo-500/50 text-indigo-300 px-4 py-1.5 rounded-full font-semibold text-sm">
                      Vagas disponíveis: {Math.max(0, job.positionsAvailable - approvedCount)}
                    </span>
                    {job.paymentAmountCents > 0 && (
                      <span className="inline-block bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-4 py-1.5 rounded-full font-bold text-sm">
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(job.paymentAmountCents / 100)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-4 text-slate-300 mb-8">
                    <div className="flex items-center bg-slate-950/50 px-3 py-1.5 rounded-md"><MapPin className="mr-2 h-4 w-4 text-indigo-500" /> {job.location}</div>
                    <div className="flex items-center bg-slate-950/50 px-3 py-1.5 rounded-md"><Briefcase className="mr-2 h-4 w-4 text-indigo-500" /> {job.contractType}</div>
                    <div className="flex items-center bg-slate-950/50 px-3 py-1.5 rounded-md"><Calendar className="mr-2 h-4 w-4 text-indigo-500" /> Expira em: {new Date(job.expirationDate || job.expiresAt).toLocaleDateString('pt-BR')}</div>
                    {job.executionDate && (
                      <div className="flex items-center bg-slate-950/50 px-3 py-1.5 rounded-md border border-indigo-500/30">
                        <Clock className="mr-2 h-4 w-4 text-indigo-400" />
                        Execução: {new Date(job.executionDate).toLocaleDateString('pt-BR')} às {new Date(job.executionDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {job.durationHours ? ` - Duração: ${job.durationHours}h` : ''}
                      </div>
                    )}
                  </div>

                  <div className="space-y-6 text-slate-300 leading-relaxed">
                    <div>
                      <h3 className="text-lg font-semibold text-white mb-2">Descrição da Vaga</h3>
                      <p className="whitespace-pre-wrap">{job.description}</p>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-white mb-2">Requisitos</h3>
                      <p className="whitespace-pre-wrap">{job.requirements}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-1 space-y-6">
            <h2 className="text-xl font-bold text-white">Candidaturas ({mainApplications.length})</h2>
            <div className="space-y-4">
              {mainApplications.length === 0 ? (
                <p className="text-slate-400 text-sm">Nenhum candidato até o momento.</p>
              ) : (
                mainApplications.map((app: any) => {
                  const approvedTx = job.transactions?.find(
                    (tx: any) => tx.applicationId === app.id && tx.status === 'APPROVED',
                  );
                  const canApprove =
                    job.status === 'PUBLISHED' &&
                    (app.status === 'APPLIED' || app.status === 'SCREENING');

                  return (
                    <Card key={app.id} className="bg-slate-900 border-slate-800">
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-md flex items-center justify-between gap-2 text-white">
                          <span className="flex items-center gap-2">
                            <UserCircle className="h-5 w-5 text-slate-400" />
                            {app.user?.name || 'Candidato'}
                          </span>
                          {app.user?.reviewCount > 0 && (
                            <span className="flex items-center text-xs text-amber-400 font-normal">
                              <Star className="h-3.5 w-3.5 mr-1 fill-amber-400" />
                              {Number(app.user.averageRating).toFixed(1)} ({app.user.reviewCount})
                            </span>
                          )}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-4">
                        <p className="text-sm text-slate-400 truncate">
                          Status: <span className="font-medium text-slate-300">{appStatusLabels[app.status] || app.status}</span>
                        </p>

                        {canApprove && (
                          <Button
                            onClick={() => approveMutation.mutate(app.id)}
                            disabled={approveMutation.isPending}
                            className="w-full bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 border border-emerald-500/30"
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
                              className="w-full bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 border border-indigo-500/30"
                            >
                              <Star className="mr-2 h-4 w-4" />
                              Avaliar Candidato
                            </Button>
                            {app.user?.account_id && (
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setReportedAccountId(app.user.account_id);
                                  setIsReportOpen(true);
                                }}
                                className="w-full bg-red-600/10 text-red-400 hover:bg-red-600/20 border-red-500/30 hover:text-red-300"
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
                                className="w-full bg-orange-600/10 text-orange-400 hover:bg-orange-600/20 border-orange-500/30 hover:text-orange-300"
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
                <h3 className="text-lg font-bold text-slate-300 mb-4">
                  Fila de Espera (Standby) ({standbyApplications.length})
                </h3>
                <div className="space-y-4">
                  {standbyApplications.map((app: any, index: number) => (
                    <Card key={app.id} className="bg-slate-900 border-slate-800">
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-md flex items-center justify-between text-white">
                          <div className="flex items-center gap-2">
                            <UserCircle className="h-5 w-5 text-slate-400" />
                            {app.user?.name || 'Candidato'}
                          </div>
                          <span className="text-sm text-slate-500 font-normal">#{index + 1} na fila</span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-4">
                        <p className="text-sm text-slate-400 truncate">
                          Status: <span className="font-medium text-amber-400/80">{appStatusLabels[app.status] || app.status}</span>
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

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
          preferenceId={checkoutData.preferenceId}
          checkoutUrl={checkoutData.checkoutUrl}
          publicKey={checkoutData.publicKey}
          sandbox={checkoutData.sandbox}
          onClose={() => setCheckoutData(null)}
        />
      )}
    </div>
  );
}
