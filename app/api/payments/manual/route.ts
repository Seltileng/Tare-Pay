import { z } from "zod";
import { requireRoles } from "@/lib/server/auth";
import {
  ApiError,
  getClientIp,
  handleRouteError,
  jsonOk,
  parseJsonBody,
  resolveIdempotencyKey,
} from "@/lib/server/http";
import { formatKoboAsNaira } from "@/lib/server/money";
import { notifyTransactionAlert } from "@/lib/server/providers/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

const manualPaymentSchema = z.object({
  member_id: z.string().uuid(),
  destination_account_type: z
    .enum(["ordinary_savings", "target_savings", "fixed_deposit", "share_capital"])
    .default("ordinary_savings"),
  amount_kobo: z.number().int().positive().max(500_000_000_000),
  channel: z.enum(["manual_cash", "direct_debit", "virtual_account"]).default("manual_cash"),
  proof_url: z.string().url("A valid proof URL is required for manual deposits."),
  reference: z.string().trim().min(4).max(128).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    const { userId, profile: actor } = await requireRoles(["treasurer", "admin"]);
    const body = await parseJsonBody(request, manualPaymentSchema);
    const reference = resolveIdempotencyKey(request, body.reference);

    const admin = createAdminClient();
    const { data: member, error: memberErr } = await admin
      .from("profiles")
      .select("id, email, phone, full_name, status")
      .eq("id", body.member_id)
      .single();

    if (memberErr || !member) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", "Target member profile not found.");
    }

    let result: {
      idempotent_replay?: boolean;
      reference: string;
      transaction_id: string;
    };

    if (body.destination_account_type === "share_capital") {
      // Share capital purchases MUST go through purchase_shares to enforce the 20% cap
      const { data, error } = await admin.rpc("purchase_shares", {
        p_member_id: body.member_id,
        p_amount_kobo: body.amount_kobo,
        p_reference: reference,
        p_channel: body.channel,
        p_created_by: userId,
        p_source: "external",
        p_metadata: {
          proof_url: body.proof_url,
          notes: body.notes ?? null,
          logged_by_role: actor.role,
        },
      });
      if (error) throw error;
      result = data as typeof result;
    } else {
      await admin.rpc("ensure_member_accounts", { p_owner_id: body.member_id });

      const [{ data: cashAcc }, { data: destAcc }] = await Promise.all([
        admin
          .from("accounts")
          .select("id")
          .is("owner_id", null)
          .eq("account_type", "cash_bank")
          .eq("currency", "NGN")
          .single(),
        admin
          .from("accounts")
          .select("id")
          .eq("owner_id", body.member_id)
          .eq("account_type", body.destination_account_type)
          .eq("currency", "NGN")
          .single(),
      ]);

      if (!cashAcc || !destAcc) {
        throw new ApiError(500, "LEDGER_ACCOUNT_MISSING", "Required ledger accounts not found.");
      }

      const { data, error } = await admin.rpc("post_double_entry_transaction", {
        p_reference: reference,
        p_type: "deposit",
        p_amount_kobo: body.amount_kobo,
        p_channel: body.channel,
        p_entries: [
          {
            account_id: cashAcc.id,
            direction: "debit",
            amount_kobo: body.amount_kobo,
          },
          {
            account_id: destAcc.id,
            direction: "credit",
            amount_kobo: body.amount_kobo,
          },
        ],
        p_metadata: {
          proof_url: body.proof_url,
          notes: body.notes ?? null,
          destination_account_type: body.destination_account_type,
          logged_by: userId,
          logged_by_role: actor.role,
        },
        p_created_by: userId,
        p_status: "successful",
      });
      if (error) throw error;
      result = data as typeof result;
    }

    if (!result.idempotent_replay) {
      await admin.rpc("write_audit_log", {
        p_actor_id: userId,
        p_action: "payments.manual_deposit_logged",
        p_entity_type: "transactions",
        p_entity_id: result.transaction_id,
        p_old_data: null,
        p_new_data: {
          member_id: body.member_id,
          amount_kobo: body.amount_kobo,
          destination_account_type: body.destination_account_type,
          proof_url: body.proof_url,
          reference: result.reference,
        },
        p_ip_address: getClientIp(request),
      });

      await notifyTransactionAlert({
        email: member.email,
        phone: member.phone,
        fullName: member.full_name,
        title:
          body.destination_account_type === "share_capital"
            ? "Manual Share Capital Credit"
            : "Manual Deposit Posted",
        amountFormatted: formatKoboAsNaira(body.amount_kobo),
        reference: result.reference,
      });
    }

    return jsonOk(result, result.idempotent_replay ? 200 : 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
