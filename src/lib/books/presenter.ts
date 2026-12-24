import type { EditionRecord } from "./domain";

export function editionToApiEdition(edition: EditionRecord) {
  return {
    asin: edition.asin,
    title: edition.title,
    subtitle: edition.subtitle,
    format: edition.format,
    authors: edition.authors,
    narrators: edition.narrators,
    series: edition.series,
    work: edition.work,
    publisher: edition.publisher,
    publishedAt: edition.publishedAt,
    language: edition.language,
    isbn10: edition.isbn10,
    isbn13: edition.isbn13,
    pageCount: edition.pageCount,
    durationSeconds: edition.durationSeconds,
    fileSize: edition.fileSize,
    dimensions: edition.dimensions,
    weight: edition.weight,
    description: edition.description,
    coverUrl: edition.coverUrl,
    purchaseUrl: edition.purchaseUrl,
    source: {
      name: edition.source,
      url: edition.sourceUrl,
    },
  };
}
