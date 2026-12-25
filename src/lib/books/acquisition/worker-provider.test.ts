import { describe, expect, it, vi } from "vitest";
import type { ScrapedEdition } from "../domain";
import { BookSourceError, InvalidAsinError } from "../errors";
import {
  AcquisitionWorkerProvider,
  DEFAULT_WORKER_TIMEOUT_MS,
  readAcquisitionWorkerConfig,
  type WorkerFetch,
} from "./worker-provider";

const TOKEN = "x".repeat(32);
const WORKER_A = "https://worker-a.example";
const WORKER_B = "https://worker-b.example";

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

function provider(workers: string[], fetchImpl: WorkerFetch) {
  return new AcquisitionWorkerProvider({
    urls: workers,
    token: TOKEN,
    timeoutMs: 5_000,
    fetchImpl,
  });
}

function successResponse(overrides: Partial<ScrapedEdition> = {}): Response {
  return Response.json({ edition: edition(overrides) });
}

function errorResponse(status: number, code: string, message = "failed"): Response {
  return Response.json({ error: { code, message } }, { status });
}

describe("readAcquisitionWorkerConfig", () => {
  it("returns null without worker URLs", () => {
    expect(readAcquisitionWorkerConfig({})).toBeNull();
    expect(readAcquisitionWorkerConfig({ ACQUISITION_WORKER_URLS: "  " })).toBeNull();
  });

  it("parses, normalizes, and deduplicates worker URLs", () => {
    const config = readAcquisitionWorkerConfig({
      ACQUISITION_WORKER_URLS: " https://worker-a.example/ , https://worker-b.example/base/ , https://worker-a.example ",
      ACQUISITION_WORKER_TOKEN: TOKEN,
      ACQUISITION_WORKER_TIMEOUT_MS: "9000",
    });

    expect(config).toEqual({
      urls: [WORKER_A, "https://worker-b.example/base"],
      token: TOKEN,
      timeoutMs: 9000,
    });
  });

  it("uses the default timeout", () => {
    const config = readAcquisitionWorkerConfig({
      ACQUISITION_WORKER_URLS: WORKER_A,
      ACQUISITION_WORKER_TOKEN: TOKEN,
    });

    expect(config?.timeoutMs).toBe(DEFAULT_WORKER_TIMEOUT_MS);
  });

  it("requires a long token when workers are configured", () => {
    expect(() =>
      readAcquisitionWorkerConfig({ ACQUISITION_WORKER_URLS: WORKER_A }),
    ).toThrow(/ACQUISITION_WORKER_TOKEN/);
    expect(() =>
      readAcquisitionWorkerConfig({
        ACQUISITION_WORKER_URLS: WORKER_A,
        ACQUISITION_WORKER_TOKEN: "short",
      }),
    ).toThrow(/ACQUISITION_WORKER_TOKEN/);
  });

  it("rejects invalid URLs, embedded credentials, and invalid timeouts", () => {
    expect(() =>
      readAcquisitionWorkerConfig({
        ACQUISITION_WORKER_URLS: "ftp://worker.example",
        ACQUISITION_WORKER_TOKEN: TOKEN,
      }),
    ).toThrow(/http and https/);
    expect(() =>
      readAcquisitionWorkerConfig({
        ACQUISITION_WORKER_URLS: "https://user:pass@worker.example",
        ACQUISITION_WORKER_TOKEN: TOKEN,
      }),
    ).toThrow(/credentials/);
    expect(() =>
      readAcquisitionWorkerConfig({
        ACQUISITION_WORKER_URLS: WORKER_A,
        ACQUISITION_WORKER_TOKEN: TOKEN,
        ACQUISITION_WORKER_TIMEOUT_MS: "10",
      }),
    ).toThrow(/ACQUISITION_WORKER_TIMEOUT_MS/);
  });
});

describe("AcquisitionWorkerProvider", () => {
  it("posts the ASIN and bearer token to the first worker", async () => {
    const fetchImpl = vi.fn<WorkerFetch>().mockResolvedValue(successResponse());
    const service = provider([WORKER_A, WORKER_B], fetchImpl);

    const result = await service.fetchEdition(" b0bqggvb4k ");

    expect(result?.asin).toBe("B0BQGGVB4K");
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledWith(
      `${WORKER_A}/v1/acquire`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          authorization: `Bearer ${TOKEN}`,
          "content-type": "application/json",
        }),
        body: JSON.stringify({ asin: "B0BQGGVB4K" }),
      }),
    );
  });

  it("rotates the starting worker between requests", async () => {
    const fetchImpl = vi.fn<WorkerFetch>().mockImplementation(async () => successResponse());
    const service = provider([WORKER_A, WORKER_B], fetchImpl);

    await service.fetchEdition("B0BQGGVB4K");
    await service.fetchEdition("B0BQGGVB4K");
    await service.fetchEdition("B0BQGGVB4K");

    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      `${WORKER_A}/v1/acquire`,
      `${WORKER_B}/v1/acquire`,
      `${WORKER_A}/v1/acquire`,
    ]);
  });

  it("fails over to the next worker on a source error", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi
      .fn<WorkerFetch>()
      .mockResolvedValueOnce(errorResponse(502, "source_unavailable", "Amazon blocked the request."))
      .mockResolvedValueOnce(successResponse());
    const service = provider([WORKER_A, WORKER_B], fetchImpl);

    const result = await service.fetchEdition("B0BQGGVB4K");

    expect(result?.title).toBe("Bookshops & Bonedust");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledOnce();
    expect(warnSpy.mock.calls[0]?.[0]).toContain("book.worker.failed");
    expect(warnSpy.mock.calls[0]?.[0]).toContain(WORKER_A);
  });

  it("fails over when a worker is unreachable or returns invalid data", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi
      .fn<WorkerFetch>()
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce(Response.json({ edition: { asin: 123 } }))
      .mockResolvedValueOnce(successResponse());
    const service = provider([WORKER_A, WORKER_B, "https://worker-c.example"], fetchImpl);

    const result = await service.fetchEdition("B0BQGGVB4K");

    expect(result?.asin).toBe("B0BQGGVB4K");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });

  it("returns null on a worker's definitive not-found response without trying another worker", async () => {
    const fetchImpl = vi
      .fn<WorkerFetch>()
      .mockResolvedValue(errorResponse(404, "book_not_found"));
    const service = provider([WORKER_A, WORKER_B], fetchImpl);

    await expect(service.fetchEdition("B0BQGGVB4K")).resolves.toBeNull();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("throws a source error when every worker fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi
      .fn<WorkerFetch>()
      .mockResolvedValue(errorResponse(502, "source_unavailable", "upstream failed"));
    const service = provider([WORKER_A, WORKER_B], fetchImpl);

    await expect(service.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid ASINs before making a worker request", async () => {
    const fetchImpl = vi.fn<WorkerFetch>();
    const service = provider([WORKER_A], fetchImpl);

    await expect(service.fetchEdition("bad")).rejects.toBeInstanceOf(InvalidAsinError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not log worker failures through the app logger as errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi.fn<WorkerFetch>().mockResolvedValue(errorResponse(502, "source_unavailable"));

    await expect(provider([WORKER_A], fetchImpl).fetchEdition("B0BQGGVB4K")).rejects.toThrow();

    expect(warnSpy).toHaveBeenCalledOnce();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
