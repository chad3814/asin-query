import Image from "next/image";
import Link from "next/link";
import type { EditionRecord } from "@/lib/books/domain";
import { FORMAT_LABELS } from "@/lib/books/domain";
import {
  formatDuration,
  formatPageCount,
  formatShortCalendarDate,
} from "@/lib/books/format";

interface HomepageExampleCardProps {
  edition: EditionRecord | null;
}

function abbreviateId(id: string): string {
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

function CardTopBar({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line/80 bg-paper/60 px-5 py-3">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-accent/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-gold/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-moss/70" />
      </div>
      <span className="rounded-full bg-moss-soft px-2.5 py-1 font-mono text-[0.65rem] font-bold uppercase tracking-[0.1em] text-moss">
        {label}
      </span>
    </div>
  );
}

function SyntheticCover() {
  return (
    <div
      className="flex h-40 w-28 shrink-0 flex-col justify-between rounded-lg bg-gradient-to-br from-[#3e5a49] via-[#31493b] to-[#1f3027] p-3 text-paper shadow-[0_18px_30px_-16px_rgba(31,42,36,0.8)] sm:h-48 sm:w-32"
      role="img"
      aria-label="Sample cover of Bookshops & Bonedust"
    >
      <span className="text-[0.55rem] font-bold uppercase tracking-[0.18em] text-gold">
        An audiobook
      </span>
      <span className="font-display text-xl font-semibold leading-tight sm:text-2xl">
        Bookshops &amp; Bonedust
      </span>
      <span className="text-[0.6rem] uppercase tracking-[0.12em] text-paper/65">
        Travis Baldree
      </span>
    </div>
  );
}

function CachedEdition({ edition }: { edition: EditionRecord }) {
  const duration = formatDuration(edition.durationSeconds);
  const pages = formatPageCount(edition.pageCount);
  const lengthItem = duration
    ? { label: "Length", value: duration }
    : pages
      ? { label: "Length", value: pages }
      : edition.fileSize
        ? { label: "File size", value: edition.fileSize }
        : null;
  const published = formatShortCalendarDate(edition.publishedAt);
  const seriesLine = edition.series
    ? `${edition.series.name}${
        edition.series.position !== null ? ` · Book ${edition.series.position}` : ""
      }`
    : null;
  const subtitleLine = seriesLine ?? edition.publisher;
  const authorNames =
    edition.authors.length > 0 ? edition.authors.map((author) => author.name).join(", ") : null;
  const narratorNames =
    edition.narrators.length > 0
      ? edition.narrators.map((narrator) => narrator.name).join(", ")
      : null;

  const detailItems = [
    lengthItem,
    published ? { label: "Published", value: published } : null,
    authorNames ? { label: "Author", value: authorNames } : null,
    narratorNames ? { label: "Narrator", value: narratorNames } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  const narratorIds = new Set(edition.narrators.map((narrator) => narrator.id));
  const dualRolePerson = edition.authors.find((author) => narratorIds.has(author.id)) ?? null;
  const authorIndex = dualRolePerson
    ? edition.authors.findIndex((author) => author.id === dualRolePerson.id)
    : -1;
  const narratorIndex = dualRolePerson
    ? edition.narrators.findIndex((narrator) => narrator.id === dualRolePerson.id)
    : -1;

  return (
    <>
      <div className="flex gap-5">
        <div className="relative h-40 w-28 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-paper shadow-[0_18px_30px_-16px_rgba(31,42,36,0.8)] sm:h-48 sm:w-32">
          {edition.coverUrl ? (
            <>
              <Image
                src={edition.coverUrl}
                alt=""
                aria-hidden="true"
                fill
                sizes="(min-width: 640px) 128px, 112px"
                className="scale-110 object-cover opacity-55 blur-2xl"
              />
              <Image
                src={edition.coverUrl}
                alt={`Cover of ${edition.title}`}
                fill
                priority
                sizes="(min-width: 640px) 128px, 112px"
                className="object-contain drop-shadow-[0_12px_18px_rgba(20,28,22,0.28)]"
              />
            </>
          ) : (
            <SyntheticCover />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-accent">
            {FORMAT_LABELS[edition.format]}
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">
            <Link
              href={`/lookup/${edition.asin}`}
              className="transition-colors hover:text-accent"
            >
              {edition.title}
            </Link>
          </h2>
          {subtitleLine ? <p className="mt-1.5 text-sm text-muted">{subtitleLine}</p> : null}

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {detailItems.map((item) => (
              <div key={item.label}>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                  {item.label}
                </dt>
                <dd className="mt-0.5 font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {dualRolePerson && authorIndex >= 0 && narratorIndex >= 0 ? (
        <div className="mt-6 rounded-2xl border border-line/80 bg-paper/55 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted">
                One person, two roles
              </p>
              <p className="mt-1.5 font-mono text-xs text-ink">
                authors[{authorIndex}].id === narrators[{narratorIndex}].id
              </p>
            </div>
            <span className="rounded-full bg-moss px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-[0.1em] text-paper">
              Same UUID
            </span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-surface px-3 py-2.5">
              <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">
                Author
              </p>
              <p
                className="mt-1 font-mono text-[0.68rem] text-moss"
                title={dualRolePerson.id}
              >
                {abbreviateId(dualRolePerson.id)}
              </p>
            </div>
            <div className="rounded-xl bg-surface px-3 py-2.5">
              <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">
                Narrator
              </p>
              <p
                className="mt-1 font-mono text-[0.68rem] text-moss"
                title={dualRolePerson.id}
              >
                {abbreviateId(dualRolePerson.id)}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <Link
        href={`/lookup/${edition.asin}`}
        className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-accent transition-colors hover:text-accent-dark"
      >
        Open cached edition <span aria-hidden="true">→</span>
      </Link>
    </>
  );
}

function PreviewEdition() {
  return (
    <>
      <div className="flex gap-5">
        <SyntheticCover />
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-accent">
            Audible Audiobook
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">
            Bookshops &amp; Bonedust
          </h2>
          <p className="mt-1.5 text-sm text-muted">Legends &amp; Lattes</p>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                Length
              </dt>
              <dd className="mt-0.5 font-semibold">8h 24m</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                Published
              </dt>
              <dd className="mt-0.5 font-semibold">Nov 7, 2023</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                Author
              </dt>
              <dd className="mt-0.5 font-semibold">Travis Baldree</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                Narrator
              </dt>
              <dd className="mt-0.5 font-semibold">Travis Baldree</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-line/80 bg-paper/55 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted">
              One person, two roles
            </p>
            <p className="mt-1.5 font-mono text-xs text-ink">
              authors[0].id === narrators[0].id
            </p>
          </div>
          <span className="rounded-full bg-moss px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-[0.1em] text-paper">
            Same UUID
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-surface px-3 py-2.5">
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">
              Author
            </p>
            <p className="mt-1 font-mono text-[0.68rem] text-moss">3f2a…c91d</p>
          </div>
          <div className="rounded-xl bg-surface px-3 py-2.5">
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">
              Narrator
            </p>
            <p className="mt-1 font-mono text-[0.68rem] text-moss">3f2a…c91d</p>
          </div>
        </div>
      </div>
    </>
  );
}

export function HomepageExampleCard({ edition }: HomepageExampleCardProps) {
  return (
    <div className="card overflow-hidden">
      <CardTopBar label={edition ? "Cached record" : "Sample preview"} />
      <div className="p-6 sm:p-7">
        {edition ? <CachedEdition edition={edition} /> : <PreviewEdition />}
      </div>
    </div>
  );
}
