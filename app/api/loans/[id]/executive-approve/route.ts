import { z } from "zod";
import { requireRoles } from "@/lib/server/auth";
import {
  ApiError,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { escapeHtml, sendEmail, sendSms } from "@/lib/server/providers/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

const loanIdSchema = z.string().uuid("Invalid loan ID format.");

const executiveApproveSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  rejection_reason: z.string().trim().max(500).optional(),
  disbursement_reference: z.string().trim().min(4).max(128).optional(),
});

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  try {
    const parsedId = loanIdSchema.safeParse(context.params.id);
    if (!parsedId.success) {
      throw new ApiError(400, "INVALID_LOAN_ID", "Loan ID must be a valid UUID.");
    }

    // Strictly President or Treasurer only (Admin cannot bypass dual executive sign-off)
    const { userId, profile: actor } = await requireRoles(["president", "treasurer"]);
    const body = await parseJsonBody(request, executiveApproveSchema);

    if (body.decision === "reject" && !body.rejection_reason) {
      throw new ApiError(
        400,
        "REJECTION_REASON_REQUIRED",
        "A rejection reason is required when rejecting a loan."
      );
    }

    const idempRef =
      request.headers.get("idempotency-key")?.trim() ||
      body.disbursement_reference ||
      null;

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("executive_approve_loan", {
      p_loan_id: parsedId.data,
      p_actor_id: userId,
      p_decision: body.decision,
      p_rejection_reason: body.rejection_reason ?? null,
      p_disbursement_reference: idempRef,
    });

    if (error) throw error;

    const result = data as {
      loan_id: string;
      loan_number: string;
      borrower_id: string;
      loan_status: string;
      president_signed?: boolean;
      treasurer_signed?: boolean;
      disbursed: boolean;
    };

    // Notify borrower on rejection or final disbursement
    const { data: borrower } = await admin
      .from("profiles")
      .select("email, phone, full_name")
      .eq("id", result.borrower_id)
      .maybeSingle();

    if (borrower && (result.disbursed || result.loan_status === "rejected")) {
      const msg = result.disbursed
        ? `Tare Pay: Loan ${result.loan_number} has been approved by both President and Treasurer and disbursed.`
        : `Tare Pay: Loan ${result.loan_number} was rejected during executive review. Reason: ${body.rejection_reason ?? "Not specified"}.`;

      await Promise.allSettled([
        sendEmail({
          to: borrower.email,
          subject: result.disbursed
            ? `Loan Disbursed — ${result.loan_number}`
            : `Loan Application Update — ${result.loan_number}`,
          html: `<p>${escapeHtml(msg)}</p>`,
          text: msg,
        }),
        borrower.phone ? sendSms({ to: borrower.phone, message: msg }) : Promise.resolve(false),
      ]);
    }

    return jsonOk(
      {
        ...result,
        signed_by_role: actor.role,
      },
      200
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
