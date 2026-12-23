import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/error';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

interface Props {
  idPrefix: string;
}

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-950/60 p-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function ChangePasswordForm({ idPrefix }: Props) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const updatePassword = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      api.patch('/accounts/me/password', data),
    onSuccess: () => {
      toast.success('Senha atualizada com sucesso!');
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) =>
      toast.error(
        getApiErrorMessage(err, 'Erro ao atualizar senha. Verifique sua senha atual.'),
      ),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        updatePassword.mutate({ currentPassword, newPassword });
      }}
      className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-6"
    >
      <h2 className="text-lg font-semibold">Alterar Senha</h2>
      <div>
        <Label htmlFor={`${idPrefix}-current-password`} className="mb-1 block text-slate-300">
          Senha Atual
        </Label>
        <input
          id={`${idPrefix}-current-password`}
          className={inputClass}
          type="password"
          required
          placeholder="Senha Atual"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-new-password`} className="mb-1 block text-slate-300">
          Nova Senha
        </Label>
        <input
          id={`${idPrefix}-new-password`}
          className={inputClass}
          type="password"
          required
          minLength={8}
          placeholder="Nova Senha (mínimo 8 caracteres)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        disabled={updatePassword.isPending}
        className="w-full bg-indigo-600 text-white hover:bg-indigo-700 sm:w-auto"
      >
        {updatePassword.isPending ? 'Atualizando...' : 'Atualizar Senha'}
      </Button>
    </form>
  );
}
