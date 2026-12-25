import type { ApiQuotaSnapshot } from "@/lib/api-keys/usage";
import { consumeApiRequest } from "@/lib/api-keys/usage";
import { parseBearerToken } from "@/lib/api-keys/keys";
import { findActiveApiKeyByToken } from "@/lib/api-keys/service";
import type { BookLookupResult } from "@/lib/books/domain";
import { parseAsin } from "@/lib/books/asin";
import { editionToApiEdition } from "@/lib/books/presenter";
import {
  BookNotFoundError,
  BookSourceError,
  InvalidAsinError,
} from "@/lib/books/errors";
import { getBookService } from "@/lib/books/service";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CACHE_CONTROL = "no-store, max-age=0";

interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

function json(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": CACHE_CONTROL,
      ...headers,
    },
  });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return json(body, status, headers);
}

function quotaHeaders(quota: ApiQuotaSnapshot): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(quota.rateLimitPerMinute),
    "X-RateLimit-Remaining": String(quota.rateRemaining),
    "X-RateLimit-Reset": String(Math.ceil(quota.rateResetAt.getTime() / 1000)),
    "X-Monthly-Quota-Limit": String(quota.monthlyLimit),
    "X-Monthly-Quota-Remaining": String(quota.requestsRemaining),
    "X-Monthly-Quota-Reset": String(Math.ceil(quota.quotaResetAt.getTime() / 1000)),
  };
}

function retryAfterSeconds(until: Date): string {
  return String(Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000)));
}

function unauthorized(message: string): Response {
  return errorResponse(401, "invalid_api_key", message, {
    "WWW-Authenticate": 'Bearer realm="asin-query"',
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ asin: string }> },
): Promise<Response> {
  const { asin: rawAsin } = await params;
  const parsedAsin = parseAsin(rawAsin);

  if (!parsedAsin.ok) {
    return errorResponse(400, "invalid_asin", parsedAsin.error);
  }

  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token) {
    return errorResponse(
      401,
      "missing_api_key",
      "Provide an API key using the Authorization: Bearer <key> header.",
      { "WWW-Authenticate": 'Bearer realm="asin-query"' },
    );
  }

  try {
    const apiKey = await findActiveApiKeyByToken(token);

    if (!apiKey) {
      return unauthorized("The API key is invalid or has been revoked.");
    }

    const limit = await consumeApiRequest(apiKey.id);

    if (!limit.allowed) {
      if (limit.reason === "key_unavailable") {
        return unauthorized("The API key is invalid or has been revoked.");
      }

      const quota = limit.quota;
      if (!quota) {
        return unauthorized("The API key is invalid or has been revoked.");
      }

      const headers = quotaHeaders(quota);
      const isQuota = limit.reason === "monthly_quota_exceeded";
      headers["Retry-After"] = retryAfterSeconds(
        isQuota ? quota.quotaResetAt : quota.rateResetAt,
      );

      return errorResponse(
        429,
        limit.reason,
        isQuota
          ? "This API key has used its monthly request quota."
          : "This API key has exceeded its per-minute request limit.",
        headers,
      );
    }

    const headers = quotaHeaders(limit.quota);
    let lookup: BookLookupResult;

    try {
      lookup = await getBookService().lookup(parsedAsin.asin);
    } catch (error) {
      if (error instanceof BookNotFoundError) {
        return errorResponse(
          404,
          "book_not_found",
          "No edition was found for that ASIN.",
          headers,
        );
      }

      if (error instanceof BookSourceError) {
        return errorResponse(
          502,
          "source_unavailable",
          "The book metadata source is unavailable. Try again shortly.",
          headers,
        );
      }

      if (error instanceof InvalidAsinError) {
        return errorResponse(400, "invalid_asin", error.message, headers);
      }

      throw error;
    }

    return json(
      {
        data: editionToApiEdition(lookup.edition),
        meta: {
          cacheStatus: lookup.cacheStatus,
          fetchedAt: lookup.edition.fetchedAt.toISOString(),
        },
      },
      200,
      headers,
    );
  } catch (error) {
    logger.error("api.book_lookup.failed", "Book lookup API request failed unexpectedly", {
      context: { asin: parsedAsin.asin },
      error,
    });
    return errorResponse(
      500,
      "internal_error",
      "An unexpected error occurred while looking up the edition.",
    );
  }
}
