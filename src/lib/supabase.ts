import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public (anon) credentials — safe to expose to the browser because every table
// is protected by Row Level Security. The service-role key is NEVER used here;
// it lives only in the server-side webhook.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True once the project's env vars are present. */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * The shared client, or `null` when Supabase isn't configured yet. Callers
 * guard on this so the store still works (with the bundled catalogue, no
 * accounts) before the keys are added.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null;

// Dev-only: expose the client on `window` for quick console testing.
if (import.meta.env.DEV && supabase) {
  (window as unknown as { supabase: SupabaseClient }).supabase = supabase;
}
