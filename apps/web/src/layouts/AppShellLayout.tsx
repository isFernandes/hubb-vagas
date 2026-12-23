import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ShellNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Decide se o item está ativo para o pathname atual. */
  isActive: (pathname: string) => boolean;
}

interface AppShellLayoutProps {
  /** Nome exibido no cabeçalho da sidebar e no header mobile. */
  brand: string;
  /** Texto antes do e-mail do usuário (ex.: "Olá,"). */
  identityLabel: string;
  navItems: ShellNavItem[];
  /** Conteúdo extra após os itens de navegação. Recebe `closeMobile`. */
  renderExtraNav?: (closeMobile: () => void) => ReactNode;
  /** Classes extras do <main> (ex.: padding padrão das páginas). */
  mainClassName?: string;
}

export function AppShellLayout({
  brand,
  identityLabel,
  navItems,
  renderExtraNav,
  mainClassName,
}: AppShellLayoutProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMobile = () => setMobileOpen(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100">
      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-slate-900 flex items-center justify-between px-4 border-b border-slate-800">
        <span className="font-bold text-lg text-indigo-400">{brand}</span>
        <button
          type="button"
          aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
          className="p-2 rounded hover:bg-slate-800"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={closeMobile}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transform transition-transform md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-6 text-2xl font-bold border-b border-slate-800 text-indigo-400">
          {brand}
        </div>
        <div className="p-4 text-sm text-slate-400 border-b border-slate-800 truncate">
          {identityLabel}
          <br />
          <span className="font-semibold text-slate-200">{user?.email}</span>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto" aria-label="Navegação principal">
          {navItems.map(({ to, label, icon: Icon, isActive }) => (
            <Link
              key={to}
              to={to}
              onClick={closeMobile}
              aria-current={isActive(location.pathname) ? 'page' : undefined}
              className={`flex items-center px-4 py-3 rounded-lg transition-colors ${
                isActive(location.pathname)
                  ? 'bg-indigo-600/20 text-indigo-400'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Icon className="mr-3 h-5 w-5" /> {label}
            </Link>
          ))}
          {renderExtraNav?.(closeMobile)}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <Button
            variant="ghost"
            onClick={() => logout('/login')}
            className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-400/10"
          >
            <LogOut className="mr-3 h-5 w-5" /> Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={cn('flex-1 overflow-auto bg-slate-950 pt-14 md:pt-0', mainClassName)}>
        <Outlet />
      </main>
    </div>
  );
}
