export const BOOK_FORMATS = [
  "kindle",
  "audible",
  "hardcover",
  "paperback",
  "mass_market_paperback",
  "other",
] as const;

export type BookFormat = (typeof BOOK_FORMATS)[number];

export const CONTRIBUTOR_ROLES = ["author", "narrator"] as const;

export type ContributorRole = (typeof CONTRIBUTOR_ROLES)[number];

export const FORMAT_LABELS: Record<BookFormat, string> = {
  kindle: "Kindle Edition",
  audible: "Audible Audiobook",
  hardcover: "Hardcover",
  paperback: "Paperback",
  mass_market_paperback: "Mass Market Paperback",
  other: "Other format",
};

export interface Dimensions {
  length: number;
  width: number;
  height: number;
  unit: string;
}

export interface Weight {
  value: number;
  unit: string;
}

export interface SeriesInput {
  name: string;
  position: number | null;
}

/** A normalized edition as returned by a metadata source, before persistence. */
export interface ScrapedEdition {
  asin: string;
  title: string;
  subtitle: string | null;
  format: BookFormat;
  description: string | null;
  coverUrl: string | null;
  purchaseUrl: string;
  source: string;
  sourceUrl: string;
  publisher: string | null;
  publishedAt: string | null;
  language: string | null;
  authors: string[];
  narrators: string[];
  pageCount: number | null;
  durationSeconds: number | null;
  fileSize: string | null;
  weight: Weight | null;
  dimensions: Dimensions | null;
  isbn10: string | null;
  isbn13: string | null;
  series: SeriesInput | null;
  parentAsin: string | null;
}

export interface PersonRef {
  id: string;
  name: string;
}

export interface SeriesRef {
  id: string;
  name: string;
}

export interface WorkRef {
  id: string;
  parentAsin: string | null;
  title: string;
}

/** A persisted edition with stable ids for works, people, and series. */
export interface EditionRecord {
  asin: string;
  title: string;
  subtitle: string | null;
  format: BookFormat;
  description: string | null;
  coverUrl: string | null;
  purchaseUrl: string;
  source: string;
  sourceUrl: string;
  publisher: string | null;
  publishedAt: string | null;
  language: string | null;
  authors: PersonRef[];
  narrators: PersonRef[];
  pageCount: number | null;
  durationSeconds: number | null;
  fileSize: string | null;
  weight: Weight | null;
  dimensions: Dimensions | null;
  isbn10: string | null;
  isbn13: string | null;
  series: (SeriesRef & { position: number | null }) | null;
  work: WorkRef;
  fetchedAt: Date;
}

export type CacheStatus = "hit" | "live" | "stale";

export interface BookLookupResult {
  edition: EditionRecord;
  cacheStatus: CacheStatus;
}
