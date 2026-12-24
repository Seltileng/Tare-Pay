import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  getClientIp,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { provisionVirtualAccount } from "@/lib/server/providers/payments";
import { createAdminClient } from "@/lib/supabase/admin";

const virtualAccountSchema = z
  .object({
    provider: z.enum(["paystack", "monnify"]).optional(),
    bvn: z.string().regex(/^\d{11}$/, "BVN must be 11 digits.").optional(),
    nin: z.string().regex(/^\d{11}$/, "NIN must be 11 digits.").optional(),
  })
  .default({});

export async function POST(request: Request) {
  try {
    const { userId, profile } = await requireUser();
    const rawText = await request.text();
    const body = rawText.trim()
      ? virtualAccountSchema.parse(JSON.parse(rawText))
      : {};

    // Idempotent: return existing dedicated virtual account if already provisioned
    if (profile.virtual_account_number && profile.virtual_bank_name) {
      return jsonOk({
        already_exists: true,
        bank_name: profile.virtual_bank_name,
        account_number: profile.virtual_account_number,
        account_name: profile.virtual_account_name ?? profile.full_name,
      });
    }

    const provisioned = await provisionVirtualAccount(
      {
        memberId: userId,
        memberNumber: profile.member_number,
        email: profile.email,
        fullName: profile.full_name,
        phone: profile.phone,
        bvn: body.bvn,
        nin: body.nin,
      },
      body.provider
    );

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("profiles")
      .update({
        virtual_bank_name: provisioned.bankName,
        virtual_account_number: provisioned.accountNumber,
        virtual_account_name: provisioned.accountName,
      })
      .eq("id", userId)
      .select("virtual_bank_name, virtual_account_number, virtual_account_name")
      .single();

    if (error) throw error;

    await admin.rpc("write_audit_log", {
      p_actor_id: userId,
      p_action: "payments.virtual_account_created",
      p_entity_type: "profiles",
      p_entity_id: userId,
      p_old_data: null,
      p_new_data: {
        provider: provisioned.provider,
        bank_name: provisioned.bankName,
        account_number: provisioned.accountNumber,
        provider_reference: provisioned.providerReference,
      },
      p_ip_address: getClientIp(request),
    });

    return jsonOk(
      {
        already_exists: false,
        provider: provisioned.provider,
        bank_name: updated.virtual_bank_name,
        account_number: updated.virtual_account_number,
        account_name: updated.virtual_account_name,
      },
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
