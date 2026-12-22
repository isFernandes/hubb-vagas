import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LogOut, Menu, X, LayoutDashboard, Users, ShieldAlert, Scale, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';

const navItems = [
  { to: '/admin', label: 'Painel', icon: LayoutDashboard, exact: true },
  { to: '/admin/users', label: 'Usuários', icon: Users },
  { to: '/admin/moderation', label: 'Moderação', icon: ShieldAlert },
  { to: '/admin/disputes', label: 'Disputas', icon: Scale },
  { to: '/admin/settings', label: 'Configurações', icon: Settings },
];

export const AdminLayout = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string, exact?: boolean) =>
    exact ? location.pathname === path : location.pathname.startsWith(path);

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-gray-900 text-white flex items-center justify-between px-4 border-b border-gray-800">
        <span className="font-bold text-lg">Admin Hubb</span>
        <button
          type="button"
          aria-label="Abrir menu"
          onClick={() => setMobileOpen((o) => !o)}
          className="p-2 rounded hover:bg-gray-800"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-gray-900 text-white flex flex-col transform transition-transform md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 text-xl font-bold border-b border-gray-800">
          Admin Hubb
        </div>
        <div className="p-4 text-xs text-gray-400 border-b border-gray-800 truncate">
          {user?.email}
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon, exact }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center px-4 py-2 rounded transition-colors ${
                isActive(to, exact)
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-800/60 hover:bg-gray-700 text-gray-200'
              }`}
            >
              <Icon className="mr-3 h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-800">
          <Button
            variant="ghost"
            onClick={() => logout('/login')}
            className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10"
          >
            <LogOut className="mr-3 h-4 w-4" /> Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-4 md:p-8 pt-20 md:pt-8">
        <Outlet />
      </main>
    </div>
  );
};
