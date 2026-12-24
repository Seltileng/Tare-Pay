import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodTypeAny, type infer as ZodInfer } from "zod";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, status: number = 200, headers?: HeadersInit) {
  return NextResponse.json({ ok: true, data }, { status, headers });
}

export function getClientIp(request: NextRequest | Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || null;
}

/**
 * Extracts idempotency key from header (`Idempotency-Key` / `x-idempotency-key`)
 * or falls back to a validated body reference when provided.
 */
export function resolveIdempotencyKey(
  request: NextRequest | Request,
  bodyReference?: string
): string {
  const headerKey =
    request.headers.get("idempotency-key")?.trim() ||
    request.headers.get("x-idempotency-key")?.trim();
  const key = headerKey || bodyReference?.trim();

  if (!key || key.length < 4 || key.length > 128) {
    throw new ApiError(
      400,
      "MISSING_IDEMPOTENCY_KEY",
      "A valid Idempotency-Key header (or reference field, 4-128 chars) is required for this operation."
    );
  }

  return key;
}

export async function parseJsonBody<TSchema extends ZodTypeAny>(
  request: Request,
  schema: TSchema
): Promise<ZodInfer<TSchema>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  return schema.parse(raw);
}

interface PostgresLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function isPostgresLikeError(err: unknown): err is PostgresLikeError {
  return (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string"
  );
}

export function handleRouteError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed.",
          details: error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  if (isPostgresLikeError(error)) {
    const pgCode = error.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "CONFLICT",
            message: "A record with the same unique identifier already exists.",
          },
        },
        { status: 409 }
      );
    }
    if (pgCode === "42501") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: error.message || "Operation not permitted.",
          },
        },
        { status: 403 }
      );
    }
    if (pgCode === "P0002") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: error.message || "Requested resource was not found.",
          },
        },
        { status: 404 }
      );
    }
    if (pgCode === "23514" || pgCode === "22023" || pgCode === "23503") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "BUSINESS_RULE_VIOLATION",
            message: error.message || "Business rule validation failed.",
          },
        },
        { status: 422 }
      );
    }
  }

  console.error("[TarePay API Error]", error);

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 }
  );
}
