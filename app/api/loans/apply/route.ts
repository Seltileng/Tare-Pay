import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { buildAmortizationSchedule } from "@/lib/server/loans";
import { formatKoboAsNaira } from "@/lib/server/money";
import { notifyGuarantorRequest } from "@/lib/server/providers/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

const guarantorInputSchema = z.object({
  guarantor_id: z.string().uuid(),
  guaranteed_amount_kobo: z.number().int().positive(),
});

const applyLoanSchema = z
  .object({
    category: z.enum(["emergency", "business", "personal", "asset"]),
    purpose: z.string().trim().max(500).optional(),
    principal_kobo: z.number().int().positive().max(500_000_000_000),
    interest_rate_bps: z.number().int().min(0).max(10_000).default(1200), // 12.00% p.a.
    interest_method: z.enum(["flat", "reducing"]).default("reducing"),
    tenure_months: z.number().int().min(1).max(120),
    moratorium_months: z.number().int().min(0).max(119).default(0),
    guarantors: z.array(guarantorInputSchema).min(1).max(10),
  })
  .refine((data) => data.moratorium_months < data.tenure_months, {
    message: "moratorium_months must be less than tenure_months.",
    path: ["moratorium_months"],
  })
  .refine(
    (data) => {
      const ids = data.guarantors.map((g) => g.guarantor_id);
      return new Set(ids).size === ids.length;
    },
    {
      message: "Duplicate guarantor IDs are not allowed.",
      path: ["guarantors"],
    }
  );

export async function POST(request: Request) {
  try {
    const { userId, profile } = await requireUser();
    const body = await parseJsonBody(request, applyLoanSchema);

    const admin = createAdminClient();

    // Atomic RPC validates member eligibility, guarantor exposure, inserts loan,
    // guarantor records, and authoritative exact-kobo repayment schedule.
    const { data, error } = await admin.rpc("apply_for_loan", {
      p_member_id: userId,
      p_category: body.category,
      p_purpose: body.purpose ?? null,
      p_principal_kobo: body.principal_kobo,
      p_interest_rate_bps: body.interest_rate_bps,
      p_interest_method: body.interest_method,
      p_tenure_months: body.tenure_months,
      p_moratorium_months: body.moratorium_months,
      p_guarantors: body.guarantors,
    });

    if (error) throw error;

    const loanResult = data as {
      loan_id: string;
      loan_number: string;
      status: string;
      principal_kobo: number;
      monthly_repayment_kobo: number;
      required_guarantors: number;
    };

    // Fetch exact amortization rows stored in DB
    const { data: scheduleRows } = await admin
      .from("repayment_schedules")
      .select("installment_number, due_date, principal_kobo, interest_kobo, penalty_kobo, status")
      .eq("loan_id", loanResult.loan_id)
      .order("installment_number", { ascending: true });

    const schedulePreview =
      scheduleRows && scheduleRows.length > 0
        ? scheduleRows
        : buildAmortizationSchedule({
            principalKobo: body.principal_kobo,
            interestRateBps: body.interest_rate_bps,
            interestMethod: body.interest_method,
            tenureMonths: body.tenure_months,
            moratoriumMonths: body.moratorium_months,
          }).schedule;

    // Notify nominated guarantors (non-blocking)
    const guarantorIds = body.guarantors.map((g) => g.guarantor_id);
    const { data: guarantorProfiles } = await admin
      .from("profiles")
      .select("id, full_name, email, phone")
      .in("id", guarantorIds);

    if (guarantorProfiles && guarantorProfiles.length > 0) {
      const amountMap = new Map(
        body.guarantors.map((g) => [g.guarantor_id, g.guaranteed_amount_kobo])
      );
      await Promise.allSettled(
        (
          guarantorProfiles as Array<{
            id: string;
            full_name: string;
            email: string;
            phone: string | null;
          }>
        ).map((g) =>
          notifyGuarantorRequest({
            guarantorEmail: g.email,
            guarantorPhone: g.phone,
            guarantorName: g.full_name,
            borrowerName: profile.full_name,
            loanNumber: loanResult.loan_number,
            guaranteedAmountFormatted: formatKoboAsNaira(
              amountMap.get(g.id) ?? body.principal_kobo
            ),
          })
        )
      );
    }

    return jsonOk(
      {
        ...loanResult,
        repayment_schedule: schedulePreview,
      },
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
