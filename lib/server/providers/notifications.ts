export interface SmsPayload {
  to: string;
  message: string;
}

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const REQUEST_TIMEOUT_MS = 10_000;

function normalizeNigerianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length === 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  return digits;
}

/**
 * Sends SMS / OTP alerts via Termii. Non-throwing so downstream notifications
 * never roll back a committed financial ledger transaction.
 */
export async function sendSms(payload: SmsPayload): Promise<boolean> {
  const apiKey = process.env.TERMII_API_KEY;
  const senderId = process.env.TERMII_SENDER_ID ?? "TarePay";
  const baseUrl = process.env.TERMII_BASE_URL ?? "https://v3.api.termii.com";

  if (!apiKey) {
    console.info("[Notifications:Termii] TERMII_API_KEY not set; SMS skipped.");
    return false;
  }

  try {
    const res = await fetch(`${baseUrl}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        to: normalizeNigerianPhone(payload.to),
        from: senderId,
        sms: payload.message,
        type: "plain",
        channel: process.env.TERMII_CHANNEL ?? "dnd",
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[Notifications:Termii] Failed:", res.status, detail);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[Notifications:Termii] Error:", err);
    return false;
  }
}

/**
 * Sends transactional email via Resend (preferred) or Brevo HTTP API.
 * Non-throwing so email outages never break committed ledger operations.
 */
export async function sendEmail(payload: EmailPayload): Promise<boolean> {
  const fromEmail = process.env.EMAIL_FROM ?? "no-reply@tarepay.ng";
  const fromName = process.env.EMAIL_FROM_NAME ?? "Tare Pay Cooperative";

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error("[Notifications:Resend] Failed:", res.status);
        return false;
      }
      return true;
    } catch (err) {
      console.error("[Notifications:Resend] Error:", err);
      return false;
    }
  }

  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: payload.to }],
          subject: payload.subject,
          htmlContent: payload.html,
          textContent: payload.text,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error("[Notifications:Brevo] Failed:", res.status);
        return false;
      }
      return true;
    } catch (err) {
      console.error("[Notifications:Brevo] Error:", err);
      return false;
    }
  }

  console.info(
    `[Notifications:Email] Neither RESEND_API_KEY nor BREVO_API_KEY configured; email to ${payload.to} skipped.`
  );
  return false;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function notifyGuarantorRequest(params: {
  guarantorEmail: string;
  guarantorPhone?: string | null;
  guarantorName: string;
  borrowerName: string;
  loanNumber: string;
  guaranteedAmountFormatted: string;
}) {
  const message = `Tare Pay: ${params.borrowerName} nominated you as guarantor for loan ${params.loanNumber} (${params.guaranteedAmountFormatted}). Please log in to approve or decline.`;

  await Promise.allSettled([
    sendEmail({
      to: params.guarantorEmail,
      subject: `Guarantor Request — Loan ${params.loanNumber}`,
      html: `<p>Hello ${escapeHtml(params.guarantorName)},</p><p><strong>${escapeHtml(params.borrowerName)}</strong> has nominated you as a guarantor for loan <strong>${escapeHtml(params.loanNumber)}</strong> covering <strong>${escapeHtml(params.guaranteedAmountFormatted)}</strong>.</p><p>Please sign in to your Tare Pay account to review and respond.</p>`,
      text: message,
    }),
    params.guarantorPhone ? sendSms({ to: params.guarantorPhone, message }) : Promise.resolve(false),
  ]);
}

export async function notifyTransactionAlert(params: {
  email: string;
  phone?: string | null;
  fullName: string;
  title: string;
  amountFormatted: string;
  reference: string;
}) {
  const message = `Tare Pay Alert: ${params.title} of ${params.amountFormatted}. Ref: ${params.reference}.`;

  await Promise.allSettled([
    sendEmail({
      to: params.email,
      subject: `Tare Pay: ${params.title} (${params.amountFormatted})`,
      html: `<p>Hello ${escapeHtml(params.fullName)},</p><p><strong>${escapeHtml(params.title)}</strong> of <strong>${escapeHtml(params.amountFormatted)}</strong> has been posted to your cooperative ledger.</p><p>Reference: <code>${escapeHtml(params.reference)}</code></p>`,
      text: message,
    }),
    params.phone ? sendSms({ to: params.phone, message }) : Promise.resolve(false),
  ]);
}
