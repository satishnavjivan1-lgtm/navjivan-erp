import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, apiFetch } from './api';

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
  defaultSociety: MobileSocietySummary | null;
  loading: boolean;
  requestOtp: (phone: string) => Promise<string | undefined>;
  loginWithOtp: (phone: string, otp: string) => Promise<void>;
  loginWithPassword: (username: string, password: string) => Promise<void>;
  switchFlat: (flatId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const TOKEN_KEY = 'navjivan_mobile_token';
const SESSION_KEY = 'navjivan_mobile_session';

export { TOKEN_KEY as MOBILE_TOKEN_KEY };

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
  const [loading, setLoading] = useState(true);

  const persistSession = useCallback(
    async (
      nextToken: string,
      nextUser: MobileAuthUser,
      nextFlatId: string | null,
      nextSociety: MobileSocietySummary | null,
    ) => {
      await AsyncStorage.multiSet([
        [TOKEN_KEY, nextToken],
        [
          SESSION_KEY,
          JSON.stringify({
            user: nextUser,
            activeFlatId: nextFlatId,
            defaultSociety: nextSociety,
          }),
        ],
      ]);
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [[, savedToken], [, savedSession]] = await AsyncStorage.multiGet([
          TOKEN_KEY,
          SESSION_KEY,
        ]);
        if (!mounted || !savedToken) return;

        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession) as {
              user?: MobileAuthUser;
              activeFlatId?: string | null;
              defaultSociety?: MobileSocietySummary | null;
            };
            if (parsed.user) {
              setToken(savedToken);
              setUser(parsed.user);
              setActiveFlatId(parsed.activeFlatId ?? null);
              setDefaultSociety(parsed.defaultSociety ?? null);
              setLoading(false);
            }
          } catch {
            // Ignore malformed cache
          }
        }

        setToken(savedToken);
        try {
          const res = await apiFetch<{
            activeFlatId: string | null;
            defaultSociety?: MobileSocietySummary | null;
            user: MobileAuthUser;
          }>('/api/auth/me', { token: savedToken });
          if (!mounted) return;
          const resolvedFlatId =
            res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null;
          setUser(res.user);
          setDefaultSociety(res.defaultSociety ?? null);
          setActiveFlatId(resolvedFlatId);
          await persistSession(
            savedToken,
            res.user,
            resolvedFlatId,
            res.defaultSociety ?? null,
          );
        } catch (err) {
          if (
            mounted &&
            err instanceof ApiError &&
            (err.status === 401 || err.status === 403)
          ) {
            await AsyncStorage.multiRemove([TOKEN_KEY, SESSION_KEY]);
            setToken(null);
            setUser(null);
            setActiveFlatId(null);
            setDefaultSociety(null);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [persistSession]);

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
    const resolvedFlatId =
      res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null;
    setToken(res.token);
    setUser(res.user);
    setDefaultSociety(res.defaultSociety ?? null);
    setActiveFlatId(resolvedFlatId);
    await persistSession(
      res.token,
      res.user,
      resolvedFlatId,
      res.defaultSociety ?? null,
    );
  };

  const loginWithPassword = async (username: string, password: string) => {
    const res = await apiFetch<{
      token: string;
      activeFlatId: string | null;
      defaultSociety?: MobileSocietySummary | null;
      user: MobileAuthUser;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const resolvedFlatId =
      res.activeFlatId ?? res.user.flatMappings[0]?.flatId ?? null;
    setToken(res.token);
    setUser(res.user);
    setDefaultSociety(res.defaultSociety ?? null);
    setActiveFlatId(resolvedFlatId);
    await persistSession(
      res.token,
      res.user,
      resolvedFlatId,
      res.defaultSociety ?? null,
    );
  };

  const switchFlat = async (flatId: string) => {
    if (!token || !user) return;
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
    await persistSession(res.token, user, res.activeFlatId, defaultSociety);
  };

  const logout = async () => {
    if (token) {
      await apiFetch('/api/auth/push-token', {
        method: 'DELETE',
        token,
      }).catch(() => {});
    }
    await AsyncStorage.multiRemove([TOKEN_KEY, SESSION_KEY]);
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
        defaultSociety,
        loading,
        requestOtp,
        loginWithOtp,
        loginWithPassword,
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
