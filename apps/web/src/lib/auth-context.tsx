'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { ApiError, apiFetch } from './api';

export interface SocietySummary {
  id: string;
  name: string;
  address: string;
  city: string;
  guardPhone: string | null;
  emergencyPhone: string | null;
}

export interface FlatMapping {
  id: string;
  flatId: string;
  residentType: string;
  committeeRole: string | null;
  isPrimary: boolean;
  flat: {
    id: string;
    flatNumber: string;
    societyId: string;
    unitType: string;
    floor: number;
    areaSqFt: number;
    wing: { id: string; name: string };
    society: SocietySummary;
  };
}

export interface AuthUser {
  id: string;
  phone: string;
  name: string;
  role: 'SUPER_ADMIN' | 'COMMITTEE_ADMIN' | 'RESIDENT' | 'SECURITY_GUARD';
  profileCompletion: number;
  flatMappings: FlatMapping[];
}

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  activeFlatId: string | null;
  activeMapping: FlatMapping | null;
  societyId: string | null;
  defaultSociety: SocietySummary | null;
  loading: boolean;
  loginWithOtp: (phone: string, otp: string) => Promise<void>;
  requestOtp: (phone: string) => Promise<string | undefined>;
  switchFlat: (flatId: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'navjivan_erp_token';
const SESSION_KEY = 'navjivan_erp_session';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeFlatId, setActiveFlatId] = useState<string | null>(null);
  const [defaultSociety, setDefaultSociety] = useState<SocietySummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async (authToken: string) => {
    const res = await apiFetch<{
      activeFlatId: string | null;
      defaultSociety?: SocietySummary | null;
      user: AuthUser;
    }>('/api/auth/me', { token: authToken });
    setUser(res.user);
    setDefaultSociety(res.defaultSociety ?? null);
    const resolvedFlatId =
      res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null;
    setActiveFlatId(resolvedFlatId);
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          user: res.user,
          defaultSociety: res.defaultSociety ?? null,
          activeFlatId: resolvedFlatId,
        }),
      );
    }
  }, []);

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
    if (!saved) {
      setLoading(false);
      return;
    }
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem(SESSION_KEY);
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as {
            user?: AuthUser;
            defaultSociety?: SocietySummary | null;
            activeFlatId?: string | null;
          };
          if (parsed.user) {
            setUser(parsed.user);
            setDefaultSociety(parsed.defaultSociety ?? null);
            setActiveFlatId(parsed.activeFlatId ?? null);
          }
        } catch {
          // Ignore corrupt cache
        }
      }
    }
    setToken(saved);
    loadMe(saved)
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(SESSION_KEY);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, [loadMe]);

  const requestOtp = async (phone: string) => {
    const res = await apiFetch<{ devOtp?: string }>('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
    return res.devOtp;
  };

  const loginWithOtp = async (phone: string, otp: string) => {
    const res = await apiFetch<{
      token: string;
      activeFlatId: string | null;
      defaultSociety?: SocietySummary | null;
      user: AuthUser;
    }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp }),
    });
    localStorage.setItem(TOKEN_KEY, res.token);
    const resolvedFlatId =
      res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null;
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        user: res.user,
        defaultSociety: res.defaultSociety ?? null,
        activeFlatId: resolvedFlatId,
      }),
    );
    setToken(res.token);
    setUser(res.user);
    setDefaultSociety(res.defaultSociety ?? null);
    setActiveFlatId(resolvedFlatId);
  };

  const switchFlat = async (flatId: string) => {
    if (!token) return;
    const res = await apiFetch<{ token: string; activeFlatId: string }>(
      '/api/auth/switch-flat',
      {
        method: 'POST',
        token,
        body: JSON.stringify({ flatId }),
      },
    );
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    setActiveFlatId(res.activeFlatId);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(SESSION_KEY);
    setToken(null);
    setUser(null);
    setDefaultSociety(null);
    setActiveFlatId(null);
  };

  const activeMapping =
    user?.flatMappings.find((m) => m.flatId === activeFlatId) ??
    user?.flatMappings[0] ??
    null;

  const societyId =
    activeMapping?.flat.societyId ?? defaultSociety?.id ?? null;

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        activeFlatId,
        activeMapping,
        societyId,
        defaultSociety,
        loading,
        loginWithOtp,
        requestOtp,
        switchFlat,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
