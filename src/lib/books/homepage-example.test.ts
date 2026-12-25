import { describe, expect, it, vi } from "vitest";
import type { EditionRecord } from "./domain";
import {
  HOMEPAGE_EXAMPLE_ASIN,
  buildHomepageApiSample,
  getHomepageExampleEdition,
} from "./homepage-example";

const AUTHOR_ID = "9d1cf6c0-4a95-4b0e-9f7f-6d0d7e6c9a10";
const SERIES_ID = "1e5a7a86-09d8-4d56-8e8f-9f1a43c1e3b5";
const WORK_ID = "a5be8aa7-8841-4af7-b713-3f41a0a18b7b";

function edition(overrides: Partial<EditionRecord> = {}): EditionRecord {
  return {
    asin: "B0BVKT64RG",
    title: "Bookshops & Bonedust",
    subtitle: null,
    format: "audible",
    description: "A cozy fantasy.",
    coverUrl: "https://m.media-amazon.com/images/I/81Cu4la8EgL._SL1500_.jpg",
    purchaseUrl: "https://www.amazon.com/dp/B0BVKT64RG",
    source: "amazon",
    sourceUrl: "https://www.amazon.com/dp/B0BVKT64RG",
    publisher: "Macmillan Audio",
    publishedAt: "2023-11-07",
    language: "English",
    authors: [{ id: AUTHOR_ID, name: "Travis Baldree" }],
    narrators: [{ id: AUTHOR_ID, name: "Travis Baldree" }],
    pageCount: null,
    durationSeconds: 30_240,
    fileSize: null,
    weight: null,
    dimensions: null,
    isbn10: null,
    isbn13: null,
    series: { id: SERIES_ID, name: "Legends & Lattes", position: null },
    work: {
      id: WORK_ID,
      parentAsin: "B0BPRRL6RX",
      title: "Bookshops & Bonedust",
    },
    fetchedAt: new Date("2026-03-15T11:00:00.000Z"),
    ...overrides,
  };
}

function parseLogLine(line: unknown): {
  level: string;
  event: string;
  context?: { asin?: string };
} {
  if (typeof line !== "string") {
    throw new Error("Expected a JSON log line.");
  }
  return JSON.parse(line) as { level: string; event: string; context?: { asin?: string } };
}

describe("getHomepageExampleEdition", () => {
  it("loads the cached example by ASIN", async () => {
    const record = edition();
    const loadEdition = vi.fn(async () => record);

    await expect(getHomepageExampleEdition(loadEdition)).resolves.toBe(record);
    expect(loadEdition).toHaveBeenCalledWith(HOMEPAGE_EXAMPLE_ASIN);
  });

  it("returns null, without logging, when the example is not cached", async () => {
    const loadEdition = vi.fn(async () => null);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(getHomepageExampleEdition(loadEdition)).resolves.toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("returns null and logs when the cache cannot be read", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const loadEdition = vi.fn(async () => {
      throw new Error("database offline");
    });

    await expect(getHomepageExampleEdition(loadEdition)).resolves.toBeNull();
    const line = parseLogLine(warnSpy.mock.calls[0]?.[0]);
    expect(line).toMatchObject({
      level: "warn",
      event: "homepage.example.load_failed",
      context: { asin: HOMEPAGE_EXAMPLE_ASIN },
    });
  });
});

describe("buildHomepageApiSample", () => {
  it("uses cached edition data and abbreviates its stable IDs", () => {
    const sample = JSON.parse(buildHomepageApiSample(edition())) as {
      data: {
        asin: string;
        title: string;
        format: string;
        durationSeconds?: number;
        pageCount?: number;
        authors: Array<{ id: string; name: string }>;
        narrators: Array<{ id: string; name: string }>;
        series: { name: string; position: number | null } | null;
      };
      meta: { cacheStatus: string };
    };

    expect(sample).toMatchObject({
      data: {
        asin: "B0BVKT64RG",
        title: "Bookshops & Bonedust",
        format: "audible",
        durationSeconds: 30_240,
        authors: [{ id: `${AUTHOR_ID.slice(0, 8)}…`, name: "Travis Baldree" }],
        narrators: [{ id: `${AUTHOR_ID.slice(0, 8)}…`, name: "Travis Baldree" }],
        series: { name: "Legends & Lattes", position: null },
      },
      meta: { cacheStatus: "hit" },
    });
    expect(sample.data).not.toHaveProperty("pageCount");
  });

  it("falls back to the static sample when the example is not cached", () => {
    const sample = JSON.parse(buildHomepageApiSample(null)) as {
      data: { title: string; authors: Array<{ id: string }> };
      meta: { cacheStatus: string };
    };

    expect(sample.data.title).toBe("Bookshops & Bonedust");
    expect(sample.data.authors[0]?.id).toBe("3f2a…");
    expect(sample.meta.cacheStatus).toBe("live");
  });
});
