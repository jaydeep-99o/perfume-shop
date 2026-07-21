import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type AuthUser = { id: string; email: string | null };

type AuthState = {
  user: AuthUser | null;
  ready: boolean; // initial session check finished
  busy: boolean;
  error: string | null;
  notice: string | null;
  open: boolean; // account drawer open
  configured: boolean;

  init: () => void;
  openPanel: () => void;
  closePanel: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  user: null,
  ready: false,
  busy: false,
  error: null,
  notice: null,
  open: false,
  configured: isSupabaseConfigured,

  init: () => {
    if (!supabase) {
      set({ ready: true });
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      set({ user: u ? { id: u.id, email: u.email ?? null } : null, ready: true });
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      set({ user: u ? { id: u.id, email: u.email ?? null } : null });
    });
  },

  openPanel: () => set({ open: true, error: null, notice: null }),
  closePanel: () => set({ open: false }),

  signIn: async (email, password) => {
    if (!supabase) return;
    set({ busy: true, error: null, notice: null });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    set({ busy: false, error: error ? error.message : null });
  },

  signUp: async (email, password) => {
    if (!supabase) return;
    set({ busy: true, error: null, notice: null });
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      set({ busy: false, error: error.message });
      return;
    }
    // Depending on project settings, sign-up may require email confirmation
    // (no session returned yet).
    set({
      busy: false,
      notice: data.session ? null : 'Check your email to confirm your account.',
    });
  },

  signOut: async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    set({ user: null });
  },
}));

// Dev-only: expose the auth store on `window` for quick console testing.
if (import.meta.env.DEV) {
  (window as unknown as { auth: typeof useAuth }).auth = useAuth;
}
