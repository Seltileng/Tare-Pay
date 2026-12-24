import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/server/auth";
import { buildCsvDocument } from "@/lib/server/csv";
import { handleRouteError, jsonOk } from "@/lib/server/http";
import { koboToNairaString } from "@/lib/server/money";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(new Date().getUTCFullYear()),
  format: z.enum(["json", "csv"]).default("json"),
});

interface AnnualReturnPayload {
  report_type: string;
  financial_year: number;
  generated_at: string;
  society: {
    name: string;
    registration_number: string;
    state_of_registration: string;
    share_unit_price_kobo: number;
  };
  annual_flow_summary: Record<string, number>;
  member_register_schedule: Array<{
    member_number: string;
    full_name: string;
    state: string;
    lga: string;
    status: string;
    kyc_verified: boolean;
    ordinary_savings_kobo: number;
    target_savings_kobo: number;
    fixed_deposit_kobo: number;
    share_capital_kobo: number;
    loan_outstanding_kobo: number;
    joined_at: string;
  }>;
}

export async function GET(request: Request) {
  try {
    await requireRoles(["treasurer", "president", "auditor", "admin"]);

    const url = new URL(request.url);
    const params = querySchema.parse({
      year: url.searchParams.get("year") ?? undefined,
      format: url.searchParams.get("format") ?? undefined,
    });

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_annual_return_report", {
      p_year: params.year,
    });

    if (error) throw error;

    const report = data as unknown as AnnualReturnPayload;

    if (params.format === "csv") {
      const headers = [
        "Society Name",
        "Registration Number",
        "State",
        "Financial Year",
        "Member Number",
        "Full Name",
        "Member State",
        "LGA",
        "Status",
        "KYC Verified",
        "Ordinary Savings (NGN)",
        "Target Savings (NGN)",
        "Fixed Deposit (NGN)",
        "Share Capital (NGN)",
        "Loan Outstanding (NGN)",
        "Joined At",
      ];

      const rows = report.member_register_schedule.map((member) => [
        report.society.name,
        report.society.registration_number,
        report.society.state_of_registration,
        report.financial_year,
        member.member_number,
        member.full_name,
        member.state,
        member.lga,
        member.status,
        member.kyc_verified ? "YES" : "NO",
        koboToNairaString(member.ordinary_savings_kobo),
        koboToNairaString(member.target_savings_kobo),
        koboToNairaString(member.fixed_deposit_kobo),
        koboToNairaString(member.share_capital_kobo),
        koboToNairaString(member.loan_outstanding_kobo),
        member.joined_at,
      ]);

      // Append totals footer row for State Ministry of Commerce & Cooperatives filing
      const summary = report.annual_flow_summary;
      rows.push([]);
      rows.push([
        "ANNUAL FLOW SUMMARY (NGN)",
        `Deposits: ${koboToNairaString(summary.total_deposits_kobo ?? 0)}`,
        `Withdrawals: ${koboToNairaString(summary.total_withdrawals_kobo ?? 0)}`,
        `Share Purchases: ${koboToNairaString(summary.total_share_purchases_kobo ?? 0)}`,
        `Loans Disbursed: ${koboToNairaString(summary.total_loans_disbursed_kobo ?? 0)}`,
        `Loan Repayments: ${koboToNairaString(summary.total_loan_repayments_kobo ?? 0)}`,
        `Dividends Paid: ${koboToNairaString(summary.total_dividends_paid_kobo ?? 0)}`,
        `Penalties: ${koboToNairaString(summary.total_penalties_kobo ?? 0)}`,
        `Expenses: ${koboToNairaString(summary.total_expenses_kobo ?? 0)}`,
        `Successful Transactions: ${summary.transaction_count ?? 0}`,
      ]);

      const csv = buildCsvDocument(headers, rows);
      const filename = `tare-pay-annual-return-${params.year}.csv`;

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    return jsonOk(report, 200, {
      "Cache-Control": "no-store, max-age=0",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
