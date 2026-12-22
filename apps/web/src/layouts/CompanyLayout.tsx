import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Briefcase, Settings, LogOut, PlusCircle, Shield, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const CompanyLayout = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isExactActive = (path: string) => location.pathname === path;
  const isJobsActive =
    location.pathname === '/dashboard' ||
    (location.pathname.startsWith('/dashboard/jobs/') &&
      location.pathname !== '/dashboard/jobs/new');

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100">
      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-slate-900 flex items-center justify-between px-4 border-b border-slate-800">
        <span className="font-bold text-lg text-indigo-400">Hubb Empresas</span>
        <button
          type="button"
          aria-label="Abrir menu"
          onClick={() => setMobileOpen((o) => !o)}
          className="p-2 rounded hover:bg-slate-800"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transform transition-transform md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-6 text-2xl font-bold border-b border-slate-800 text-indigo-400">
          Hubb Empresas
        </div>
        <div className="p-4 text-sm text-slate-400 border-b border-slate-800 truncate">
          Empresa:<br />
          <span className="font-semibold text-slate-200">{user?.email}</span>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <Link
            to="/dashboard"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center px-4 py-3 rounded-lg transition-colors ${
              isJobsActive ? 'bg-indigo-600/20 text-indigo-400' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Briefcase className="mr-3 h-5 w-5" /> Minhas Vagas
          </Link>
          <Link
            to="/dashboard/jobs/new"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center px-4 py-3 rounded-lg transition-colors ${
              isExactActive('/dashboard/jobs/new') ? 'bg-indigo-600/20 text-indigo-400' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <PlusCircle className="mr-3 h-5 w-5" /> Nova Vaga
          </Link>
          <Link
            to="/dashboard/settings"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center px-4 py-3 rounded-lg transition-colors ${
              isExactActive('/dashboard/settings') ? 'bg-indigo-600/20 text-indigo-400' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Settings className="mr-3 h-5 w-5" /> Perfil da Empresa
          </Link>

          {String(user?.role || '').toUpperCase() === 'ADMIN' && (
            <div className="pt-6 mt-6 border-t border-slate-800">
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center px-4 py-3 rounded-lg text-amber-400 hover:bg-amber-400/10 transition-colors"
              >
                <Shield className="mr-3 h-5 w-5" /> Painel Admin
              </Link>
            </div>
          )}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <Button variant="ghost" onClick={() => logout('/login')} className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-400/10">
            <LogOut className="mr-3 h-5 w-5" /> Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto bg-slate-950 pt-14 md:pt-0">
        <Outlet />
      </main>
    </div>
  );
};
