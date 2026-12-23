import { LayoutDashboard, Users, ShieldAlert, Scale, Settings } from 'lucide-react';
import { AppShellLayout, type ShellNavItem } from './AppShellLayout';

const navItems: ShellNavItem[] = [
  { to: '/admin', label: 'Painel', icon: LayoutDashboard, isActive: (p) => p === '/admin' },
  {
    to: '/admin/users',
    label: 'Usuários',
    icon: Users,
    isActive: (p) => p.startsWith('/admin/users'),
  },
  {
    to: '/admin/moderation',
    label: 'Moderação',
    icon: ShieldAlert,
    isActive: (p) => p.startsWith('/admin/moderation'),
  },
  {
    to: '/admin/disputes',
    label: 'Disputas',
    icon: Scale,
    isActive: (p) => p.startsWith('/admin/disputes'),
  },
  {
    to: '/admin/settings',
    label: 'Configurações',
    icon: Settings,
    isActive: (p) => p.startsWith('/admin/settings'),
  },
];

export const AdminLayout = () => (
  <AppShellLayout
    brand="Admin Hubb"
    identityLabel="Administrador:"
    navItems={navItems}
    mainClassName="p-4 md:p-8 pt-20 md:pt-8"
  />
);
