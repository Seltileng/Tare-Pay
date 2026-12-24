import { maskIdentifier } from "@/lib/server/money";

export type KycIdType = "nin" | "bvn";
export type KycProviderName = "prembly" | "smile_id";

export interface KycVerificationInput {
  idType: KycIdType;
  idNumber: string;
  fullName: string;
  dob?: string | null;
  phone?: string | null;
}

export interface KycVerificationResult {
  verified: boolean;
  provider: KycProviderName;
  reference: string;
  matchedName?: string;
  rawStatus: string;
  reason?: string;
}

const REQUEST_TIMEOUT_MS = 15_000;

function namesLooselyMatch(expected: string, returned?: string): boolean {
  if (!returned) return true;
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .split(/\s+/)
      .filter((token) => token.length >= 2);

  const expectedTokens = normalize(expected);
  const returnedTokens = new Set(normalize(returned));
  if (expectedTokens.length === 0) return true;

  const overlap = expectedTokens.filter((t) => returnedTokens.has(t)).length;
  return overlap >= Math.min(2, expectedTokens.length);
}

async function verifyWithPrembly(
  input: KycVerificationInput
): Promise<KycVerificationResult> {
  const apiKey = process.env.PREMBLY_API_KEY;
  const appId = process.env.PREMBLY_APP_ID;
  const baseUrl =
    process.env.PREMBLY_BASE_URL ?? "https://api.prembly.com/identitypass/verification";

  if (!apiKey || !appId) {
    throw new Error("Prembly credentials (PREMBLY_API_KEY, PREMBLY_APP_ID) are not configured.");
  }

  const endpoint =
    input.idType === "nin" ? `${baseUrl}/vnin` : `${baseUrl}/bvn`;
  const payload =
    input.idType === "nin"
      ? { number_nin: input.idNumber }
      : { number: input.idNumber };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "app-id": appId,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const body = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    response_code?: string;
    detail?: string;
    verification?: { reference?: string; status?: string };
    data?: {
      firstname?: string;
      firstName?: string;
      lastname?: string;
      lastName?: string;
      middlename?: string;
      middleName?: string;
      nin?: string;
    };
    nin_data?: {
      firstname?: string;
      surname?: string;
      middlename?: string;
    };
  };

  if (!response.ok || !body.status) {
    return {
      verified: false,
      provider: "prembly",
      reference: body.verification?.reference ?? `PREMBLY-${Date.now()}`,
      rawStatus: body.response_code ?? String(response.status),
      reason: body.detail ?? "Identity verification failed with Prembly.",
    };
  }

  const person = body.nin_data ?? body.data;
  const returnedName = [
    person?.firstname ?? (person as { firstName?: string } | undefined)?.firstName,
    person?.middlename ?? (person as { middleName?: string } | undefined)?.middleName,
    (person as { surname?: string } | undefined)?.surname ??
      (person as { lastname?: string } | undefined)?.lastname ??
      (person as { lastName?: string } | undefined)?.lastName,
  ]
    .filter(Boolean)
    .join(" ");

  const matched = namesLooselyMatch(input.fullName, returnedName || undefined);
  return {
    verified: matched,
    provider: "prembly",
    reference: body.verification?.reference ?? `PREMBLY-${Date.now()}`,
    matchedName: returnedName || undefined,
    rawStatus: body.verification?.status ?? "VERIFIED",
    reason: matched
      ? undefined
      : `Name returned by ${input.idType.toUpperCase()} registry does not match profile name.`,
  };
}

async function verifyWithSmileId(
  input: KycVerificationInput
): Promise<KycVerificationResult> {
  const partnerId = process.env.SMILE_ID_PARTNER_ID;
  const apiKey = process.env.SMILE_ID_API_KEY;
  const baseUrl =
    process.env.SMILE_ID_BASE_URL ?? "https://testapi.smileidentity.com/v1";

  if (!partnerId || !apiKey) {
    throw new Error("Smile ID credentials (SMILE_ID_PARTNER_ID, SMILE_ID_API_KEY) are not configured.");
  }

  const [firstName, ...rest] = input.fullName.trim().split(/\s+/);
  const lastName = rest.length > 0 ? rest[rest.length - 1] : firstName;
  const jobRef = `SMILE-${input.idType.toUpperCase()}-${Date.now()}`;

  const response = await fetch(`${baseUrl}/id_verification`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      partner_id: partnerId,
      signature: apiKey,
      timestamp: new Date().toISOString(),
      country: "NG",
      id_type: input.idType === "nin" ? "NIN_V2" : "BVN",
      id_number: input.idNumber,
      first_name: firstName,
      last_name: lastName,
      dob: input.dob ?? undefined,
      phone_number: input.phone ?? undefined,
      partner_params: {
        job_id: jobRef,
        user_id: jobRef,
        job_type: 5,
      },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const body = (await response.json().catch(() => ({}))) as {
    ResultCode?: string;
    ResultText?: string;
    FullName?: string;
    SmileJobID?: string;
  };

  // Smile ID ResultCode "1012" = Verified, "1013" = Exact Match
  const verified =
    response.ok && (body.ResultCode === "1012" || body.ResultCode === "1013");

  return {
    verified,
    provider: "smile_id",
    reference: body.SmileJobID ?? jobRef,
    matchedName: body.FullName,
    rawStatus: body.ResultCode ?? String(response.status),
    reason: verified ? undefined : body.ResultText ?? "Identity verification failed with Smile ID.",
  };
}

/**
 * Verifies a Nigerian NIN or BVN via Prembly or Smile ID.
 * Never logs raw NIN/BVN values (NDPR compliance).
 */
export async function verifyNigerianIdentity(
  input: KycVerificationInput
): Promise<KycVerificationResult> {
  const provider = (process.env.KYC_PROVIDER ?? "prembly").toLowerCase() as KycProviderName;
  const masked = maskIdentifier(input.idNumber);

  if (provider !== "prembly" && provider !== "smile_id") {
    throw new Error(`Unsupported KYC_PROVIDER: ${provider}`);
  }

  console.info(
    `[KYC] Verifying ${input.idType.toUpperCase()} (${masked}) via ${provider}`
  );

  if (provider === "smile_id") {
    return verifyWithSmileId(input);
  }
  return verifyWithPrembly(input);
}
