import { requireRoles } from "@/lib/server/auth";
import { handleRouteError, jsonOk } from "@/lib/server/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRoles(["treasurer", "president", "auditor", "admin"]);

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_cooperative_metrics");
    if (error) throw error;

    return jsonOk(data, 200, {
      "Cache-Control": "no-store, max-age=0",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
