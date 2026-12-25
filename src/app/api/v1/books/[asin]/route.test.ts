import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiQuotaSnapshot } from "@/lib/api-keys/usage";
import type { ActiveApiKey } from "@/lib/api-keys/service";
import type { EditionRecord } from "@/lib/books/domain";
import { BookNotFoundError, BookSourceError } from "@/lib/books/errors";
import type { BookLookupService } from "@/lib/books/service";
import { findActiveApiKeyByToken } from "@/lib/api-keys/service";
import { consumeApiRequest } from "@/lib/api-keys/usage";
import { getBookService } from "@/lib/books/service";
import { GET } from "./route";

vi.mock("@/lib/api-keys/service", () => ({
  findActiveApiKeyByToken: vi.fn(),
}));

vi.mock("@/lib/api-keys/usage", () => ({
  consumeApiRequest: vi.fn(),
}));

vi.mock("@/lib/books/service", () => ({
  getBookService: vi.fn(),
}));

const NOW = new Date();

const ACTIVE_KEY: ActiveApiKey = {
  id: "key-1",
  userId: "user-1",
  name: "Server integration",
};

function quota(overrides: Partial<ApiQuotaSnapshot> = {}): ApiQuotaSnapshot {
  return {
    requestsUsed: 5,
    monthlyLimit: 1000,
    requestsRemaining: 995,
    rateWindowCount: 2,
    rateLimitPerMinute: 30,
    rateRemaining: 28,
    periodStart: new Date("2026-03-01T00:00:00.000Z"),
    rateWindowStart: new Date("2026-03-15T12:00:00.000Z"),
    quotaResetAt: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000),
    rateResetAt: new Date(NOW.getTime() + 60_000),
    ...overrides,
  };
}

const EDITION: EditionRecord = {
  asin: "B0BQGGVB4K",
  title: "Bookshops & Bonedust",
  subtitle: null,
  format: "kindle",
  description: "A cozy fantasy.",
  coverUrl: "https://m.media-amazon.com/images/I/cover.jpg",
  purchaseUrl: "https://www.amazon.com/dp/B0BQGGVB4K",
  source: "amazon",
  sourceUrl: "https://www.amazon.com/dp/B0BQGGVB4K",
  publisher: "Tor Books",
  publishedAt: "2023-11-07",
  language: "English",
  authors: [{ id: "person-1", name: "Travis Baldree" }],
  narrators: [],
  pageCount: 339,
  durationSeconds: null,
  fileSize: "10.7 MB",
  weight: null,
  dimensions: null,
  isbn10: null,
  isbn13: "9781250886118",
  series: { id: "series-1", name: "Legends & Lattes", position: 2 },
  work: { id: "work-1", parentAsin: "B0BPRRL6RX", title: "Bookshops & Bonedust" },
  fetchedAt: new Date("2026-03-15T11:00:00.000Z"),
};

let lookup: ReturnType<typeof vi.fn<BookLookupService["lookup"]>>;

function makeRequest(asin: string, token?: string): Request {
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return new Request(`https://example.test/api/v1/books/${asin}`, { headers });
}

async function callRoute(request: Request, asin: string): Promise<Response> {
  return GET(request, { params: Promise.resolve({ asin }) });
}

beforeEach(() => {
  vi.mocked(findActiveApiKeyByToken).mockReset();
  vi.mocked(consumeApiRequest).mockReset();
  vi.mocked(getBookService).mockReset();

  lookup = vi.fn<BookLookupService["lookup"]>();
  vi.mocked(getBookService).mockReturnValue({ lookup });
  vi.mocked(findActiveApiKeyByToken).mockResolvedValue(ACTIVE_KEY);
  vi.mocked(consumeApiRequest).mockResolvedValue({ allowed: true, quota: quota() });
  lookup.mockResolvedValue({ edition: EDITION, cacheStatus: "live" });
});

describe("GET /api/v1/books/[asin]", () => {
  it("returns the edition and quota headers for a valid request", async () => {
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(response.headers.get("x-ratelimit-limit")).toBe("30");
    expect(response.headers.get("x-ratelimit-remaining")).toBe("28");
    expect(response.headers.get("x-monthly-quota-limit")).toBe("1000");
    expect(response.headers.get("x-monthly-quota-remaining")).toBe("995");

    const body = await response.json();
    expect(body).toMatchObject({
      data: {
        asin: "B0BQGGVB4K",
        title: "Bookshops & Bonedust",
        format: "kindle",
        authors: [{ id: "person-1", name: "Travis Baldree" }],
        narrators: [],
        series: { id: "series-1", name: "Legends & Lattes", position: 2 },
        work: { id: "work-1", parentAsin: "B0BPRRL6RX" },
        pageCount: 339,
        durationSeconds: null,
        dimensions: null,
        weight: null,
        source: { name: "amazon", url: "https://www.amazon.com/dp/B0BQGGVB4K" },
      },
      meta: {
        cacheStatus: "live",
        fetchedAt: "2026-03-15T11:00:00.000Z",
      },
    });
  });

  it("supports stale cache metadata", async () => {
    lookup.mockResolvedValue({ edition: EDITION, cacheStatus: "stale" });
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();
    expect(body.meta.cacheStatus).toBe("stale");
  });

  it("rejects a malformed ASIN before authenticating", async () => {
    const response = await callRoute(makeRequest("not-an-asin"), "not-an-asin");
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ error: { code: "invalid_asin" } });
    expect(findActiveApiKeyByToken).not.toHaveBeenCalled();
    expect(consumeApiRequest).not.toHaveBeenCalled();
  });

  it("requires a bearer token", async () => {
    const response = await callRoute(makeRequest("B0BQGGVB4K"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({ error: { code: "missing_api_key" } });
    expect(response.headers.get("www-authenticate")).toBe('Bearer realm="asin-query"');
    expect(findActiveApiKeyByToken).not.toHaveBeenCalled();
  });

  it("rejects unknown or revoked keys", async () => {
    vi.mocked(findActiveApiKeyByToken).mockResolvedValue(null);
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_bad"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({ error: { code: "invalid_api_key" } });
    expect(consumeApiRequest).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("returns 429 with Retry-After when the per-minute limit is exhausted", async () => {
    vi.mocked(consumeApiRequest).mockResolvedValue({
      allowed: false,
      reason: "rate_limit_exceeded",
      quota: quota({ rateWindowCount: 30, rateRemaining: 0 }),
    });
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body).toMatchObject({ error: { code: "rate_limit_exceeded" } });
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(response.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("returns 429 with a long Retry-After when the monthly quota is exhausted", async () => {
    vi.mocked(consumeApiRequest).mockResolvedValue({
      allowed: false,
      reason: "monthly_quota_exceeded",
      quota: quota({ requestsUsed: 1000, requestsRemaining: 0 }),
    });
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body).toMatchObject({ error: { code: "monthly_quota_exceeded" } });
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(60);
    expect(response.headers.get("x-monthly-quota-remaining")).toBe("0");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("returns 401 when a key disappears between authentication and quota consumption", async () => {
    vi.mocked(consumeApiRequest).mockResolvedValue({
      allowed: false,
      reason: "key_unavailable",
      quota: null,
    });
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    expect(response.status).toBe(401);
  });

  it("maps a missing edition to a 404 and keeps quota headers", async () => {
    lookup.mockRejectedValue(new BookNotFoundError("B0BQGGVB4K"));
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({ error: { code: "book_not_found" } });
    expect(response.headers.get("x-monthly-quota-remaining")).toBe("995");
  });

  it("maps provider failures to a 502", async () => {
    lookup.mockRejectedValue(new BookSourceError("blocked"));
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({ error: { code: "source_unavailable" } });
  });

  it("logs unexpected failures and returns a JSON 500", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    lookup.mockRejectedValue(new Error("database offline"));
    const response = await callRoute(makeRequest("B0BQGGVB4K", "aq_live_valid"), "B0BQGGVB4K");
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: { code: "internal_error" } });
    expect(errorSpy).toHaveBeenCalledOnce();

    const line = errorSpy.mock.calls[0]?.[0];
    expect(typeof line).toBe("string");
    if (typeof line !== "string") {
      throw new Error("Expected a JSON log line.");
    }
    expect(JSON.parse(line)).toMatchObject({
      level: "error",
      event: "api.book_lookup.failed",
      context: { asin: "B0BQGGVB4K" },
      error: { name: "Error", message: "database offline" },
    });
  });
});
