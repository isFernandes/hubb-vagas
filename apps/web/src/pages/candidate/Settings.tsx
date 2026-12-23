import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AvatarUpload } from '@/components/ui/AvatarUpload';
import { ActiveSessionsPanel } from '@/components/ActiveSessionsPanel';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { QueryErrorState } from '@/components/QueryErrorState';
import { DetailSkeleton } from '@/components/Skeletons';
import { maskCpf } from '@/lib/formatters';

export default function CandidateSettings() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [cpf, setCpf] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate-profile-me'],
    queryFn: async () => {
      const { data } = await api.get('/users/me');
      return data;
    },
  });

  useEffect(() => {
    if (profile) {
      setName(profile.name || '');
      setBio(profile.bio || '');
      setCpf(maskCpf(profile.cpf));
      setAvatarUrl(profile.avatarUrl || null);
    }
  }, [profile]);

  const updateProfile = useMutation({
    mutationFn: (data: { name: string; bio: string; cpf?: string; avatarUrl: string | null }) =>
      api.patch('/users/me', data),
    onSuccess: () => {
      toast.success('Perfil atualizado com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['candidate-profile-me'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Erro ao atualizar perfil')),
  });

  const deleteAccount = useMutation({
    mutationFn: () => api.delete('/users/profile'),
    onSuccess: () => {
      toast.success('Solicitação de exclusão LGPD enviada. Sua conta foi desativada.');
      logout('/login');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Erro ao solicitar exclusão da conta.')),
  });

  const inputClass =
    'w-full rounded-lg border border-slate-700 bg-slate-950/60 p-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 text-slate-100 md:p-10">
      <h1 className="text-3xl font-bold">Configurações (Candidato)</h1>
      <div className="flex gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'profile'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
          onClick={() => setActiveTab('profile')}
        >
          Perfil
        </button>
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'security'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
          onClick={() => setActiveTab('security')}
        >
          Segurança & Sessões
        </button>
      </div>

      {activeTab === 'profile' && (
        isError ? (
          <QueryErrorState
            title="Erro ao carregar dados do perfil"
            onRetry={() => refetch()}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateProfile.mutate({
                name,
                bio,
                ...(cpf ? { cpf } : {}),
                avatarUrl,
              });
            }}
            className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-6"
          >
            {isLoading ? (
              <DetailSkeleton className="border-0 bg-transparent p-0" />
            ) : (
              <>
                <AvatarUpload defaultImage={avatarUrl} onImageCompressed={setAvatarUrl} />
                <div>
                  <Label htmlFor="candidate-name" className="mb-1 block text-slate-300">Nome</Label>
                  <input
                    id="candidate-name"
                    className={inputClass}
                    placeholder="Nome"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="candidate-cpf" className="mb-1 block text-slate-300">CPF</Label>
                  <input
                    id="candidate-cpf"
                    className={inputClass}
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={(e) => setCpf(maskCpf(e.target.value))}
                  />
                </div>
                <div>
                  <Label htmlFor="candidate-bio" className="mb-1 block text-slate-300">Bio</Label>
                  <textarea
                    id="candidate-bio"
                    className={`${inputClass} min-h-[100px]`}
                    placeholder="Conte um pouco sobre sua experiência..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={updateProfile.isPending}
                  className="bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  {updateProfile.isPending ? 'Salvando...' : 'Salvar Perfil'}
                </Button>
              </>
            )}
          </form>
        )
      )}

      {activeTab === 'security' && (
        <div className="space-y-6">
          <ChangePasswordForm idPrefix="candidate" />

          <ActiveSessionsPanel />

          <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-950/30 p-6">
            <h2 className="text-lg font-semibold text-rose-400">
              Zona de Perigo — Excluir Conta (LGPD)
            </h2>
            <p className="text-sm text-slate-300">
              Ao solicitar a exclusão, seus dados pessoais serão anonimizados permanentemente e todas as suas sessões serão encerradas.
            </p>
            {!confirmDeleteOpen ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setConfirmDeleteOpen(true)}
                className="bg-rose-600 text-white hover:bg-rose-700"
              >
                Excluir Minha Conta
              </Button>
            ) : (
              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteAccount.isPending}
                  onClick={() => deleteAccount.mutate()}
                  className="bg-rose-700 text-white hover:bg-rose-800"
                >
                  {deleteAccount.isPending ? 'Processando...' : 'Confirmar Exclusão Permanente'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="text-slate-300"
                >
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
