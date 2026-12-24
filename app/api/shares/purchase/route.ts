import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  handleRouteError,
  jsonOk,
  parseJsonBody,
  resolveIdempotencyKey,
} from "@/lib/server/http";
import { formatKoboAsNaira } from "@/lib/server/money";
import { notifyTransactionAlert } from "@/lib/server/providers/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

const purchaseSharesSchema = z.object({
  amount_kobo: z.number().int().positive().max(100_000_000_000),
  source: z.enum(["savings", "external"]).default("savings"),
  channel: z
    .enum(["internal", "virtual_account", "card", "direct_debit"])
    .default("internal"),
  reference: z.string().trim().min(4).max(128).optional(),
});

export async function POST(request: Request) {
  try {
    const { userId, profile } = await requireUser();
    const body = await parseJsonBody(request, purchaseSharesSchema);
    const reference = resolveIdempotencyKey(request, body.reference);

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("purchase_shares", {
      p_member_id: userId,
      p_amount_kobo: body.amount_kobo,
      p_reference: reference,
      p_channel: body.channel,
      p_created_by: userId,
      p_source: body.source,
      p_metadata: { initiated_by: "member_api" },
    });

    if (error) throw error;

    const result = data as {
      idempotent_replay?: boolean;
      reference: string;
      amount_kobo: number;
    };

    if (!result?.idempotent_replay) {
      await notifyTransactionAlert({
        email: profile.email,
        phone: profile.phone,
        fullName: profile.full_name,
        title: "Share Capital Purchase",
        amountFormatted: formatKoboAsNaira(body.amount_kobo),
        reference: result.reference,
      });
    }

    return jsonOk(result, result?.idempotent_replay ? 200 : 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
