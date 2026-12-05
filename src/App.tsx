/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BAYX Health Monitor - Root Application Component
 */

import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { HealthDataProvider } from './context/HealthDataContext';
import { Navbar, NavTab } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { LiveCameraView } from './components/LiveCameraView';
import { TaskManager } from './components/TaskManager';
import { HistoryAnalytics } from './components/HistoryAnalytics';
import { HardwareApiGuide } from './components/HardwareApiGuide';
import { AlertsCenter } from './components/AlertsCenter';
import { useAuth } from './context/AuthContext';

function MainLayout() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#07090e] text-slate-900 dark:text-slate-100 transition-colors flex flex-col font-sans">
      <Navbar activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
        {activeTab === 'camera' && <LiveCameraView />}
        {activeTab === 'tasks' && <TaskManager />}
        {activeTab === 'history' && <HistoryAnalytics />}
        {activeTab === 'hardware' && <HardwareApiGuide />}
        {activeTab === 'alerts' && <AlertsCenter />}
      </main>
    </div>
  );
}

function AppContent() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isLoading) {
    return <div className="min-h-screen bg-slate-50 dark:bg-[#07090e]" />;
  }

  if (!isAuthenticated) {
    const handleSubmit = async (event: React.FormEvent) => {
      event.preventDefault();
      setLoginError('');
      setIsSubmitting(true);
      try {
        await login(password);
        setPassword('');
      } catch (error) {
        setLoginError(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
      } finally {
        setIsSubmitting(false);
      }
    };

    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#07090e] p-4">
        <form onSubmit={handleSubmit} className="w-full max-w-sm p-6 bg-white dark:bg-[#0e131f] border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">BAYX Health Monitor</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Ingresa la contraseña privada para acceder al monitor.</p>
          <label htmlFor="app-password" className="block mt-5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Contraseña
          </label>
          <input
            id="app-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
          {loginError && <p role="alert" className="mt-3 text-sm text-rose-600">{loginError}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 w-full px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg"
          >
            {isSubmitting ? 'Verificando…' : 'Iniciar sesión'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <HealthDataProvider>
      <MainLayout />
    </HealthDataProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
