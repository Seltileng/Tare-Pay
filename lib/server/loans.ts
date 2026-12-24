import type { InterestMethod } from "@/types/database";

export interface AmortizationInstallment {
  installment_number: number;
  due_date: string;
  principal_kobo: number;
  interest_kobo: number;
  total_kobo: number;
  remaining_principal_kobo: number;
}

export interface AmortizationSummary {
  monthly_repayment_kobo: number;
  total_principal_kobo: number;
  total_interest_kobo: number;
  total_payable_kobo: number;
  schedule: AmortizationInstallment[];
}

function addMonthsISO(startDate: Date, months: number): string {
  const d = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const targetMonth = d.getUTCMonth() + months;
  d.setUTCMonth(targetMonth);
  return d.toISOString().slice(0, 10);
}

/**
 * Computes an exact-kobo amortization schedule matching the PL/pgSQL
 * `apply_for_loan` RPC implementation. Final installment absorbs any rounding remainder.
 */
export function buildAmortizationSchedule(params: {
  principalKobo: number;
  interestRateBps: number;
  interestMethod: InterestMethod;
  tenureMonths: number;
  moratoriumMonths: number;
  startDate?: Date;
}): AmortizationSummary {
  const {
    principalKobo,
    interestRateBps,
    interestMethod,
    tenureMonths,
    moratoriumMonths,
    startDate = new Date(),
  } = params;

  if (!Number.isInteger(principalKobo) || principalKobo <= 0) {
    throw new Error("principalKobo must be a positive integer.");
  }
  if (tenureMonths < 1 || tenureMonths > 120) {
    throw new Error("tenureMonths must be between 1 and 120.");
  }
  if (moratoriumMonths < 0 || moratoriumMonths >= tenureMonths) {
    throw new Error("moratoriumMonths must be >= 0 and < tenureMonths.");
  }

  const activeMonths = tenureMonths - moratoriumMonths;
  const monthlyRate = interestRateBps / 10000 / 12;

  let totalInterestKobo = 0;
  let monthlyPaymentKobo = 0;
  let pmt = 0;

  if (interestMethod === "flat") {
    totalInterestKobo = Math.round(
      principalKobo * (interestRateBps / 10000) * (tenureMonths / 12)
    );
    monthlyPaymentKobo = Math.round(
      principalKobo / activeMonths + totalInterestKobo / tenureMonths
    );
  } else {
    if (monthlyRate === 0) {
      pmt = principalKobo / activeMonths;
    } else {
      const factor = Math.pow(1 + monthlyRate, activeMonths);
      pmt = (principalKobo * (monthlyRate * factor)) / (factor - 1);
    }
    monthlyPaymentKobo = Math.round(pmt);
  }

  let remainingPrincipal = principalKobo;
  let remainingInterest = totalInterestKobo;
  const basePrincipal = Math.floor(principalKobo / activeMonths);
  const baseInterest =
    interestMethod === "flat" ? Math.floor(totalInterestKobo / tenureMonths) : 0;

  let computedInterestTotal = 0;
  const schedule: AmortizationInstallment[] = [];

  for (let i = 1; i <= tenureMonths; i++) {
    let installmentPrincipal = 0;
    let installmentInterest = 0;

    if (interestMethod === "flat") {
      if (i <= moratoriumMonths) {
        installmentPrincipal = 0;
      } else if (i === tenureMonths) {
        installmentPrincipal = remainingPrincipal;
      } else {
        installmentPrincipal = basePrincipal;
      }

      if (i === tenureMonths) {
        installmentInterest = remainingInterest;
      } else {
        installmentInterest = baseInterest;
      }
      remainingInterest -= installmentInterest;
    } else {
      installmentInterest = Math.round(remainingPrincipal * monthlyRate);
      if (i <= moratoriumMonths) {
        installmentPrincipal = 0;
      } else if (i === tenureMonths) {
        installmentPrincipal = remainingPrincipal;
      } else {
        installmentPrincipal = Math.max(
          0,
          Math.min(remainingPrincipal, Math.round(pmt) - installmentInterest)
        );
      }
    }

    remainingPrincipal -= installmentPrincipal;
    computedInterestTotal += installmentInterest;

    schedule.push({
      installment_number: i,
      due_date: addMonthsISO(startDate, i),
      principal_kobo: installmentPrincipal,
      interest_kobo: installmentInterest,
      total_kobo: installmentPrincipal + installmentInterest,
      remaining_principal_kobo: remainingPrincipal,
    });
  }

  return {
    monthly_repayment_kobo: monthlyPaymentKobo,
    total_principal_kobo: principalKobo,
    total_interest_kobo: computedInterestTotal,
    total_payable_kobo: principalKobo + computedInterestTotal,
    schedule,
  };
}
