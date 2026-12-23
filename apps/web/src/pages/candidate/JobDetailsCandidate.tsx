import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
import { ArrowLeft, MapPin, Briefcase, Calendar, CheckCircle, Star, Clock, AlertTriangle, Flag } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ReviewModal } from '@/components/ReviewModal';
import { ReportModal } from '@/components/ReportModal';
import { QueryErrorState } from '@/components/QueryErrorState';
import { DetailSkeleton } from '@/components/Skeletons';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { toast } from 'sonner';

interface JobApplicationRef {
  id: string;
  userId: string;
  status: string;
}

export default function JobDetailsCandidate() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const { user } = useAuth();

  const { data: job, isLoading, isError, refetch } = useQuery({
    queryKey: ['job-details-public', id],
    queryFn: async () => {
      const { data } = await api.get(`/jobs/${id}`);
      return data;
    },
    enabled: !!id && !!user,
  });

  const application =
    (job?.applications as JobApplicationRef[] | undefined)?.find(
      (app) => app.userId === user?.profileId,
    ) || null;
  const applied = Boolean(application);

  const { data: hasConflict } = useQuery({
    queryKey: ['job-conflict', id],
    queryFn: async () => {
      const { data } = await api.get(`/applications/conflicts/${id}`);
      return data as { hasConflict: boolean; message?: string };
    },
    enabled: Boolean(id && user && job && !applied && job.executionDate && job.durationHours),
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/applications`, { jobId: id });
      return data;
    },
    onSuccess: () => {
      toast.success('Candidatura enviada com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['job-details-public', id] });
      queryClient.invalidateQueries({ queryKey: ['my-applications'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Falha ao se candidatar. Você já pode estar cadastrado.'));
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 md:p-12">
        <DetailSkeleton className="mx-auto max-w-4xl" />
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

  const approvedCount =
    typeof job.approvedCount === 'number'
      ? job.approvedCount
      : ((job.applications as JobApplicationRef[] | undefined)?.filter((a) => a.status === 'APPROVED').length || 0);
  const canApply = job.status === 'PUBLISHED';
  const canReview =
    application?.status === 'APPROVED' &&
    (job.status === 'CLOSED_HIRED' || job.positionsAvailable > 1);

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-100 md:p-12">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => navigate('/jobs')} className="text-slate-400 hover:bg-slate-900 hover:text-white">
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsReportOpen(true)}
            className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
          >
            <Flag className="mr-2 h-4 w-4" /> Denunciar Vaga
          </Button>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50 p-8 shadow-2xl md:p-10">
          <div className="pointer-events-none absolute right-0 top-0 p-8 opacity-10">
            <Briefcase className="h-40 w-40 text-indigo-500" />
          </div>

          <div className="relative z-10">
            <h1 className="mb-2 text-4xl font-extrabold tracking-tight text-white">{job.title}</h1>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <p className="text-xl font-medium text-indigo-400">{job.company?.name || 'Empresa Confidencial'}</p>
              {job.company?.reviewCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-sm text-amber-400">
                  <Star className="mr-1 h-3.5 w-3.5 fill-amber-400" />
                  {Number(job.company.averageRating).toFixed(1)} ({job.company.reviewCount})
                </span>
              )}
            </div>

            <div className="mb-6 inline-block rounded-full border border-indigo-500/50 bg-indigo-500/20 px-4 py-1.5 text-sm font-semibold text-indigo-300">
              Vagas disponíveis: {Math.max(0, job.positionsAvailable - approvedCount)}
            </div>

            <div className="mb-8 flex flex-wrap gap-4 border-b border-slate-800 pb-8 text-slate-300">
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
              {job.paymentAmountCents > 0 && (
                <div className="flex items-center rounded-md bg-slate-950/50 px-3 py-1.5 font-bold text-emerald-400">
                  {formatCurrency(job.paymentAmountCents)}
                </div>
              )}
            </div>

            <div className="space-y-8 text-lg leading-relaxed text-slate-300">
              <div>
                <h3 className="mb-4 text-xl font-bold text-white">Sobre a Vaga</h3>
                <p className="whitespace-pre-wrap">{job.description}</p>
              </div>
              <div>
                <h3 className="mb-4 text-xl font-bold text-white">Requisitos</h3>
                <p className="whitespace-pre-wrap">{job.requirements}</p>
              </div>
            </div>

            <div className="mt-12 border-t border-slate-800 pt-8">
              {applied ? (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-400">
                    <CheckCircle className="mr-2 h-5 w-5" /> Candidatura enviada com sucesso!
                  </div>
                  {canReview && (
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full border-indigo-500 text-lg text-indigo-400 hover:bg-indigo-500 hover:text-white md:w-auto"
                      onClick={() => setIsReviewOpen(true)}
                    >
                      <Star className="mr-2 h-5 w-5" /> Avaliar Empresa
                    </Button>
                  )}
                </div>
              ) : !canApply ? (
                <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-4 text-center text-slate-300">
                  Esta vaga não está mais recebendo candidaturas.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {hasConflict?.hasConflict && (
                    <div className="flex items-start rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-400">
                      <AlertTriangle className="mr-3 mt-0.5 h-5 w-5 shrink-0" />
                      <div>
                        <strong>Atenção:</strong> {hasConflict.message || 'Você já possui um bico aprovado neste horário.'}
                        <br />
                        Você não poderá ser aprovado nesta vaga a menos que a outra seja cancelada.
                      </div>
                    </div>
                  )}
                  <Button
                    size="lg"
                    className="w-full bg-indigo-600 px-12 py-6 text-lg text-white shadow-[0_0_20px_rgba(79,70,229,0.4)] transition-all hover:bg-indigo-700 hover:shadow-[0_0_30px_rgba(79,70,229,0.6)] md:w-auto"
                    disabled={applyMutation.isPending || hasConflict?.hasConflict}
                    onClick={() => applyMutation.mutate()}
                  >
                    {applyMutation.isPending ? 'Enviando...' : 'Candidatar-se agora'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {isReviewOpen && application && (
        <ReviewModal applicationId={application.id} onClose={() => setIsReviewOpen(false)} />
      )}
      {isReportOpen && (
        <ReportModal
          reportedJobId={id!}
          defaultType="FAKE_JOB"
          allowedTypes={['FAKE_JOB', 'HARASSMENT', 'OTHER']}
          title="Denunciar Vaga"
          onClose={() => setIsReportOpen(false)}
        />
      )}
    </div>
  );
}
