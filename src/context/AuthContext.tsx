import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { api, setAuthToken } from '../lib/api';
import type { User, UserPreferences } from '../types/domain';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  startGuestWorkspace: () => Promise<void>;
  logout: () => void;
  updatePreferences: (patch: Partial<UserPreferences> & { name?: string }) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const { setTheme } = useTheme();

  const applySession = useCallback(
    (token: string, nextUser: User) => {
      setAuthToken(token);
      setUser(nextUser);
      setTheme(nextUser.preferences.theme);
    },
    [setTheme],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.auth.login({ email, password });
      applySession(res.token, res.user);
    },
    [applySession],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.auth.register({ name, email, password });
      applySession(res.token, res.user);
    },
    [applySession],
  );

  const startGuestWorkspace = useCallback(async () => {
    const res = await api.auth.guest();
    applySession(res.token, res.user);
  }, [applySession]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences> & { name?: string }) => {
      const res = await api.auth.updatePreferences(patch);
      setUser(res.user);
      if (patch.theme) setTheme(patch.theme);
      return res.user;
    },
    [setTheme],
  );

  return (
    <AuthContext.Provider
      value={{ user, login, register, startGuestWorkspace, logout, updatePreferences }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
