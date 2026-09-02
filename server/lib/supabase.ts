// Server-side Supabase client, used only by the webhook to persist paid orders.
//
// This uses the SERVICE ROLE key, which bypasses Row Level Security. It must
// never be sent to the browser, never be prefixed VITE_, and never be imported
// from anything under `src/`.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const isSupabaseConfigured = Boolean(url && serviceKey);

let client: SupabaseClient | null = null;

/** Returns null when Supabase isn't configured — callers log and move on. */
export function getSupabase(): SupabaseClient | null {
  if (!url || !serviceKey) return null;
  if (!client) {
    client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
