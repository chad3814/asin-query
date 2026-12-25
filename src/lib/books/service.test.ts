import { describe, expect, it, vi } from "vitest";
import type {
  EditionRecord,
  ScrapedEdition,
} from "./domain";
import {
  BookNotFoundError,
  BookSourceError,
  InvalidAsinError,
} from "./errors";
import type { BookProvider } from "./provider";
import type { BookRepository } from "./repository";
import { BookService, CACHE_TTL_MS } from "./service";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-03-15T12:00:00.000Z");

interface ParsedLog {
  level: string;
  event: string;
  message: string;
  context?: Record<string, string | number | boolean | null>;
  error?: { name: string; message: string; cause?: { name: string; message: string } };
}

function parseLogLine(line: unknown): ParsedLog {
  if (typeof line !== "string") {
    throw new Error("Expected console output to be a JSON string.");
  }
  return JSON.parse(line) as ParsedLog;
}

function scrapedEdition(overrides: Partial<ScrapedEdition> = {}): ScrapedEdition {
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

function recordFromScraped(edition: ScrapedEdition, fetchedAt: Date): EditionRecord {
  return {
    asin: edition.asin,
    title: edition.title,
    subtitle: edition.subtitle,
    format: edition.format,
    description: edition.description,
    coverUrl: edition.coverUrl,
    purchaseUrl: edition.purchaseUrl,
    source: edition.source,
    sourceUrl: edition.sourceUrl,
    publisher: edition.publisher,
    publishedAt: edition.publishedAt,
    language: edition.language,
    authors: edition.authors.map((name) => ({ id: `person:${name.toLowerCase()}`, name })),
    narrators: edition.narrators.map((name) => ({
      id: `person:${name.toLowerCase()}`,
      name,
    })),
    pageCount: edition.pageCount,
    durationSeconds: edition.durationSeconds,
    fileSize: edition.fileSize,
    weight: edition.weight,
    dimensions: edition.dimensions,
    isbn10: edition.isbn10,
    isbn13: edition.isbn13,
    series: edition.series
      ? { id: `series:${edition.series.name}`, ...edition.series }
      : null,
    work: {
      id: `work:${edition.parentAsin ?? edition.asin}`,
      parentAsin: edition.parentAsin,
      title: edition.title,
    },
    fetchedAt,
  };
}

function setup(initialFetchTime: Date | null = null) {
  const store = new Map<string, EditionRecord>();
  let fetchedAt = initialFetchTime;

  if (initialFetchTime) {
    store.set("B0BQGGVB4K", recordFromScraped(scrapedEdition(), initialFetchTime));
  }

  const repository: BookRepository = {
    async findEditionByAsin(asin) {
      return store.get(asin) ?? null;
    },
    async saveEdition(edition) {
      store.set(edition.asin, recordFromScraped(edition, fetchedAt ?? NOW));
    },
  };

  const fetchEdition = vi.fn<BookProvider["fetchEdition"]>();
  const provider: BookProvider = { id: "test", fetchEdition };
  const service = new BookService({ repository, provider, now: () => NOW });

  return {
    service,
    fetchEdition,
    store,
    repository,
    setFetchedAt: (value: Date) => {
      fetchedAt = value;
    },
  };
}

describe("BookService caching", () => {
  it("returns a fresh cached edition without contacting the provider", async () => {
    const { service, fetchEdition } = setup(new Date(NOW.getTime() - DAY_MS));

    const result = await service.lookup("B0BQGGVB4K");

    expect(result.cacheStatus).toBe("hit");
    expect(result.edition.asin).toBe("B0BQGGVB4K");
    expect(fetchEdition).not.toHaveBeenCalled();
  });

  it("treats an edition exactly at the TTL boundary as stale", async () => {
    const { service, fetchEdition, setFetchedAt } = setup(
      new Date(NOW.getTime() - CACHE_TTL_MS),
    );
    setFetchedAt(NOW);
    fetchEdition.mockResolvedValue(scrapedEdition());

    const result = await service.lookup("B0BQGGVB4K");

    expect(fetchEdition).toHaveBeenCalledOnce();
    expect(result.cacheStatus).toBe("live");
  });

  it("fetches, persists, and returns a live edition on a cache miss", async () => {
    const { service, fetchEdition, store } = setup();
    fetchEdition.mockResolvedValue(scrapedEdition());

    const result = await service.lookup(" b0bqggvb4k ");

    expect(fetchEdition).toHaveBeenCalledWith("B0BQGGVB4K");
    expect(result.cacheStatus).toBe("live");
    expect(result.edition.authors).toEqual([
      { id: "person:travis baldree", name: "Travis Baldree" },
    ]);
    expect(store.get("B0BQGGVB4K")?.fetchedAt).toEqual(NOW);
  });

  it("reuses the same person id when someone is both author and narrator", async () => {
    const { service, fetchEdition } = setup();
    fetchEdition.mockResolvedValue(
      scrapedEdition({
        format: "audible",
        asin: "B0BVKT64RG",
        authors: ["Travis Baldree"],
        narrators: ["Travis Baldree"],
        durationSeconds: 30_240,
        pageCount: null,
      }),
    );

    const result = await service.lookup("B0BVKT64RG");

    expect(result.edition.authors[0]).toEqual(result.edition.narrators[0]);
  });

  it("serves stale data when a refresh finds the edition missing", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchedAt = new Date(NOW.getTime() - CACHE_TTL_MS - DAY_MS);
    const { service, fetchEdition } = setup(fetchedAt);
    fetchEdition.mockResolvedValue(null);

    const result = await service.lookup("B0BQGGVB4K");

    expect(result.cacheStatus).toBe("stale");
    expect(result.edition.fetchedAt).toEqual(fetchedAt);
    expect(parseLogLine(warnSpy.mock.calls[0]?.[0])).toMatchObject({
      level: "warn",
      event: "book.lookup.refresh_not_found",
      context: {
        asin: "B0BQGGVB4K",
        provider: "test",
        cacheAgeSeconds: (CACHE_TTL_MS + DAY_MS) / 1000,
      },
    });
  });

  it("serves stale data when the provider fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { service, fetchEdition } = setup(new Date(NOW.getTime() - CACHE_TTL_MS - DAY_MS));
    fetchEdition.mockRejectedValue(new BookSourceError("blocked"));

    const result = await service.lookup("B0BQGGVB4K");

    expect(result.cacheStatus).toBe("stale");
    expect(parseLogLine(warnSpy.mock.calls[0]?.[0])).toMatchObject({
      level: "warn",
      event: "book.lookup.refresh_failed",
      context: {
        asin: "B0BQGGVB4K",
        provider: "test",
        cacheAgeSeconds: (CACHE_TTL_MS + DAY_MS) / 1000,
      },
      error: { name: "BookSourceError", message: "blocked" },
    });
  });

  it("throws book-not-found for an unknown ASIN with no cache", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { service, fetchEdition } = setup();
    fetchEdition.mockResolvedValue(null);

    await expect(service.lookup("B0BQGGVB4K")).rejects.toBeInstanceOf(BookNotFoundError);
    expect(parseLogLine(warnSpy.mock.calls[0]?.[0])).toMatchObject({
      level: "warn",
      event: "book.lookup.not_found",
      context: { asin: "B0BQGGVB4K", provider: "test" },
    });
  });

  it("wraps an unexpected provider failure as a source error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { service, fetchEdition } = setup();
    fetchEdition.mockRejectedValue(new Error("network down"));

    await expect(service.lookup("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(parseLogLine(errorSpy.mock.calls[0]?.[0])).toMatchObject({
      level: "error",
      event: "book.lookup.fetch_failed",
      context: { asin: "B0BQGGVB4K", provider: "test" },
      error: {
        name: "BookSourceError",
        message: "The book metadata source failed.",
        cause: { name: "Error", message: "network down" },
      },
    });
  });

  it("logs a persistence failure after a successful fetch", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { service, fetchEdition, repository } = setup();
    fetchEdition.mockResolvedValue(scrapedEdition());
    vi.spyOn(repository, "saveEdition").mockRejectedValue(new Error("insert failed"));

    await expect(service.lookup("B0BQGGVB4K")).rejects.toThrow("insert failed");
    expect(parseLogLine(errorSpy.mock.calls[0]?.[0])).toMatchObject({
      level: "error",
      event: "book.lookup.persist_failed",
      context: { asin: "B0BQGGVB4K", provider: "test" },
      error: { name: "Error", message: "insert failed" },
    });
  });

  it("rejects invalid ASINs before touching the repository or provider", async () => {
    const { service, fetchEdition } = setup();

    await expect(service.lookup("not-an-asin")).rejects.toBeInstanceOf(InvalidAsinError);
    expect(fetchEdition).not.toHaveBeenCalled();
  });
});
