import "server-only";
import { logger } from "@/lib/logger";
import type { BookFormat, EditionRecord } from "./domain";
import { bookRepository } from "./repository";

export const HOMEPAGE_EXAMPLE_ASIN = "B0BVKT64RG";

const FALLBACK_SAMPLE_RESPONSE = `{
  "data": {
    "asin": "B0BVKT64RG",
    "title": "Bookshops & Bonedust",
    "format": "audible",
    "durationSeconds": 30240,
    "authors": [
      { "id": "3f2a…", "name": "Travis Baldree" }
    ],
    "narrators": [
      { "id": "3f2a…", "name": "Travis Baldree" }
    ],
    "series": {
      "name": "Legends & Lattes",
      "position": null
    }
  },
  "meta": { "cacheStatus": "live" }
}`;

interface HomepageApiSampleData {
  asin: string;
  title: string;
  format: BookFormat;
  durationSeconds?: number;
  pageCount?: number;
  authors: Array<{ id: string; name: string }>;
  narrators: Array<{ id: string; name: string }>;
  series: { name: string; position: number | null } | null;
}

function abbreviateId(id: string): string {
  return `${id.slice(0, 8)}…`;
}

/**
 * Loads the homepage's example edition from the cache. It never fetches Amazon
 * and returns null so the page can render its static preview when the example
 * has not been cached yet.
 */
export async function getHomepageExampleEdition(
  loadEdition: (asin: string) => Promise<EditionRecord | null> = (asin) =>
    bookRepository.findEditionByAsin(asin),
): Promise<EditionRecord | null> {
  try {
    return await loadEdition(HOMEPAGE_EXAMPLE_ASIN);
  } catch (error) {
    logger.warn(
      "homepage.example.load_failed",
      "Could not load the homepage example edition from Postgres",
      {
        context: { asin: HOMEPAGE_EXAMPLE_ASIN },
        error,
      },
    );
    return null;
  }
}

export function buildHomepageApiSample(edition: EditionRecord | null): string {
  if (!edition) {
    return FALLBACK_SAMPLE_RESPONSE;
  }

  const data: HomepageApiSampleData = {
    asin: edition.asin,
    title: edition.title,
    format: edition.format,
    authors: edition.authors.map(({ id, name }) => ({
      id: abbreviateId(id),
      name,
    })),
    narrators: edition.narrators.map(({ id, name }) => ({
      id: abbreviateId(id),
      name,
    })),
    series: edition.series
      ? { name: edition.series.name, position: edition.series.position }
      : null,
  };

  if (edition.durationSeconds !== null) {
    data.durationSeconds = edition.durationSeconds;
  }

  if (edition.pageCount !== null) {
    data.pageCount = edition.pageCount;
  }

  return JSON.stringify(
    {
      data,
      meta: { cacheStatus: "hit" },
    },
    null,
    2,
  );
}
