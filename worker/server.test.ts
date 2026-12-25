import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WORKER_ACQUIRE_PATH,
  WORKER_HEALTH_PATH,
  WORKER_SERVICE_NAME,
} from "../src/lib/books/acquisition/contract";
import type { ScrapedEdition } from "../src/lib/books/domain";
import { BookSourceError } from "../src/lib/books/errors";
import type { BookProvider } from "../src/lib/books/provider";
import { createAcquisitionWorkerServer } from "./server";

const TOKEN = "w".repeat(32);
const WORKER_ID = "test-worker";
const servers: Server[] = [];

function edition(overrides: Partial<ScrapedEdition> = {}): ScrapedEdition {
  return {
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
    authors: ["Travis Baldree"],
    narrators: [],
    pageCount: 339,
    durationSeconds: null,
    fileSize: "10.7 MB",
    weight: null,
    dimensions: null,
    isbn10: null,
    isbn13: "9781250886118",
    series: { name: "Legends & Lattes", position: 2 },
    parentAsin: "B0BPRRL6RX",
    ...overrides,
  };
}

async function startServer() {
  const fetchEdition = vi.fn<BookProvider["fetchEdition"]>();
  const provider: BookProvider = { id: "test", fetchEdition };
  const server = createAcquisitionWorkerServer({ provider, token: TOKEN, workerId: WORKER_ID });
  servers.push(server);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test worker did not bind a TCP port.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    fetchEdition,
  };
}

function acquire(
  baseUrl: string,
  options: { token?: string; body?: unknown; contentType?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "content-type": options.contentType ?? "application/json",
  };

  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }

  return fetch(`${baseUrl}${WORKER_ACQUIRE_PATH}`, {
    method: "POST",
    headers,
    body: JSON.stringify(options.body ?? { asin: "B0BQGGVB4K" }),
  });
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        }),
    ),
  );
});

describe("acquisition worker server", () => {
  it("exposes an unauthenticated health check", async () => {
    const { baseUrl } = await startServer();
    const response = await fetch(`${baseUrl}${WORKER_HEALTH_PATH}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      service: WORKER_SERVICE_NAME,
      workerId: WORKER_ID,
    });
  });

  it("requires a valid bearer token", async () => {
    const { baseUrl, fetchEdition } = await startServer();
    const missing = await acquire(baseUrl, { token: undefined });
    const wrong = await acquire(baseUrl, { token: "not-the-token" });

    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(await missing.json()).toMatchObject({ error: { code: "unauthorized" } });
    expect(fetchEdition).not.toHaveBeenCalled();
  });

  it("validates JSON, content type, and ASIN shape", async () => {
    const { baseUrl, fetchEdition } = await startServer();

    const wrongType = await acquire(baseUrl, { token: TOKEN, contentType: "text/plain" });
    expect(wrongType.status).toBe(415);

    const invalidAsin = await acquire(baseUrl, { token: TOKEN, body: { asin: "not-an-asin" } });
    expect(invalidAsin.status).toBe(400);
    expect(await invalidAsin.json()).toMatchObject({ error: { code: "invalid_asin" } });

    const missingAsin = await acquire(baseUrl, { token: TOKEN, body: {} });
    expect(missingAsin.status).toBe(400);

    const badJson = await fetch(`${baseUrl}${WORKER_ACQUIRE_PATH}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
      },
      body: "{not valid json",
    });
    expect(badJson.status).toBe(400);
    expect(await badJson.json()).toMatchObject({ error: { code: "invalid_request" } });
    expect(fetchEdition).not.toHaveBeenCalled();
  });

  it("returns the normalized edition for an authenticated ASIN lookup", async () => {
    const { baseUrl, fetchEdition } = await startServer();
    fetchEdition.mockResolvedValue(edition());

    const response = await acquire(baseUrl, { token: TOKEN, body: { asin: " b0bqggvb4k " } });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      edition: {
        asin: "B0BQGGVB4K",
        title: "Bookshops & Bonedust",
        format: "kindle",
        pageCount: 339,
      },
    });
    expect(fetchEdition).toHaveBeenCalledWith("B0BQGGVB4K");
  });

  it("returns 404 when the source has no edition", async () => {
    const { baseUrl, fetchEdition } = await startServer();
    fetchEdition.mockResolvedValue(null);

    const response = await acquire(baseUrl, { token: TOKEN });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "book_not_found" } });
  });

  it("maps source failures to 502 and logs them", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { baseUrl, fetchEdition } = await startServer();
    fetchEdition.mockRejectedValue(new BookSourceError("Amazon blocked the request."));

    const response = await acquire(baseUrl, { token: TOKEN });

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: {
        code: "source_unavailable",
        message: "Amazon blocked the request.",
      },
    });
    const line = warnSpy.mock.calls[0]?.[0];
    expect(typeof line).toBe("string");
    if (typeof line !== "string") {
      throw new Error("Expected a JSON log line.");
    }
    expect(JSON.parse(line)).toMatchObject({
      level: "warn",
      event: "worker.acquire.failed",
      context: { asin: "B0BQGGVB4K", workerId: WORKER_ID },
      error: { message: "Amazon blocked the request." },
    });
  });

  it("maps unexpected provider errors to 500 and logs them", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { baseUrl, fetchEdition } = await startServer();
    fetchEdition.mockRejectedValue(new Error("bug"));

    const response = await acquire(baseUrl, { token: TOKEN });

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: "internal_error" } });
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it("routes unknown paths and methods correctly", async () => {
    const { baseUrl } = await startServer();

    expect((await fetch(`${baseUrl}/nope`)).status).toBe(404);
    expect(
      (
        await fetch(`${baseUrl}${WORKER_ACQUIRE_PATH}`, {
          headers: { authorization: `Bearer ${TOKEN}` },
        })
      ).status,
    ).toBe(405);
    expect(
      (
        await fetch(`${baseUrl}${WORKER_HEALTH_PATH}`, {
          method: "POST",
        })
      ).status,
    ).toBe(405);
  });

  it("rejects oversized request bodies", async () => {
    const { baseUrl } = await startServer();
    const response = await acquire(baseUrl, {
      token: TOKEN,
      body: { asin: "B0BQGGVB4K", padding: "x".repeat(9_000) },
    });

    expect(response.status).toBe(413);
  });
});
