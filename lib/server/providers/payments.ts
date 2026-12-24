import crypto from "crypto";

export type PaymentProviderName = "paystack" | "monnify";

export interface VirtualAccountRequest {
  memberId: string;
  memberNumber: string;
  email: string;
  fullName: string;
  phone?: string | null;
  bvn?: string;
  nin?: string;
}

export interface VirtualAccountResponse {
  provider: PaymentProviderName;
  bankName: string;
  accountNumber: string;
  accountName: string;
  providerReference: string;
}

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Constant-time HMAC-SHA512 verification used for both Paystack and Monnify webhooks.
 */
export function verifyHmacSha512Signature(
  rawBody: string,
  receivedSignature: string | null,
  secret: string
): boolean {
  if (!receivedSignature || !secret) return false;
  const expectedHex = crypto
    .createHmac("sha512", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const receivedBuf = Buffer.from(receivedSignature.trim().toLowerCase(), "utf8");

  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return false;
  return verifyHmacSha512Signature(rawBody, signatureHeader, secret);
}

export function verifyMonnifySignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = process.env.MONNIFY_SECRET_KEY;
  if (!secret) return false;
  return verifyHmacSha512Signature(rawBody, signatureHeader, secret);
}

async function createPaystackVirtualAccount(
  input: VirtualAccountRequest
): Promise<VirtualAccountResponse> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  }

  const [firstName, ...rest] = input.fullName.trim().split(/\s+/);
  const lastName = rest.length > 0 ? rest.join(" ") : firstName;

  // Step 1: Ensure Paystack customer exists
  const customerRes = await fetch("https://api.paystack.co/customer", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      first_name: firstName,
      last_name: lastName,
      phone: input.phone ?? undefined,
      metadata: {
        member_id: input.memberId,
        member_number: input.memberNumber,
      },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const customerBody = (await customerRes.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: { customer_code?: string };
  };

  if (!customerRes.ok || !customerBody.status || !customerBody.data?.customer_code) {
    throw new Error(
      customerBody.message ?? "Failed to create Paystack customer record."
    );
  }

  // Step 2: Provision dedicated virtual account (e.g., wema-bank / titan-paystack)
  const preferredBank = process.env.PAYSTACK_DVA_PREFERRED_BANK ?? "wema-bank";
  const dvaRes = await fetch("https://api.paystack.co/dedicated_account", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      customer: customerBody.data.customer_code,
      preferred_bank: preferredBank,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const dvaBody = (await dvaRes.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: {
      id?: number;
      account_name?: string;
      account_number?: string;
      bank?: { name?: string };
    };
  };

  if (!dvaRes.ok || !dvaBody.status || !dvaBody.data?.account_number) {
    throw new Error(
      dvaBody.message ?? "Failed to provision Paystack dedicated virtual account."
    );
  }

  return {
    provider: "paystack",
    bankName: dvaBody.data.bank?.name ?? "Wema Bank",
    accountNumber: dvaBody.data.account_number,
    accountName: dvaBody.data.account_name ?? input.fullName,
    providerReference: String(dvaBody.data.id ?? customerBody.data.customer_code),
  };
}

async function createMonnifyVirtualAccount(
  input: VirtualAccountRequest
): Promise<VirtualAccountResponse> {
  const apiKey = process.env.MONNIFY_API_KEY;
  const secretKey = process.env.MONNIFY_SECRET_KEY;
  const contractCode = process.env.MONNIFY_CONTRACT_CODE;
  const baseUrl = process.env.MONNIFY_BASE_URL ?? "https://sandbox.monnify.com";

  if (!apiKey || !secretKey || !contractCode) {
    throw new Error(
      "MONNIFY_API_KEY, MONNIFY_SECRET_KEY, and MONNIFY_CONTRACT_CODE are required."
    );
  }

  const basicAuth = Buffer.from(`${apiKey}:${secretKey}`).toString("base64");
  const authRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { Authorization: `Basic ${basicAuth}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const authBody = (await authRes.json().catch(() => ({}))) as {
    requestSuccessful?: boolean;
    responseBody?: { accessToken?: string };
  };

  const accessToken = authBody.responseBody?.accessToken;
  if (!authRes.ok || !accessToken) {
    throw new Error("Failed to authenticate with Monnify API.");
  }

  const accountRef = `TP-VA-${input.memberNumber}`;
  const res = await fetch(`${baseUrl}/api/v2/bank-transfer/reserved-accounts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      accountReference: accountRef,
      accountName: `Tare Pay / ${input.fullName}`,
      currencyCode: "NGN",
      contractCode,
      customerEmail: input.email,
      customerName: input.fullName,
      bvn: input.bvn,
      nin: input.nin,
      getAllAvailableBanks: false,
      preferredBanks: ["035"], // Wema Bank
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const body = (await res.json().catch(() => ({}))) as {
    requestSuccessful?: boolean;
    responseMessage?: string;
    responseBody?: {
      accountReference?: string;
      accountName?: string;
      accounts?: Array<{
        bankName?: string;
        accountNumber?: string;
        accountName?: string;
      }>;
    };
  };

  const firstAccount = body.responseBody?.accounts?.[0];
  if (!res.ok || !body.requestSuccessful || !firstAccount?.accountNumber) {
    throw new Error(
      body.responseMessage ?? "Failed to create Monnify reserved virtual account."
    );
  }

  return {
    provider: "monnify",
    bankName: firstAccount.bankName ?? "Wema Bank",
    accountNumber: firstAccount.accountNumber,
    accountName: firstAccount.accountName ?? body.responseBody?.accountName ?? input.fullName,
    providerReference: body.responseBody?.accountReference ?? accountRef,
  };
}

export async function provisionVirtualAccount(
  input: VirtualAccountRequest,
  preferredProvider?: PaymentProviderName
): Promise<VirtualAccountResponse> {
  const provider =
    preferredProvider ??
    ((process.env.PAYMENTS_PROVIDER ?? "paystack").toLowerCase() as PaymentProviderName);

  if (provider === "monnify") {
    return createMonnifyVirtualAccount(input);
  }
  return createPaystackVirtualAccount(input);
}
