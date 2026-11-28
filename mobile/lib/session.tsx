import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, setApiUser } from './api';
import { STRINGS, type StringKey } from './strings';
import type { Bilingual, Lang, User } from './types';

const KEY_USER = 'shilpkosh.user';
const KEY_LANG = 'shilpkosh.lang';

interface Session {
  ready: boolean;
  user: User | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  signIn: (u: User) => Promise<void>;
  updateUser: (u: User) => void;
  signOut: () => Promise<void>;
  /** Translate a UI string, filling {placeholders}. */
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  /** Pick the right language from bilingual content, falling back to the other one. */
  pick: (b?: Bilingual | null) => string;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [lang, setLangState] = useState<Lang>('hi');

  useEffect(() => {
    (async () => {
      try {
        const [u, l] = await Promise.all([AsyncStorage.getItem(KEY_USER), AsyncStorage.getItem(KEY_LANG)]);
        if (l === 'en' || l === 'hi') setLangState(l);
        if (u) {
          const parsed = JSON.parse(u) as User;
          setApiUser(parsed.id);
          setUser(parsed);
          // Refresh from server in the background (keeps profile edits made by the agent in sync).
          // If the server no longer knows this user (e.g. data was reset), sign out cleanly.
          api
            .me()
            .then(updateUserStored)
            .catch((e: ApiError) => {
              if (e.status === 401) {
                setApiUser(null);
                setUser(null);
                AsyncStorage.removeItem(KEY_USER);
              }
            });
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const updateUserStored = (u: User) => {
    setUser(u);
    AsyncStorage.setItem(KEY_USER, JSON.stringify(u));
  };

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    AsyncStorage.setItem(KEY_LANG, l);
    if (user) api.updateMe({ language: l }).catch(() => {});
  }, [user]);

  const signIn = useCallback(async (u: User) => {
    setApiUser(u.id);
    updateUserStored(u);
  }, []);

  const signOut = useCallback(async () => {
    setApiUser(null);
    setUser(null);
    await AsyncStorage.removeItem(KEY_USER);
  }, []);

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      let s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  const pick = useCallback((b?: Bilingual | null) => (b ? b[lang] || b[lang === 'hi' ? 'en' : 'hi'] || '' : ''), [lang]);

  const value = useMemo<Session>(
    () => ({ ready, user, lang, setLang, signIn, updateUser: updateUserStored, signOut, t, pick }),
    [ready, user, lang, setLang, signIn, signOut, t, pick],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}

export const formatINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
