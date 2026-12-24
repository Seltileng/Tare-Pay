import { createClient } from "@/lib/supabase/server";
import type { Database, UserRole } from "@/types/database";
import { ApiError } from "@/lib/server/http";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: ProfileRow;
}

/**
 * Authenticates the current request via Supabase Auth cookies (never trusting
 * client-supplied user IDs) and returns the caller's profile.
 */
export async function requireUser(): Promise<AuthenticatedContext> {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    throw new ApiError(403, "PROFILE_NOT_FOUND", "Member profile not found.");
  }

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile,
  };
}

/**
 * Enforces role-based access control on top of `requireUser()`.
 */
export async function requireRoles(
  allowedRoles: readonly UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await requireUser();
  if (!allowedRoles.includes(ctx.profile.role)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      `This action requires one of the following roles: ${allowedRoles.join(", ")}.`
    );
  }
  return ctx;
}
