import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Navigate } from 'react-router-dom';
import { Routes } from '@nestjs/observe-browser/react-router';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import NotFound from './pages/NotFound';

import { AdminLayout } from './layouts/AdminLayout';
import { CandidateLayout } from './layouts/CandidateLayout';
import { CompanyLayout } from './layouts/CompanyLayout';
import { AdminRouteGuard } from './guards/AdminRouteGuard';
import { Toaster } from '@/components/ui/sonner';

const Dashboard = lazy(() => import('./pages/company/Dashboard'));
const NewJob = lazy(() => import('./pages/company/NewJob'));
const JobDetails = lazy(() => import('./pages/company/JobDetails'));
const CompanySettings = lazy(() => import('./pages/company/Settings'));

const JobsList = lazy(() => import('./pages/candidate/JobsList'));
const JobDetailsCandidate = lazy(() => import('./pages/candidate/JobDetailsCandidate'));
const CandidateSettings = lazy(() => import('./pages/candidate/Settings'));
const MyApplications = lazy(() => import('./pages/candidate/MyApplications'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminModeration = lazy(() => import('./pages/admin/Moderation'));
const AdminDisputes = lazy(() => import('./pages/admin/Disputes'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

const queryClient = new QueryClient();

function PrivateRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (allowedRoles && user && !allowedRoles.includes(String(user.role).toUpperCase())) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

const PageLoader = () => (
  <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
    Carregando...
  </div>
);

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Rotas Candidato */}
        <Route element={<PrivateRoute allowedRoles={['USER']}><CandidateLayout /></PrivateRoute>}>
          <Route path="/jobs" element={<JobsList />} />
          <Route path="/jobs/:id" element={<JobDetailsCandidate />} />
          <Route path="/my-applications" element={<MyApplications />} />
          <Route path="/settings" element={<CandidateSettings />} />
        </Route>

        {/* Rotas Empresa */}
        <Route element={<PrivateRoute allowedRoles={['COMPANY']}><CompanyLayout /></PrivateRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/dashboard/jobs/new" element={<NewJob />} />
          <Route path="/dashboard/jobs/:id" element={<JobDetails />} />
          <Route path="/dashboard/settings" element={<CompanySettings />} />
        </Route>

        {/* Rotas Admin */}
        <Route path="/admin" element={<AdminRouteGuard><AdminLayout /></AdminRouteGuard>}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="moderation" element={<AdminModeration />} />
          <Route path="disputes" element={<AdminDisputes />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
      <Toaster theme="dark" position="bottom-right" />
    </QueryClientProvider>
  );
}

export default App;
