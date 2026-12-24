import Image from "next/image";
import type { CacheStatus, EditionRecord } from "@/lib/books/domain";
import { FORMAT_LABELS } from "@/lib/books/domain";
import {
  formatCalendarDate,
  formatDateTime,
  formatDimensions,
  formatDuration,
  formatPageCount,
  formatWeight,
} from "@/lib/books/format";

interface BookDetailProps {
  edition: EditionRecord;
  cacheStatus: CacheStatus;
}

const CACHE_LABELS: Record<CacheStatus, string> = {
  hit: "Served from cache",
  live: "Freshly fetched",
  stale: "Stale cache fallback",
};

function sourceLabel(source: string): string {
  return source === "amazon" ? "Amazon" : source;
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function BookDetail({ edition, cacheStatus }: BookDetailProps) {
  const pageCount = formatPageCount(edition.pageCount);
  const duration = formatDuration(edition.durationSeconds);
  const dimensions = formatDimensions(edition.dimensions);
  const weight = formatWeight(edition.weight);
  const published = formatCalendarDate(edition.publishedAt);
  const seriesLine = edition.series
    ? `${edition.series.name}${
        edition.series.position !== null ? ` · Book ${edition.series.position}` : ""
      }`
    : null;

  const detailItems: Array<{ label: string; value: string }> = [
    { label: "Format", value: FORMAT_LABELS[edition.format] },
    { label: "Publisher", value: edition.publisher ?? "" },
    { label: "Published", value: published ?? "" },
    { label: "Language", value: edition.language ?? "" },
    { label: "Series", value: seriesLine ?? "" },
    { label: "Pages", value: pageCount ?? "" },
    { label: "Listening time", value: duration ?? "" },
    { label: "File size", value: edition.fileSize ?? "" },
    { label: "Dimensions", value: dimensions ?? "" },
    { label: "Weight", value: weight ?? "" },
    { label: "ISBN-10", value: edition.isbn10 ?? "" },
    { label: "ISBN-13", value: edition.isbn13 ?? "" },
    { label: "ASIN", value: edition.asin },
  ].filter((item) => item.value.length > 0);

  const peopleById = new Map<string, { name: string; roles: string[] }>();

  for (const author of edition.authors) {
    peopleById.set(author.id, { name: author.name, roles: ["Author"] });
  }
  for (const narrator of edition.narrators) {
    const existing = peopleById.get(narrator.id);
    if (existing) {
      if (!existing.roles.includes("Narrator")) {
        existing.roles.push("Narrator");
      }
    } else {
      peopleById.set(narrator.id, { name: narrator.name, roles: ["Narrator"] });
    }
  }

  const descriptionParagraphs = edition.description
    ? edition.description.split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter(Boolean)
    : [];

  return (
    <article className="grid gap-10 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-14">
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="relative mx-auto aspect-[2/3] w-full max-w-[300px] overflow-hidden rounded-2xl border border-line/80 bg-paper shadow-[0_30px_60px_-28px_rgba(32,41,34,0.55)]">
          {edition.coverUrl ? (
            <>
              <Image
                src={edition.coverUrl}
                alt=""
                aria-hidden="true"
                fill
                sizes="(min-width: 1024px) 300px, 70vw"
                className="scale-110 object-cover opacity-55 blur-2xl"
              />
              <Image
                src={edition.coverUrl}
                alt={`Cover of ${edition.title}`}
                fill
                priority
                sizes="(min-width: 1024px) 300px, 70vw"
                className="object-contain drop-shadow-[0_16px_24px_rgba(20,28,22,0.35)]"
              />
            </>
          ) : (
            <div className="flex h-full flex-col justify-between bg-gradient-to-br from-moss to-[#1f3027] p-6 text-paper">
              <span className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-gold">
                {FORMAT_LABELS[edition.format]}
              </span>
              <span className="font-display text-3xl font-semibold leading-tight">
                {edition.title}
              </span>
              <span className="text-xs uppercase tracking-[0.14em] text-paper/65">
                {edition.authors[0]?.name ?? "Unknown author"}
              </span>
            </div>
          )}
        </div>

        <div className="mx-auto mt-6 max-w-[300px] space-y-3">
          <a
            href={edition.purchaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button-primary w-full"
          >
            View on {sourceLabel(edition.source)}
            <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
              <path
                d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
          <a
            href={edition.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button-secondary w-full text-xs"
          >
            Source page
          </a>
        </div>

        <div className="mx-auto mt-5 max-w-[300px] rounded-2xl border border-line/80 bg-surface/55 px-4 py-3 text-xs leading-5 text-muted">
          <p>
            <span className="font-semibold text-ink">{CACHE_LABELS[cacheStatus]}</span>
            {" · "}
            Refreshed {formatDateTime(edition.fetchedAt)}
          </p>
          <p className="mt-1">
            Data is cached in Postgres for 30 days. {capitalise(edition.source)} page
            content can change.
          </p>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full bg-moss px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-paper">
            {FORMAT_LABELS[edition.format]}
          </span>
          {seriesLine ? (
            <span className="rounded-full border border-gold/50 bg-gold/15 px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-[0.1em] text-[#76560d]">
              {seriesLine}
            </span>
          ) : null}
        </div>

        <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.03] tracking-tight text-ink sm:text-5xl">
          {edition.title}
        </h1>
        {edition.subtitle ? (
          <p className="mt-2 font-display text-2xl leading-snug text-muted">
            {edition.subtitle}
          </p>
        ) : null}

        <div className="mt-6 space-y-2 text-base">
          {edition.authors.length > 0 ? (
            <p>
              <span className="text-muted">by </span>
              <span className="font-semibold text-ink">
                {edition.authors.map((author) => author.name).join(", ")}
              </span>
            </p>
          ) : null}
          {edition.narrators.length > 0 ? (
            <p>
              <span className="text-muted">Narrated by </span>
              <span className="font-semibold text-ink">
                {edition.narrators.map((narrator) => narrator.name).join(", ")}
              </span>
            </p>
          ) : null}
        </div>

        {descriptionParagraphs.length > 0 ? (
          <section className="mt-8 border-t border-line/80 pt-6" aria-labelledby="description-heading">
            <h2
              id="description-heading"
              className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-accent"
            >
              About this edition
            </h2>
            <div className="mt-4 space-y-4 text-[0.97rem] leading-7 text-ink/80">
              {descriptionParagraphs.map((paragraph, index) => (
                <p key={`${paragraph.slice(0, 32)}-${index}`} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-9" aria-labelledby="details-heading">
          <h2
            id="details-heading"
            className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-accent"
          >
            Edition details
          </h2>
          <dl className="mt-4 grid gap-x-10 sm:grid-cols-2">
            {detailItems.map((item) => (
              <div
                key={item.label}
                className="flex items-baseline justify-between gap-4 border-b border-line/70 py-3"
              >
                <dt className="shrink-0 text-xs font-bold uppercase tracking-[0.1em] text-muted">
                  {item.label}
                </dt>
                <dd className="text-right text-sm font-semibold text-ink">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-9 rounded-2xl border border-line/80 bg-surface/55 p-5" aria-labelledby="identifiers-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="identifiers-heading"
                className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-accent"
              >
                API identifiers
              </h2>
              <p className="mt-1.5 text-xs leading-5 text-muted">
                These IDs are stable across editions. One person can hold both an
                author and a narrator role.
              </p>
            </div>
            <code className="rounded-full bg-paper px-3 py-1 font-mono text-[0.7rem] text-ink">
              {edition.asin}
            </code>
          </div>

          <div className="mt-4 space-y-4 text-xs">
            <div>
              <p className="font-bold uppercase tracking-[0.1em] text-muted">Work</p>
              <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2 rounded-xl bg-white/65 px-3 py-2.5">
                <span className="font-semibold text-ink">{edition.work.title}</span>
                <code className="break-all font-mono text-[0.68rem] text-muted">
                  {edition.work.id}
                </code>
              </div>
            </div>

            {peopleById.size > 0 ? (
              <div>
                <p className="font-bold uppercase tracking-[0.1em] text-muted">People</p>
                <ul className="mt-1.5 space-y-1.5">
                  {[...peopleById.entries()].map(([id, person]) => (
                    <li
                      key={id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-white/65 px-3 py-2.5"
                    >
                      <span className="font-semibold text-ink">
                        {person.name}
                        <span className="ml-2 font-normal text-muted">
                          {person.roles.join(" · ")}
                        </span>
                      </span>
                      <code className="break-all font-mono text-[0.68rem] text-muted">{id}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {edition.series ? (
              <div>
                <p className="font-bold uppercase tracking-[0.1em] text-muted">Series</p>
                <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2 rounded-xl bg-white/65 px-3 py-2.5">
                  <span className="font-semibold text-ink">
                    {edition.series.name}
                    {edition.series.position !== null
                      ? ` · Book ${edition.series.position}`
                      : ""}
                  </span>
                  <code className="break-all font-mono text-[0.68rem] text-muted">
                    {edition.series.id}
                  </code>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </article>
  );
}
