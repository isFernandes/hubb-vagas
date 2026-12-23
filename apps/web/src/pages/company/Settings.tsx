import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AvatarUpload } from '@/components/ui/AvatarUpload';
import { ActiveSessionsPanel } from '@/components/ActiveSessionsPanel';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { QueryErrorState } from '@/components/QueryErrorState';
import { DetailSkeleton } from '@/components/Skeletons';
import { maskCnpj } from '@/lib/formatters';

export default function CompanySettings() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const { data: profile, isLoading, isError, refetch } = useQuery({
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
      setCnpj(maskCnpj(profile.cnpj));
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

  const inputClass =
    'w-full rounded-lg border border-slate-700 bg-slate-950/60 p-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 text-slate-100 md:p-10">
      <h1 className="text-3xl font-bold">Configurações (Empresa)</h1>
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
            title="Erro ao carregar perfil da empresa"
            onRetry={() => refetch()}
          />
        ) : (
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
            className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-6"
          >
            {isLoading ? (
              <DetailSkeleton className="border-0 bg-transparent p-0" />
            ) : (
              <>
                <AvatarUpload defaultImage={avatarUrl} onImageCompressed={setAvatarUrl} />
                <div>
                  <Label htmlFor="company-name" className="mb-1 block text-slate-300">Nome da Empresa</Label>
                  <input
                    id="company-name"
                    className={inputClass}
                    placeholder="Nome da Empresa"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="company-cnpj" className="mb-1 block text-slate-300">CNPJ</Label>
                  <input
                    id="company-cnpj"
                    className={inputClass}
                    placeholder="00.000.000/0000-00"
                    value={cnpj}
                    onChange={(e) => setCnpj(maskCnpj(e.target.value))}
                  />
                </div>
                <div>
                  <Label htmlFor="company-contact" className="mb-1 block text-slate-300">Contato</Label>
                  <input
                    id="company-contact"
                    className={inputClass}
                    placeholder="E-mail ou Telefone"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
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
          <ChangePasswordForm idPrefix="company" />
          <ActiveSessionsPanel />
        </div>
      )}
    </div>
  );
}
