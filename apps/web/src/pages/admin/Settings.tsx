import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { AvatarUpload } from '../../components/ui/AvatarUpload';
import { ActiveSessionsPanel } from '../../components/ActiveSessionsPanel';

export default function AdminSettings() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'global' | 'profile' | 'security'>('global');

  const [platformFeePercentage, setPlatformFeePercentage] = useState(10);
  const [minimumJobPriceCents, setMinimumJobPriceCents] = useState(5000);

  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const { data: globalSettings, isLoading, isError } = useQuery({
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

  if (isLoading) return <div className="text-gray-500">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-800">Configurações</h1>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`px-4 py-2 rounded ${activeTab === 'global' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          onClick={() => setActiveTab('global')}
        >
          Configurações Globais
        </button>
        <button
          type="button"
          className={`px-4 py-2 rounded ${activeTab === 'profile' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          onClick={() => setActiveTab('profile')}
        >
          Meu Perfil
        </button>
        <button
          type="button"
          className={`px-4 py-2 rounded ${activeTab === 'security' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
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
          className="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-6"
        >
          <div>
            <label className="block text-sm font-medium text-gray-700">Taxa da Plataforma (%)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              required
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900"
              value={platformFeePercentage}
              onChange={(e) => setPlatformFeePercentage(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Preço Mínimo por Vaga (Centavos)</label>
            <input
              type="number"
              min="0"
              step="1"
              required
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900"
              value={minimumJobPriceCents}
              onChange={(e) => setMinimumJobPriceCents(Number(e.target.value))}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={globalMutation.isPending}
              className="py-2 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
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
          className="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-6"
        >
          <AvatarUpload defaultImage={avatarUrl} onImageCompressed={setAvatarUrl} />
          <div>
            <label className="block text-sm font-medium text-gray-700">Nome</label>
            <input
              type="text"
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do Admin"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={profileMutation.isPending}
              className="py-2 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
            >
              {profileMutation.isPending ? 'Salvando...' : 'Salvar Perfil'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'security' && <ActiveSessionsPanel light />}
    </div>
  );
}
