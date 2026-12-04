import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

type SessionState = {
  session: Session | null;
  /** True until the persisted session has been read from storage once. */
  initializing: boolean;
  setSession: (session: Session | null) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  initializing: true,
  setSession: (session) => set({ session, initializing: false }),
}));

/** Current session, user and loading flag. Never log the session: it holds tokens. */
export function useSession() {
  const session = useSessionStore((s) => s.session);
  const initializing = useSessionStore((s) => s.initializing);
  return { session, user: session?.user ?? null, loading: initializing };
}
