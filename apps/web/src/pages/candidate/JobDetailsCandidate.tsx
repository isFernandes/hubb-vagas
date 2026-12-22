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
import { toast } from 'sonner';

export default function JobDetailsCandidate() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const { user } = useAuth();

  const { data: job, isLoading } = useQuery({
    queryKey: ['job-details-public', id],
    queryFn: async () => {
      const { data } = await api.get(`/jobs/${id}`);
      return data;
    },
    enabled: !!id && !!user,
  });

  const application = job?.applications?.find((app: any) => app.userId === user?.profileId) || null;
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

  if (isLoading) return <div className="min-h-screen bg-slate-950 p-12 text-slate-400">Carregando detalhes da vaga...</div>;
  if (!job) return <div className="min-h-screen bg-slate-950 p-12 text-slate-400">Vaga não encontrada.</div>;

  const approvedCount =
    typeof job.approvedCount === 'number'
      ? job.approvedCount
      : (job.applications?.filter((a: any) => a.status === 'APPROVED').length || 0);
  const canApply = job.status === 'PUBLISHED';
  const canReview =
    application?.status === 'APPROVED' &&
    (job.status === 'CLOSED_HIRED' || job.positionsAvailable > 1);

  return (
    <div className="min-h-screen bg-slate-950 p-6 md:p-12 text-slate-100">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Button variant="ghost" onClick={() => navigate('/jobs')} className="text-slate-400 hover:text-white hover:bg-slate-900">
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsReportOpen(true)}
            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
          >
            <Flag className="mr-2 h-4 w-4" /> Denunciar Vaga
          </Button>
        </div>

        <div className="bg-slate-900/50 p-8 md:p-10 rounded-2xl border border-slate-800 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <Briefcase className="h-40 w-40 text-indigo-500" />
          </div>

          <div className="relative z-10">
            <h1 className="text-4xl font-extrabold tracking-tight text-white mb-2">{job.title}</h1>
            <div className="flex items-center gap-3 mb-6 flex-wrap">
              <p className="text-xl text-indigo-400 font-medium">{job.company?.name || 'Empresa Confidencial'}</p>
              {job.company?.reviewCount > 0 && (
                <span className="inline-flex items-center text-sm text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full">
                  <Star className="h-3.5 w-3.5 mr-1 fill-amber-400" />
                  {Number(job.company.averageRating).toFixed(1)} ({job.company.reviewCount})
                </span>
              )}
            </div>

            <div className="mb-6 inline-block bg-indigo-500/20 border border-indigo-500/50 text-indigo-300 px-4 py-1.5 rounded-full font-semibold text-sm">
              Vagas disponíveis: {Math.max(0, job.positionsAvailable - approvedCount)}
            </div>

            <div className="flex flex-wrap gap-4 text-slate-300 mb-8 pb-8 border-b border-slate-800">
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
              {job.paymentAmountCents > 0 && (
                <div className="flex items-center bg-slate-950/50 px-3 py-1.5 rounded-md font-bold text-emerald-400">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(job.paymentAmountCents / 100)}
                </div>
              )}
            </div>

            <div className="space-y-8 text-slate-300 leading-relaxed text-lg">
              <div>
                <h3 className="text-xl font-bold text-white mb-4">Sobre a Vaga</h3>
                <p className="whitespace-pre-wrap">{job.description}</p>
              </div>
              <div>
                <h3 className="text-xl font-bold text-white mb-4">Requisitos</h3>
                <p className="whitespace-pre-wrap">{job.requirements}</p>
              </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-800">
              {applied ? (
                <div className="flex flex-col gap-4">
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center justify-center text-emerald-400">
                    <CheckCircle className="mr-2 h-5 w-5" /> Candidatura enviada com sucesso!
                  </div>
                  {canReview && (
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full md:w-auto text-lg border-indigo-500 text-indigo-400 hover:bg-indigo-500 hover:text-white"
                      onClick={() => setIsReviewOpen(true)}
                    >
                      <Star className="mr-2 h-5 w-5" /> Avaliar Empresa
                    </Button>
                  )}
                </div>
              ) : !canApply ? (
                <div className="p-4 bg-slate-800/60 border border-slate-700 rounded-lg text-slate-300 text-center">
                  Esta vaga não está mais recebendo candidaturas.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {hasConflict?.hasConflict && (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-start text-rose-400 text-sm">
                      <AlertTriangle className="mr-3 h-5 w-5 shrink-0 mt-0.5" />
                      <div>
                        <strong>Atenção:</strong> {hasConflict.message || 'Você já possui um bico aprovado neste horário.'}
                        <br />
                        Você não poderá ser aprovado nesta vaga a menos que a outra seja cancelada.
                      </div>
                    </div>
                  )}
                  <Button
                    size="lg"
                    className="w-full md:w-auto text-lg px-12 py-6 bg-indigo-600 hover:bg-indigo-700 text-white shadow-[0_0_20px_rgba(79,70,229,0.4)] transition-all hover:shadow-[0_0_30px_rgba(79,70,229,0.6)]"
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
