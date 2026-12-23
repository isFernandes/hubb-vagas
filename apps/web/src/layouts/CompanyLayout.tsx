import { Briefcase, Settings, PlusCircle } from 'lucide-react';
import { AppShellLayout, type ShellNavItem } from './AppShellLayout';

const navItems: ShellNavItem[] = [
  {
    to: '/dashboard',
    label: 'Minhas Vagas',
    icon: Briefcase,
    isActive: (p) =>
      p === '/dashboard' || (p.startsWith('/dashboard/jobs/') && p !== '/dashboard/jobs/new'),
  },
  {
    to: '/dashboard/jobs/new',
    label: 'Nova Vaga',
    icon: PlusCircle,
    isActive: (p) => p === '/dashboard/jobs/new',
  },
  {
    to: '/dashboard/settings',
    label: 'Perfil da Empresa',
    icon: Settings,
    isActive: (p) => p === '/dashboard/settings',
  },
];

export const CompanyLayout = () => (
  <AppShellLayout brand="Hubb Empresas" identityLabel="Empresa:" navItems={navItems} />
);
