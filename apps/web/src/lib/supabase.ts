import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the shared Supabase client. Throws when credentials are not present so
 * callers can fall back to mock data.
 *
 * Uses lazy initialization to ensure environment variables are available.
 */
export function getSupabaseClient(): SupabaseClient {
  // Lazy initialization - only create client when first accessed
  if (!cachedClient) {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(
        "Supabase client unavailable: missing public credentials. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
    }

    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      db: {
        schema: "public"
      }
    });
  }

  return cachedClient;
}

export function hasSupabaseClient(): boolean {
  return cachedClient !== null;
}
