import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';

/**
 * Supabase client, or null when the URL or the publishable key is missing (no .env).
 * createClient throws on an empty URL, which would stop the whole app: without the
 * settings the app still works with manual inputs, and live data is turned off.
 */
export const createSupabase = (url: string | undefined, key: string | undefined): SupabaseClient<Database> | null => {
  if (!url?.trim() || !key?.trim()) return null;
  return createClient<Database>(url, key, {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    }
  });
};

export const supabase = createSupabase(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
