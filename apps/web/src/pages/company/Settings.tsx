import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AvatarUpload } from '@/components/ui/AvatarUpload';
import { ActiveSessionsPanel } from '@/components/ActiveSessionsPanel';
import { Button } from '@/components/ui/button';

export default function CompanySettings() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { data: profile, isLoading } = useQuery({
    queryKey: ['company-profile-me'],
    queryFn: async () => {
      const { data } = await api.get('/companies/me');
      return data;
    },
  });

  useEffect(() => {
    if (profile) {
      setName(profile.name || '');
      setContact(profile.contact || '');
      setCnpj(profile.cnpj || '');
      setAvatarUrl(profile.avatarUrl || null);
    }
  }, [profile]);

  const updateProfile = useMutation({
    mutationFn: (data: { name: string; contact: string; cnpj?: string; avatarUrl: string | null }) =>
      api.patch('/companies/me', data),
    onSuccess: () => {
      toast.success('Perfil atualizado com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['company-profile-me'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Erro ao atualizar perfil')),
  });

  const updatePassword = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      api.patch('/accounts/me/password', data),
    onSuccess: () => {
      toast.success('Senha atualizada com sucesso!');
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, 'Erro ao atualizar senha. Verifique sua senha atual.')),
  });

  const inputClass =
    'w-full p-2.5 rounded-lg bg-slate-950/60 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="max-w-4xl mx-auto p-6 md:p-10 text-slate-100 space-y-6">
      <h1 className="text-3xl font-bold">Configurações (Empresa)</h1>
      <div className="flex gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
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
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProfile.mutate({
              name,
              contact,
              ...(cnpj ? { cnpj } : {}),
              avatarUrl,
            });
          }}
          className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col gap-4"
        >
          {isLoading ? (
            <p className="text-slate-400 text-sm">Carregando dados da empresa...</p>
          ) : (
            <>
              <AvatarUpload defaultImage={avatarUrl} onImageCompressed={setAvatarUrl} />
              <div>
                <label className="block text-sm text-slate-300 mb-1">Nome da Empresa</label>
                <input
                  className={inputClass}
                  placeholder="Nome da Empresa"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm text-slate-300 mb-1">CNPJ</label>
                <input
                  className={inputClass}
                  placeholder="CNPJ"
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm text-slate-300 mb-1">Contato</label>
                <input
                  className={inputClass}
                  placeholder="E-mail ou Telefone"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                disabled={updateProfile.isPending}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {updateProfile.isPending ? 'Salvando...' : 'Salvar Perfil'}
              </Button>
            </>
          )}
        </form>
      )}

      {activeTab === 'security' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updatePassword.mutate({ currentPassword, newPassword });
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col gap-4"
          >
            <h2 className="text-lg font-semibold">Alterar Senha</h2>
            <input
              className={inputClass}
              type="password"
              required
              placeholder="Senha Atual"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <input
              className={inputClass}
              type="password"
              required
              minLength={6}
              placeholder="Nova Senha"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button
              type="submit"
              disabled={updatePassword.isPending}
              className="bg-indigo-600 hover:bg-indigo-700 text-white w-full sm:w-auto"
            >
              {updatePassword.isPending ? 'Atualizando...' : 'Atualizar Senha'}
            </Button>
          </form>

          <ActiveSessionsPanel />
        </div>
      )}
    </div>
  );
}
