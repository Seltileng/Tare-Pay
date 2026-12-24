import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

if (typeof window !== "undefined") {
  throw new Error(
    "SECURITY VIOLATION: lib/supabase/admin.ts must NEVER be imported in client-side code."
  );
}

let adminClient: ReturnType<typeof createClient<Database>> | undefined;

/**
 * Server-only privileged Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Bypasses RLS — use strictly inside verified API Route Handlers, webhooks,
 * and background jobs after completing auth, role, signature, and Zod checks.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient() is strictly server-only.");
  }

  if (adminClient) {
    return adminClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  adminClient = createClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  return adminClient;
}
