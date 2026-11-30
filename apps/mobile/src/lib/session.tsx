import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { api, loadToken, setToken } from './api';
import { dictionaries, type TKey } from './i18n';
import { palette, type Colors } from './theme';

export interface Me {
  user: { id: string; email: string; role: string };
  profile: any | null; goals: any | null; programType: string | null; isMinor: boolean | null;
  assessment: { id: string; status: string } | null; hasProgram: boolean;
}

interface Ctx {
  ready: boolean; token: string | null; me: Me | null;
  locale: 'en' | 'ar'; rtl: boolean; scheme: 'dark' | 'light'; c: Colors;
  t: (k: TKey) => string;
  setLocale: (l: 'en' | 'ar') => void; setScheme: (s: 'dark' | 'light') => void;
  signIn: (token: string) => Promise<void>; signOut: () => Promise<void>; refresh: () => Promise<Me | null>;
}

const SessionContext = createContext<Ctx>(null as any);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [ready, setReady] = useState(false);
  const [token, setTok] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [locale, setLocaleState] = useState<'en' | 'ar'>(getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en');
  const [scheme, setSchemeState] = useState<'dark' | 'light'>('dark');

  const refresh = useCallback(async () => {
    try { const m = await api<Me>('/me'); setMe(m); return m; } catch { setMe(null); return null; }
  }, []);

  useEffect(() => {
    (async () => {
      const [t, l, s] = await Promise.all([loadToken(), AsyncStorage.getItem('zak.locale'), AsyncStorage.getItem('zak.scheme')]);
      if (l === 'en' || l === 'ar') setLocaleState(l);
      if (s === 'dark' || s === 'light') setSchemeState(s); else if (system === 'light') setSchemeState('dark');
      setTok(t);
      if (t) {
        const m = await refresh();
        if (!m) { await setToken(null); setTok(null); }
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = useMemo<Ctx>(() => ({
    ready, token, me, locale, rtl: locale === 'ar', scheme, c: palette[scheme],
    t: (k) => dictionaries[locale][k] ?? dictionaries.en[k] ?? k,
    setLocale: (l) => { setLocaleState(l); AsyncStorage.setItem('zak.locale', l); },
    setScheme: (s) => { setSchemeState(s); AsyncStorage.setItem('zak.scheme', s); },
    signIn: async (t) => { await setToken(t); setTok(t); await refresh(); },
    signOut: async () => { await setToken(null); setTok(null); setMe(null); },
    refresh,
  }), [ready, token, me, locale, scheme, refresh]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
