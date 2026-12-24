import { z } from "zod";
import { ApiError, handleRouteError, jsonOk } from "@/lib/server/http";
import { formatKoboAsNaira, nairaToKoboStrict } from "@/lib/server/money";
import { notifyTransactionAlert } from "@/lib/server/providers/notifications";
import {
  verifyMonnifySignature,
  verifyPaystackSignature,
} from "@/lib/server/providers/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TransactionChannel } from "@/types/database";

const paystackWebhookSchema = z.object({
  event: z.string(),
  data: z.object({
    reference: z.string().min(4),
    amount: z.number().int().positive(), // Paystack sends kobo
    currency: z.string().default("NGN"),
    channel: z.string().optional(),
    customer: z
      .object({
        email: z.string().email().optional(),
      })
      .optional(),
    metadata: z
      .object({
        member_id: z.string().uuid().optional(),
        receiver_account_number: z.string().optional(),
      })
      .passthrough()
      .optional(),
    authorization: z
      .object({
        receiver_bank_account_number: z.string().nullable().optional(),
      })
      .passthrough()
      .optional(),
  }),
});

const monnifyWebhookSchema = z.object({
  eventType: z.string(),
  eventData: z.object({
    transactionReference: z.string().min(4),
    paymentReference: z.string().optional(),
    amountPaid: z.number().positive(), // Monnify sends NGN decimal
    currency: z.string().default("NGN"),
    paymentMethod: z.string().optional(),
    customer: z
      .object({
        email: z.string().email().optional(),
      })
      .optional(),
    product: z
      .object({
        reference: z.string().optional(),
      })
      .optional(),
    destinationAccountInformation: z
      .object({
        accountNumber: z.string().optional(),
      })
      .optional(),
  }),
});

interface NormalizedCreditEvent {
  provider: "paystack" | "monnify";
  reference: string;
  amountKobo: number;
  channel: TransactionChannel;
  memberId?: string;
  email?: string;
  virtualAccountNumber?: string;
  rawEvent: string;
}

function mapPaystackChannel(channel?: string): TransactionChannel {
  switch (channel) {
    case "dedicated_nuban":
    case "bank_transfer":
      return "virtual_account";
    case "card":
      return "card";
    case "bank":
    case "direct_debit":
      return "direct_debit";
    default:
      return "virtual_account";
  }
}

function mapMonnifyChannel(method?: string): TransactionChannel {
  switch ((method ?? "").toUpperCase()) {
    case "CARD":
      return "card";
    case "DIRECT_DEBIT":
      return "direct_debit";
    default:
      return "virtual_account";
  }
}

async function resolveMemberProfile(
  admin: ReturnType<typeof createAdminClient>,
  event: NormalizedCreditEvent
) {
  if (event.memberId) {
    const { data } = await admin
      .from("profiles")
      .select("id, email, phone, full_name")
      .eq("id", event.memberId)
      .maybeSingle();
    if (data) return data;
  }

  if (event.virtualAccountNumber) {
    const { data } = await admin
      .from("profiles")
      .select("id, email, phone, full_name")
      .eq("virtual_account_number", event.virtualAccountNumber)
      .maybeSingle();
    if (data) return data;
  }

  if (event.email) {
    const { data } = await admin
      .from("profiles")
      .select("id, email, phone, full_name")
      .eq("email", event.email.toLowerCase())
      .maybeSingle();
    if (data) return data;
  }

  return null;
}

export async function POST(request: Request) {
  try {
    // Always read RAW body text before parsing JSON so HMAC verification is exact
    const rawBody = await request.text();
    const paystackSig = request.headers.get("x-paystack-signature");
    const monnifySig = request.headers.get("monnify-signature");

    let normalized: NormalizedCreditEvent | null = null;

    if (paystackSig !== null) {
      if (!verifyPaystackSignature(rawBody, paystackSig)) {
        throw new ApiError(401, "INVALID_SIGNATURE", "Invalid Paystack webhook signature.");
      }
      const parsed = paystackWebhookSchema.parse(JSON.parse(rawBody));
      if (parsed.event !== "charge.success") {
        return jsonOk({ received: true, ignored: true, event: parsed.event });
      }
      if (parsed.data.currency !== "NGN") {
        return jsonOk({ received: true, ignored: true, reason: "non_ngn_currency" });
      }
      normalized = {
        provider: "paystack",
        reference: `PAYSTACK-${parsed.data.reference}`,
        amountKobo: parsed.data.amount,
        channel: mapPaystackChannel(parsed.data.channel),
        memberId: parsed.data.metadata?.member_id,
        email: parsed.data.customer?.email,
        virtualAccountNumber:
          parsed.data.authorization?.receiver_bank_account_number ??
          parsed.data.metadata?.receiver_account_number ??
          undefined,
        rawEvent: parsed.event,
      };
    } else if (monnifySig !== null) {
      if (!verifyMonnifySignature(rawBody, monnifySig)) {
        throw new ApiError(401, "INVALID_SIGNATURE", "Invalid Monnify webhook signature.");
      }
      const parsed = monnifyWebhookSchema.parse(JSON.parse(rawBody));
      if (parsed.eventType !== "SUCCESSFUL_TRANSACTION") {
        return jsonOk({ received: true, ignored: true, event: parsed.eventType });
      }
      if (parsed.eventData.currency !== "NGN") {
        return jsonOk({ received: true, ignored: true, reason: "non_ngn_currency" });
      }
      normalized = {
        provider: "monnify",
        reference: `MONNIFY-${parsed.eventData.transactionReference}`,
        amountKobo: nairaToKoboStrict(parsed.eventData.amountPaid),
        channel: mapMonnifyChannel(parsed.eventData.paymentMethod),
        email: parsed.eventData.customer?.email,
        virtualAccountNumber:
          parsed.eventData.destinationAccountInformation?.accountNumber,
        rawEvent: parsed.eventType,
      };
    } else {
      throw new ApiError(
        401,
        "MISSING_SIGNATURE",
        "Missing webhook signature header (x-paystack-signature or monnify-signature)."
      );
    }

    const admin = createAdminClient();
    const member = await resolveMemberProfile(admin, normalized);

    if (!member) {
      throw new ApiError(
        404,
        "MEMBER_NOT_FOUND",
        `Unable to match ${normalized.provider} payment ${normalized.reference} to a cooperative member.`
      );
    }

    // Ensure member accounts exist, then locate cash_bank + ordinary_savings accounts
    await admin.rpc("ensure_member_accounts", { p_owner_id: member.id });

    const [{ data: cashAcc, error: cashErr }, { data: savingsAcc, error: savErr }] =
      await Promise.all([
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
          .eq("owner_id", member.id)
          .eq("account_type", "ordinary_savings")
          .eq("currency", "NGN")
          .single(),
      ]);

    if (cashErr || !cashAcc || savErr || !savingsAcc) {
      throw new ApiError(500, "LEDGER_ACCOUNT_MISSING", "Required ledger accounts not found.");
    }

    // Double-entry deposit: DEBIT cash_bank (+asset), CREDIT ordinary_savings (+liability)
    const { data: txData, error: txErr } = await admin.rpc(
      "post_double_entry_transaction",
      {
        p_reference: normalized.reference,
        p_type: "deposit",
        p_amount_kobo: normalized.amountKobo,
        p_channel: normalized.channel,
        p_entries: [
          {
            account_id: cashAcc.id,
            direction: "debit",
            amount_kobo: normalized.amountKobo,
          },
          {
            account_id: savingsAcc.id,
            direction: "credit",
            amount_kobo: normalized.amountKobo,
          },
        ],
        p_metadata: {
          provider: normalized.provider,
          event: normalized.rawEvent,
          member_id: member.id,
          virtual_account_number: normalized.virtualAccountNumber ?? null,
        },
        p_created_by: member.id,
        p_status: "successful",
      }
    );

    if (txErr) throw txErr;

    const result = txData as {
      idempotent_replay?: boolean;
      reference: string;
      transaction_id: string;
    };

    if (!result.idempotent_replay) {
      await notifyTransactionAlert({
        email: member.email,
        phone: member.phone,
        fullName: member.full_name,
        title: "Savings Deposit Received",
        amountFormatted: formatKoboAsNaira(normalized.amountKobo),
        reference: result.reference,
      });
    }

    return jsonOk(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
