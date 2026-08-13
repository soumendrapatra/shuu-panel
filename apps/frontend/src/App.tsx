/**
 * App.tsx — root component with routing and auth guards.
 */

import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import { Sidebar } from './components/Sidebar';
import { Spinner } from './components/UI';

// Pages
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ServersPage } from './pages/ServersPage';
import { ServerDetailPage } from './pages/ServerDetailPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminServersPage } from './pages/AdminServersPage';
import { AdminLogsPage, AdminSettingsPage } from './pages/AdminLogsPage';

// ─── Guards ──────────────────────────────────────────────────────────────────

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <Spinner size="lg" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

// ─── Shell (authenticated layout with sidebar) ────────────────────────────────

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <div className="app-shell">
        <Sidebar />
        <main className="main-content">
          {children}
        </main>
      </div>
    </RequireAuth>
  );
}

// ─── App ────────────────────────────────────────────────────────────────────

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={
        user ? <Navigate to="/dashboard" replace /> : <LoginPage />
      } />

      {/* Authenticated */}
      <Route path="/dashboard" element={
        <AppShell><DashboardPage /></AppShell>
      } />
      <Route path="/servers" element={
        <AppShell><ServersPage /></AppShell>
      } />
      <Route path="/servers/:id" element={
        <AppShell><ServerDetailPage /></AppShell>
      } />

      {/* Admin only */}
      <Route path="/admin/users" element={
        <AppShell><RequireAdmin><AdminUsersPage /></RequireAdmin></AppShell>
      } />
      <Route path="/admin/servers" element={
        <AppShell><RequireAdmin><AdminServersPage /></RequireAdmin></AppShell>
      } />
      <Route path="/admin/logs" element={
        <AppShell><RequireAdmin><AdminLogsPage /></RequireAdmin></AppShell>
      } />
      <Route path="/admin/settings" element={
        <AppShell><RequireAdmin><AdminSettingsPage /></RequireAdmin></AppShell>
      } />

      {/* Default redirect */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}
