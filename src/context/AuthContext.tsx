/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BAYX Health Monitor - Authentication & Role Context
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types/auth';
import { API_BASE } from '../services/apiService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (password: string) => Promise<void>;
  switchUserRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  availableUsers: User[];
}

const DEMO_USERS: User[] = [
  {
    id: 'usr-1',
    name: 'Dra. Sofia Romero',
    email: 'sofia.romero@bayx-demo.health',
    role: 'Médico',
    institution: 'Hospital Demo / BAYX Health Unit',
    avatarUrl: '',
  },
  {
    id: 'usr-2',
    name: 'Lic. Camila Torres',
    email: 'camila.torres@bayx-demo.health',
    role: 'Cuidador',
    institution: 'Unidad de Cuidado Biométrico BAYX',
    avatarUrl: '',
  },
  {
    id: 'usr-3',
    name: 'Ing. Mateo Álvarez',
    email: 'mateo.alvarez@bayx-demo.health',
    role: 'Ingeniero IoT',
    institution: 'Laboratorio de Hardware y Sensores ESP32',
    avatarUrl: '',
  },
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => import.meta.env.DEV ? DEMO_USERS[0] : null);
  const [isLoading, setIsLoading] = useState(!import.meta.env.DEV);

  useEffect(() => {
    if (import.meta.env.DEV) return;

    void fetch(`${API_BASE}/api/auth/session`)
      .then(async (response) => {
        if (response.status === 401) return;
        if (!response.ok) throw new Error(`No se pudo verificar la sesión (HTTP ${response.status}).`);
        const data = await response.json() as { user: User };
        setUser(data.user);
      })
      .catch((error: unknown) => {
        console.error('Error al verificar la sesión privada:', error);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (password: string) => {
    if (import.meta.env.DEV) {
      setUser(DEMO_USERS[0]);
      return;
    }
    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await response.json() as { user?: User; error?: string };
    if (!response.ok || !data.user) {
      throw new Error(data.error || `No se pudo iniciar sesión (HTTP ${response.status}).`);
    }
    setUser(data.user);
  };

  const switchUserRole = (newRole: UserRole) => {
    const matched = DEMO_USERS.find((u) => u.role === newRole);
    if (matched) {
      setUser(matched);
    } else if (user) {
      setUser({ ...user, role: newRole });
    }
  };

  const logout = async () => {
    if (!import.meta.env.DEV) {
      const response = await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST' });
      if (!response.ok) throw new Error(`No se pudo cerrar la sesión (HTTP ${response.status}).`);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        switchUserRole,
        logout,
        availableUsers: DEMO_USERS,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
