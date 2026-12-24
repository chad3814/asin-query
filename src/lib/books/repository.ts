import "server-only";
import { eq } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db";
import {
  editionContributors,
  editions,
  people,
  series,
  works,
} from "@/lib/db/schema";
import type {
  BookFormat,
  ContributorRole,
  EditionRecord,
  ScrapedEdition,
} from "./domain";
import { normalizeNameKey, uniqueNames } from "./normalize";

export interface BookRepository {
  findEditionByAsin(asin: string): Promise<EditionRecord | null>;
  saveEdition(edition: ScrapedEdition): Promise<void>;
}

async function ensureWork(
  db: Database,
  edition: ScrapedEdition,
  now: Date,
): Promise<string> {
  const sourceKey = edition.parentAsin
    ? `parent:${edition.parentAsin}`
    : `asin:${edition.asin}`;

  const [work] = await db
    .insert(works)
    .values({
      sourceKey,
      parentAsin: edition.parentAsin,
      title: edition.title,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: works.sourceKey,
      set: {
        parentAsin: edition.parentAsin,
        title: edition.title,
        updatedAt: now,
      },
    })
    .returning({ id: works.id });

  if (!work) {
    throw new Error("Failed to persist the work.");
  }

  return work.id;
}

async function ensureSeries(
  db: Database,
  name: string,
  now: Date,
): Promise<string> {
  const [row] = await db
    .insert(series)
    .values({
      name,
      normalizedName: normalizeNameKey(name),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: series.normalizedName,
      set: { name, updatedAt: now },
    })
    .returning({ id: series.id });

  if (!row) {
    throw new Error("Failed to persist the series.");
  }

  return row.id;
}

async function ensurePerson(
  db: Database,
  name: string,
  now: Date,
): Promise<string> {
  const [row] = await db
    .insert(people)
    .values({
      name,
      normalizedName: normalizeNameKey(name),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: people.normalizedName,
      set: { name, updatedAt: now },
    })
    .returning({ id: people.id });

  if (!row) {
    throw new Error("Failed to persist a person.");
  }

  return row.id;
}

interface ContributorInput {
  personId: string;
  role: ContributorRole;
  position: number;
}

function editionValues(edition: ScrapedEdition) {
  return {
    title: edition.title,
    subtitle: edition.subtitle,
    format: edition.format as BookFormat,
    description: edition.description,
    coverUrl: edition.coverUrl,
    purchaseUrl: edition.purchaseUrl,
    source: edition.source,
    sourceUrl: edition.sourceUrl,
    publisher: edition.publisher,
    publishedAt: edition.publishedAt,
    language: edition.language,
    pageCount: edition.pageCount,
    durationSeconds: edition.durationSeconds,
    fileSize: edition.fileSize,
    weightValue: edition.weight?.value ?? null,
    weightUnit: edition.weight?.unit ?? null,
    dimensionsLength: edition.dimensions?.length ?? null,
    dimensionsWidth: edition.dimensions?.width ?? null,
    dimensionsHeight: edition.dimensions?.height ?? null,
    dimensionsUnit: edition.dimensions?.unit ?? null,
    isbn10: edition.isbn10,
    isbn13: edition.isbn13,
    seriesPosition: edition.series?.position ?? null,
  };
}

export const bookRepository: BookRepository = {
  async findEditionByAsin(asin: string): Promise<EditionRecord | null> {
    const row = await getDb().query.editions.findFirst({
      where: eq(editions.asin, asin),
      with: {
        work: true,
        series: true,
        contributors: {
          with: {
            person: true,
          },
        },
      },
    });

    if (!row) {
      return null;
    }

    const sortedContributors = [...row.contributors].sort((left, right) => {
      if (left.role !== right.role) {
        return left.role === "author" ? -1 : 1;
      }
      return left.position - right.position;
    });

    return {
      asin: row.asin,
      title: row.title,
      subtitle: row.subtitle,
      format: row.format,
      description: row.description,
      coverUrl: row.coverUrl,
      purchaseUrl: row.purchaseUrl,
      source: row.source,
      sourceUrl: row.sourceUrl,
      publisher: row.publisher,
      publishedAt: row.publishedAt,
      language: row.language,
      authors: sortedContributors
        .filter((contributor) => contributor.role === "author")
        .map((contributor) => ({
          id: contributor.person.id,
          name: contributor.person.name,
        })),
      narrators: sortedContributors
        .filter((contributor) => contributor.role === "narrator")
        .map((contributor) => ({
          id: contributor.person.id,
          name: contributor.person.name,
        })),
      pageCount: row.pageCount,
      durationSeconds: row.durationSeconds,
      fileSize: row.fileSize,
      weight:
        row.weightValue !== null && row.weightUnit
          ? { value: row.weightValue, unit: row.weightUnit }
          : null,
      dimensions:
        row.dimensionsLength !== null &&
        row.dimensionsWidth !== null &&
        row.dimensionsHeight !== null &&
        row.dimensionsUnit
          ? {
              length: row.dimensionsLength,
              width: row.dimensionsWidth,
              height: row.dimensionsHeight,
              unit: row.dimensionsUnit,
            }
          : null,
      isbn10: row.isbn10,
      isbn13: row.isbn13,
      series:
        row.series && row.seriesId
          ? {
              id: row.series.id,
              name: row.series.name,
              position: row.seriesPosition,
            }
          : null,
      work: {
        id: row.work.id,
        parentAsin: row.work.parentAsin,
        title: row.work.title,
      },
      fetchedAt: row.fetchedAt,
    };
  },

  async saveEdition(edition: ScrapedEdition): Promise<void> {
    const db = getDb();
    const now = new Date();
    const workId = await ensureWork(db, edition, now);
    const seriesId = edition.series ? await ensureSeries(db, edition.series.name, now) : null;

    const authorNames = uniqueNames(edition.authors);
    const narratorNames = uniqueNames(edition.narrators);
    const personIds = new Map<string, string>();

    for (const name of [...authorNames, ...narratorNames]) {
      const key = normalizeNameKey(name);
      if (!personIds.has(key)) {
        personIds.set(key, await ensurePerson(db, name, now));
      }
    }

    const contributors: ContributorInput[] = [
      ...authorNames.map((name, position) => ({
        personId: personIds.get(normalizeNameKey(name)) ?? "",
        role: "author" as const,
        position,
      })),
      ...narratorNames.map((name, position) => ({
        personId: personIds.get(normalizeNameKey(name)) ?? "",
        role: "narrator" as const,
        position,
      })),
    ];

    if (contributors.some((contributor) => !contributor.personId)) {
      throw new Error("Failed to resolve a contributor id.");
    }

    const values = editionValues(edition);

    await db.transaction(async (tx) => {
      await tx
        .insert(editions)
        .values({
          asin: edition.asin,
          workId,
          seriesId,
          ...values,
          fetchedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: editions.asin,
          set: {
            workId,
            seriesId,
            ...values,
            fetchedAt: now,
            updatedAt: now,
          },
        });

      await tx
        .delete(editionContributors)
        .where(eq(editionContributors.editionAsin, edition.asin));

      if (contributors.length > 0) {
        await tx.insert(editionContributors).values(
          contributors.map((contributor) => ({
            editionAsin: edition.asin,
            ...contributor,
          })),
        );
      }
    });
  },
};
