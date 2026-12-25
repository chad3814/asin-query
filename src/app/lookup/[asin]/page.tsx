import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BookDetail } from "@/components/book-detail";
import { LookupForm } from "@/components/lookup-form";
import { parseAsin } from "@/lib/books/asin";
import type { BookLookupResult } from "@/lib/books/domain";
import {
  BookNotFoundError,
  BookSourceError,
} from "@/lib/books/errors";
import { formatDateTime } from "@/lib/books/format";
import { getBookService } from "@/lib/books/service";
import { requireUser } from "@/lib/auth/guard";
import {
  WEB_LOOKUP_RATE_LIMIT_PER_MINUTE,
  WEB_LOOKUP_WINDOW_MS,
} from "@/lib/limits";
import {
  consumeRateLimit,
  webLookupRateLimitKey,
} from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

interface LookupPageProps {
  params: Promise<{ asin: string }>;
}

export const maxDuration = 30;

export async function generateMetadata({ params }: LookupPageProps): Promise<Metadata> {
  const { asin } = await params;
  const parsed = parseAsin(asin);

  return {
    title: parsed.ok ? `${parsed.asin} edition` : "Edition lookup",
  };
}

interface LookupNoticeProps {
  asin: string;
  title: string;
  children: ReactNode;
  showRetry?: boolean;
  retryAt?: Date;
}

function LookupNotice({ asin, title, children, showRetry = false, retryAt }: LookupNoticeProps) {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-7 sm:p-10">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
          <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
            <path
              d="M12 8v5m0 3.5v.1M10.3 4.2 3.2 16.5A1.8 1.8 0 0 0 4.8 19h14.4a1.8 1.8 0 0 0 1.6-2.5L13.7 4.2a2 2 0 0 0-3.4 0Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <p className="eyebrow mt-6">Lookup unavailable</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-4 space-y-3 text-sm leading-6 text-muted">{children}</div>
        {showRetry && retryAt ? (
          <p className="mt-4 rounded-xl border border-line bg-paper/60 px-4 py-3 text-sm font-medium text-ink">
            Your next web lookup window opens at{" "}
            <span className="font-bold">{formatDateTime(retryAt)}</span>.
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap gap-3">
          {showRetry ? (
            <a href={`/lookup/${asin}`} className="button-primary">
              Try again
            </a>
          ) : null}
          <Link href="/dashboard" className="button-secondary">
            Back to dashboard
          </Link>
        </div>
        <div className="mt-8 border-t border-line/80 pt-6">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            Look up a different ASIN
          </p>
          <LookupForm compact />
        </div>
      </div>
    </div>
  );
}

type LookupOutcome =
  | { kind: "ok"; result: BookLookupResult }
  | { kind: "not_found" }
  | { kind: "source_error" };

async function loadLookup(asin: string): Promise<LookupOutcome> {
  try {
    const result = await getBookService().lookup(asin);
    return { kind: "ok", result };
  } catch (error) {
    if (error instanceof BookNotFoundError) {
      return { kind: "not_found" };
    }
    if (error instanceof BookSourceError) {
      return { kind: "source_error" };
    }
    logger.error("lookup.page_failed", "Edition lookup page failed unexpectedly", {
      context: { asin },
      error,
    });
    throw error;
  }
}

export default async function LookupPage({ params }: LookupPageProps) {
  const { asin: rawAsin } = await params;
  const parsed = parseAsin(rawAsin);

  if (!parsed.ok) {
    notFound();
  }

  const asin = parsed.asin;
  const user = await requireUser(`/lookup/${asin}`);
  const rate = await consumeRateLimit({
    key: webLookupRateLimitKey(user.id),
    limit: WEB_LOOKUP_RATE_LIMIT_PER_MINUTE,
    windowMs: WEB_LOOKUP_WINDOW_MS,
  });

  if (!rate.allowed) {
    return (
      <div className="site-container py-10 sm:py-14">
        <LookupNotice
          asin={asin}
          title="Too many lookups in a row"
          showRetry
          retryAt={rate.resetAt}
        >
          <p>
            Web lookups are limited to {WEB_LOOKUP_RATE_LIMIT_PER_MINUTE} per minute
            to keep scraping and database work predictable. Your API keys have their
            own separate limits.
          </p>
        </LookupNotice>
      </div>
    );
  }

  const outcome = await loadLookup(asin);

  if (outcome.kind === "not_found") {
    return (
      <div className="site-container py-10 sm:py-14">
        <LookupNotice asin={asin} title="No edition found for that ASIN">
          <p>
            Amazon did not return a product page for{" "}
            <span className="font-mono font-semibold text-ink">{asin}</span>. Check
            that the ASIN is complete and correct. Kindle, Audible, hardcover, and
            paperback editions all have their own ASINs.
          </p>
          <p>
            ASINs are exactly 10 letters or digits. ISBN-13 values are not accepted;
            use the edition’s ASIN, or its ISBN-10 when the ASIN is the ISBN-10.
          </p>
        </LookupNotice>
      </div>
    );
  }

  if (outcome.kind === "source_error") {
    return (
      <div className="site-container py-10 sm:py-14">
        <LookupNotice asin={asin} title="The book source is unavailable" showRetry>
          <p>
            We could not read the Amazon product page for{" "}
            <span className="font-mono font-semibold text-ink">{asin}</span> right
            now. Nothing was saved to the cache, so trying again later is safe.
          </p>
          <p>
            If another edition of this book is already cached, it will still be
            available for its own ASIN.
          </p>
        </LookupNotice>
      </div>
    );
  }

  const { result } = outcome;

  return (
    <div className="site-container py-10 sm:py-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Edition lookup</p>
          <nav className="mt-3 text-sm text-muted" aria-label="Breadcrumb">
            <Link href="/dashboard" className="transition hover:text-accent">
              Dashboard
            </Link>
            <span className="mx-2 text-line">/</span>
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink">
              {asin}
            </span>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface/70 px-3 py-1.5 text-xs font-semibold text-muted">
            {result.cacheStatus === "hit"
              ? "Cached result"
              : result.cacheStatus === "live"
                ? "Fetched just now"
                : "Showing older cached data"}
          </span>
        </div>
      </div>

      <BookDetail edition={result.edition} cacheStatus={result.cacheStatus} />

      <div className="mt-14 grid gap-6 border-t border-line/80 pt-8 lg:grid-cols-[1fr_1fr]">
        <div className="card p-6">
          <p className="eyebrow">Another ASIN</p>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            Look up a different edition
          </h2>
          <div className="mt-4">
            <LookupForm compact />
          </div>
        </div>
        <div className="rounded-3xl border border-line/80 bg-surface/55 p-6">
          <p className="eyebrow">Use this from code</p>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            The same record is available as JSON.
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Create an API key in your dashboard, then request the endpoint below.
            Every key has a monthly quota and a per-minute rate limit.
          </p>
          <code className="mt-4 block overflow-x-auto rounded-xl border border-line bg-white/75 px-3.5 py-3 font-mono text-[0.72rem] text-ink">
            GET /api/v1/books/{asin}
          </code>
          <Link href="/docs" className="link-quiet mt-4 inline-block text-sm">
            Read the API docs →
          </Link>
        </div>
      </div>
    </div>
  );
}
