import { Briefcase, User as UserIcon, Building2, ClipboardList } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AppShellLayout, type ShellNavItem } from './AppShellLayout';

const navItems: ShellNavItem[] = [
  {
    to: '/jobs',
    label: 'Vagas',
    icon: Briefcase,
    isActive: (p) => p === '/jobs' || p.startsWith('/jobs/'),
  },
  {
    to: '/my-applications',
    label: 'Minhas Candidaturas',
    icon: ClipboardList,
    isActive: (p) => p === '/my-applications' || p.startsWith('/my-applications/'),
  },
  {
    to: '/settings',
    label: 'Meu Perfil',
    icon: UserIcon,
    isActive: (p) => p === '/settings' || p.startsWith('/settings/'),
  },
];

export const CandidateLayout = () => {
  const { logout } = useAuth();

  return (
    <AppShellLayout
      brand="Hubb Vagas"
      identityLabel="Olá,"
      navItems={navItems}
      renderExtraNav={() => (
        <div className="pt-6 mt-6 border-t border-slate-800">
          <p className="px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Para Empresas
          </p>
          <button
            type="button"
            onClick={() => logout('/register')}
            className="w-full flex items-center px-4 py-3 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition-colors"
            title="Sair e criar conta de empresa"
          >
            <Building2 className="mr-3 h-5 w-5" /> Cadastrar Empresa
          </button>
        </div>
      )}
    />
  );
};
