import { useEffect, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useSessionStore } from './sessionStore';

/**
 * Keeps the session store in sync with Supabase Auth and only refreshes tokens while the app is
 * in the foreground (timers are unreliable in the background on mobile).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const setSession = useSessionStore((s) => s.setSession);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .catch(() => {
        // Unreadable storage: start signed out instead of hanging on the splash state.
        if (active) setSession(null);
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      // Never keep one user's cached server data around for the next account.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });

    const onAppState = (state: string | null | undefined) => {
      if (state === 'active') void supabase.auth.startAutoRefresh();
      else void supabase.auth.stopAutoRefresh();
    };
    onAppState(AppState.currentState);
    const sub = AppState.addEventListener('change', onAppState);

    return () => {
      active = false;
      data.subscription.unsubscribe();
      sub.remove();
      void supabase.auth.stopAutoRefresh();
    };
  }, [queryClient, setSession]);

  return <>{children}</>;
}
