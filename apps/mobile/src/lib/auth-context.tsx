import React, { createContext, useContext, useState } from 'react';
import { apiFetch } from './api';

export interface MobileSocietySummary {
  id: string;
  name: string;
  address: string;
  city: string;
  guardPhone: string | null;
  emergencyPhone: string | null;
}

export interface MobileFlatMapping {
  id: string;
  flatId: string;
  residentType: string;
  committeeRole: string | null;
  flat: {
    id: string;
    flatNumber: string;
    societyId: string;
    unitType: string;
    society: MobileSocietySummary;
  };
}

export interface MobileAuthUser {
  id: string;
  phone: string;
  name: string;
  role: string;
  profileCompletion: number;
  flatMappings: MobileFlatMapping[];
}

interface MobileAuthContextValue {
  token: string | null;
  user: MobileAuthUser | null;
  activeFlatId: string | null;
  activeMapping: MobileFlatMapping | null;
  societyId: string | null;
  requestOtp: (phone: string) => Promise<string | undefined>;
  loginWithOtp: (phone: string, otp: string) => Promise<void>;
  switchFlat: (flatId: string) => Promise<void>;
  logout: () => void;
}

const MobileAuthContext = createContext<MobileAuthContextValue | null>(null);

export function MobileAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MobileAuthUser | null>(null);
  const [activeFlatId, setActiveFlatId] = useState<string | null>(null);
  const [defaultSociety, setDefaultSociety] =
    useState<MobileSocietySummary | null>(null);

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
      defaultSociety?: MobileSocietySummary | null;
      user: MobileAuthUser;
    }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp }),
    });
    setToken(res.token);
    setUser(res.user);
    setDefaultSociety(res.defaultSociety ?? null);
    setActiveFlatId(
      res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null,
    );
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
    setToken(res.token);
    setActiveFlatId(res.activeFlatId);
  };

  const logout = () => {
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
    <MobileAuthContext.Provider
      value={{
        token,
        user,
        activeFlatId,
        activeMapping,
        societyId,
        requestOtp,
        loginWithOtp,
        switchFlat,
        logout,
      }}
    >
      {children}
    </MobileAuthContext.Provider>
  );
}

export function useMobileAuth() {
  const ctx = useContext(MobileAuthContext);
  if (!ctx) {
    throw new Error('useMobileAuth must be used inside MobileAuthProvider');
  }
  return ctx;
}
