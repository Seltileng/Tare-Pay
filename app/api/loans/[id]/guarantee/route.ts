import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  ApiError,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { escapeHtml, sendEmail, sendSms } from "@/lib/server/providers/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

const loanIdSchema = z.string().uuid("Invalid loan ID format.");

const guaranteeActionSchema = z.object({
  decision: z.enum(["approved", "declined"]),
  rejection_reason: z.string().trim().max(500).optional(),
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

    const { userId, profile: guarantor } = await requireUser();
    const body = await parseJsonBody(request, guaranteeActionSchema);

    if (body.decision === "declined" && !body.rejection_reason) {
      throw new ApiError(
        400,
        "REJECTION_REASON_REQUIRED",
        "Please provide a brief reason when declining a guarantor request."
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("respond_to_guarantor_request", {
      p_loan_id: parsedId.data,
      p_guarantor_id: userId,
      p_decision: body.decision,
      p_rejection_reason: body.rejection_reason ?? null,
    });

    if (error) throw error;

    const result = data as {
      loan_id: string;
      loan_number: string;
      borrower_id: string;
      guarantor_status: string;
      approved_guarantors: number;
      required_guarantors: number;
      loan_status: string;
      advanced_to_executive_approval: boolean;
    };

    // Notify borrower & executives if loan auto-advanced to pending_executive_approval
    const { data: borrower } = await admin
      .from("profiles")
      .select("email, phone, full_name")
      .eq("id", result.borrower_id)
      .maybeSingle();

    const notifications: Promise<unknown>[] = [];
    if (borrower) {
      const msg = result.advanced_to_executive_approval
        ? `Tare Pay: All guarantors approved loan ${result.loan_number}. It has advanced to executive approval (President & Treasurer).`
        : `Tare Pay: ${guarantor.full_name} ${result.guarantor_status} your guarantor request for loan ${result.loan_number}.`;
      notifications.push(
        sendEmail({
          to: borrower.email,
          subject: `Loan ${result.loan_number} — Guarantor Update`,
          html: `<p>${escapeHtml(msg)}</p>`,
          text: msg,
        })
      );
      if (borrower.phone) {
        notifications.push(sendSms({ to: borrower.phone, message: msg }));
      }
    }

    if (result.advanced_to_executive_approval) {
      const { data: executives } = await admin
        .from("profiles")
        .select("email, full_name, role")
        .in("role", ["president", "treasurer"]);

      for (const exec of executives ?? []) {
        notifications.push(
          sendEmail({
            to: exec.email,
            subject: `Executive Sign-Off Needed — Loan ${result.loan_number}`,
            html: `<p>Loan <strong>${result.loan_number}</strong> has satisfied all guarantor approvals and is ready for dual sign-off (President + Treasurer).</p>`,
          })
        );
      }
    }

    await Promise.allSettled(notifications);

    return jsonOk(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
