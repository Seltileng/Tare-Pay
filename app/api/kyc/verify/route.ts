import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  ApiError,
  getClientIp,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { maskIdentifier } from "@/lib/server/money";
import { verifyNigerianIdentity } from "@/lib/server/providers/kyc";
import { createAdminClient } from "@/lib/supabase/admin";

const kycVerifySchema = z.object({
  id_type: z.enum(["nin", "bvn"]),
  id_number: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "NIN/BVN must be exactly 11 digits."),
});

export async function POST(request: Request) {
  try {
    const { userId, profile } = await requireUser();
    const body = await parseJsonBody(request, kycVerifySchema);

    if (
      (body.id_type === "nin" && profile.nin_verified) ||
      (body.id_type === "bvn" && profile.bvn_verified)
    ) {
      return jsonOk({
        already_verified: true,
        id_type: body.id_type,
        nin_verified: profile.nin_verified,
        bvn_verified: profile.bvn_verified,
        status: profile.status,
      });
    }

    const result = await verifyNigerianIdentity({
      idType: body.id_type,
      idNumber: body.id_number,
      fullName: profile.full_name,
      dob: profile.dob,
      phone: profile.phone,
    });

    const admin = createAdminClient();
    const ipAddress = getClientIp(request);

    if (!result.verified) {
      await admin.rpc("write_audit_log", {
        p_actor_id: userId,
        p_action: `kyc.${body.id_type}_failed`,
        p_entity_type: "profiles",
        p_entity_id: userId,
        p_old_data: null,
        p_new_data: {
          provider: result.provider,
          reference: result.reference,
          masked_id: maskIdentifier(body.id_number),
          raw_status: result.rawStatus,
        },
        p_ip_address: ipAddress,
      });

      throw new ApiError(
        422,
        "KYC_VERIFICATION_FAILED",
        result.reason ?? `${body.id_type.toUpperCase()} verification failed.`
      );
    }

    const ninVerified = body.id_type === "nin" ? true : profile.nin_verified;
    const bvnVerified = body.id_type === "bvn" ? true : profile.bvn_verified;
    const nextStatus =
      profile.status === "pending_kyc" && ninVerified && bvnVerified
        ? "active"
        : profile.status;

    const { data: updated, error: updateError } = await admin
      .from("profiles")
      .update({
        nin_verified: ninVerified,
        bvn_verified: bvnVerified,
        kyc_reference: result.reference,
        status: nextStatus,
      })
      .eq("id", userId)
      .select("id, member_number, nin_verified, bvn_verified, kyc_reference, status")
      .single();

    if (updateError) throw updateError;

    // Ensure raw NIN/BVN is NEVER written to audit logs (NDPR compliance)
    await admin.rpc("write_audit_log", {
      p_actor_id: userId,
      p_action: `kyc.${body.id_type}_verified`,
      p_entity_type: "profiles",
      p_entity_id: userId,
      p_old_data: {
        nin_verified: profile.nin_verified,
        bvn_verified: profile.bvn_verified,
        status: profile.status,
      },
      p_new_data: {
        nin_verified: ninVerified,
        bvn_verified: bvnVerified,
        status: nextStatus,
        provider: result.provider,
        reference: result.reference,
        masked_id: maskIdentifier(body.id_number),
      },
      p_ip_address: ipAddress,
    });

    return jsonOk({
      verified: true,
      provider: result.provider,
      reference: result.reference,
      profile: updated,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
