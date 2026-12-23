import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { AvatarUpload } from '../../components/ui/AvatarUpload';
import { ActiveSessionsPanel } from '../../components/ActiveSessionsPanel';
import { QueryErrorState } from '@/components/QueryErrorState';
import { DetailSkeleton } from '@/components/Skeletons';
import { Label } from '@/components/ui/label';

export default function AdminSettings() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'global' | 'profile' | 'security'>('global');

  const [platformFeePercentage, setPlatformFeePercentage] = useState(10);
  const [minimumJobPriceCents, setMinimumJobPriceCents] = useState(5000);

  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const { data: globalSettings, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const response = await api.get('/admin/settings');
      return response.data;
    },
  });

  const { data: adminProfile } = useQuery({
    queryKey: ['admin-profile-me'],
    queryFn: async () => {
      const response = await api.get('/admin/me/profile');
      return response.data;
    },
  });

  useEffect(() => {
    if (globalSettings) {
      setPlatformFeePercentage(globalSettings.platformFeePercentage);
      setMinimumJobPriceCents(globalSettings.minimumJobPriceCents);
    }
  }, [globalSettings]);

  useEffect(() => {
    if (adminProfile) {
      setName(adminProfile.name || '');
      setAvatarUrl(adminProfile.avatarUrl || null);
    }
  }, [adminProfile]);

  useEffect(() => {
    if (isError) {
      toast.error('Falha ao carregar configurações');
    }
  }, [isError]);

  const globalMutation = useMutation({
    mutationFn: async () => {
      const response = await api.patch('/admin/settings', {
        platformFeePercentage,
        minimumJobPriceCents,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Configurações globais atualizadas com sucesso');
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: () => toast.error('Falha ao atualizar configurações globais'),
  });

  const profileMutation = useMutation({
    mutationFn: async () => {
      const response = await api.patch('/admin/me/profile', {
        name,
        avatarUrl,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Perfil atualizado com sucesso');
      queryClient.invalidateQueries({ queryKey: ['admin-profile-me'] });
    },
    onError: () => toast.error('Falha ao atualizar o perfil'),
  });

  if (isLoading) return <DetailSkeleton className="max-w-3xl" />;

  if (isError) {
    return (
      <QueryErrorState
        title="Erro ao carregar configurações"
        onRetry={() => refetch()}
        className="max-w-3xl"
      />
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-100">Configurações</h1>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'global' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          onClick={() => setActiveTab('global')}
        >
          Configurações Globais
        </button>
        <button
          type="button"
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'profile' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          onClick={() => setActiveTab('profile')}
        >
          Meu Perfil
        </button>
        <button
          type="button"
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'security' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          onClick={() => setActiveTab('security')}
        >
          Sessões Ativas
        </button>
      </div>

      {activeTab === 'global' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            globalMutation.mutate();
          }}
          className="space-y-6 rounded-xl border border-slate-800 bg-slate-900 p-6"
        >
          <div>
            <Label htmlFor="platform-fee" className="text-slate-300">Taxa da Plataforma (%)</Label>
            <input
              id="platform-fee"
              type="number"
              step="0.01"
              min="0"
              max="100"
              required
              className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              value={platformFeePercentage}
              onChange={(e) => setPlatformFeePercentage(Number(e.target.value))}
            />
          </div>
          <div>
            <Label htmlFor="min-job-price" className="text-slate-300">Preço Mínimo por Vaga (Centavos)</Label>
            <input
              id="min-job-price"
              type="number"
              min="0"
              step="1"
              required
              className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              value={minimumJobPriceCents}
              onChange={(e) => setMinimumJobPriceCents(Number(e.target.value))}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={globalMutation.isPending}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {globalMutation.isPending ? 'Salvando...' : 'Salvar Configurações Globais'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'profile' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            profileMutation.mutate();
          }}
          className="space-y-6 rounded-xl border border-slate-800 bg-slate-900 p-6"
        >
          <AvatarUpload defaultImage={avatarUrl} onImageCompressed={setAvatarUrl} />
          <div>
            <Label htmlFor="admin-name" className="text-slate-300">Nome</Label>
            <input
              id="admin-name"
              type="text"
              className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do Admin"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={profileMutation.isPending}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {profileMutation.isPending ? 'Salvando...' : 'Salvar Perfil'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'security' && <ActiveSessionsPanel />}
    </div>
  );
}
