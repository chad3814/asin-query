import type { Metadata } from "next";
import Link from "next/link";
import {
  API_KEY_MONTHLY_LIMIT,
  API_KEY_RATE_LIMIT_PER_MINUTE,
  MAX_ACTIVE_API_KEYS,
} from "@/lib/limits";

export const metadata: Metadata = {
  title: "API docs",
  description:
    "Reference for the ASIN Query edition lookup API: authentication, request and response shape, limits, caching, and errors.",
};

const curlExample = `curl "https://your-app.vercel.app/api/v1/books/B0BVKT64RG" \\
  -H "Authorization: Bearer aq_live_your_key_here"`;

const responseExample = `{
  "data": {
    "asin": "B0BVKT64RG",
    "title": "Bookshops & Bonedust",
    "subtitle": null,
    "format": "audible",
    "authors": [
      { "id": "9d1cf6c0-4a95-4b0e-9f7f-6d0d7e6c9a10", "name": "Travis Baldree" }
    ],
    "narrators": [
      { "id": "9d1cf6c0-4a95-4b0e-9f7f-6d0d7e6c9a10", "name": "Travis Baldree" }
    ],
    "series": {
      "id": "1e5a7a86-09d8-4d56-8e8f-9f1a43c1e3b5",
      "name": "Legends & Lattes",
      "position": null
    },
    "work": {
      "id": "a5be8aa7-8841-4af7-b713-3f41a0a18b7b",
      "parentAsin": "B0BPRRL6RX",
      "title": "Bookshops & Bonedust"
    },
    "publisher": "Macmillan Audio",
    "publishedAt": "2023-11-07",
    "language": "English",
    "isbn10": null,
    "isbn13": null,
    "pageCount": null,
    "durationSeconds": 30240,
    "fileSize": null,
    "dimensions": null,
    "weight": null,
    "description": "…",
    "coverUrl": "https://m.media-amazon.com/images/I/…",
    "purchaseUrl": "https://www.amazon.com/dp/B0BVKT64RG",
    "source": {
      "name": "amazon",
      "url": "https://www.amazon.com/dp/B0BVKT64RG"
    }
  },
  "meta": {
    "cacheStatus": "hit",
    "fetchedAt": "2026-03-15T11:00:00.000Z"
  }
}`;

const fields = [
  {
    name: "asin",
    type: "string",
    description: "The 10-character identifier that was requested.",
  },
  {
    name: "format",
    type: "string",
    description:
      "One of kindle, audible, hardcover, paperback, mass_market_paperback, or other.",
  },
  {
    name: "authors / narrators",
    type: "{ id, name }[]",
    description:
      "People with stable UUIDs. The same person has the same id in both arrays when they hold both roles.",
  },
  {
    name: "series",
    type: "{ id, name, position } | null",
    description: "Series identity and this edition’s place in it, when known.",
  },
  {
    name: "work",
    type: "{ id, parentAsin, title }",
    description: "The work this edition belongs to. Multiple ASINs can share a work.",
  },
  {
    name: "pageCount",
    type: "number | null",
    description: "Print or Kindle print length in pages.",
  },
  {
    name: "durationSeconds",
    type: "number | null",
    description: "Audio length in seconds for Audible editions.",
  },
  {
    name: "dimensions / weight",
    type: "object | null",
    description:
      "Print-only physical properties. Dimensions contain length, width, height, and unit; weight contains value and unit.",
  },
  {
    name: "source",
    type: "{ name, url }",
    description: "Where the edition metadata was read from.",
  },
  {
    name: "meta.cacheStatus",
    type: "hit | live | stale",
    description:
      "hit means a fresh database cache entry, live means it was fetched on this request, and stale means the refresh failed and an older cached record was returned.",
  },
];

const errors = [
  {
    status: "400",
    code: "invalid_asin",
    meaning: "The ASIN path segment is not exactly 10 letters or digits.",
  },
  {
    status: "401",
    code: "missing_api_key",
    meaning: "No Authorization header was supplied.",
  },
  {
    status: "401",
    code: "invalid_api_key",
    meaning: "The key is malformed, unknown, or has been revoked.",
  },
  {
    status: "404",
    code: "book_not_found",
    meaning: "Amazon returned no product page for the ASIN.",
  },
  {
    status: "429",
    code: "rate_limit_exceeded",
    meaning: "The key’s per-minute request limit was exhausted.",
  },
  {
    status: "429",
    code: "monthly_quota_exceeded",
    meaning: "The key’s monthly request quota was exhausted.",
  },
  {
    status: "502",
    code: "source_unavailable",
    meaning: "The upstream product page could not be read or parsed.",
  },
];

export default function DocsPage() {
  return (
    <div className="site-container py-10 sm:py-14">
      <div className="max-w-3xl">
        <p className="eyebrow">Developer API</p>
        <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">
          ASIN lookups for your backend.
        </h1>
        <p className="mt-5 text-lg leading-8 text-muted">
          One read-only endpoint returns a normalized edition record. Use the
          stable IDs to connect works, editions, series, authors, and narrators in
          your own database.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/dashboard" className="button-primary">
            Create an API key
          </Link>
          <Link href="/sign-up" className="button-secondary">
            Create an account
          </Link>
        </div>
      </div>

      <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0 space-y-8">
          <section className="card p-6 sm:p-8">
            <p className="eyebrow">Endpoint</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-lg bg-moss px-2.5 py-1 font-mono text-xs font-bold text-paper">
                GET
              </span>
              <code className="break-all font-mono text-sm font-semibold text-ink sm:text-base">
                /api/v1/books/&#123;asin&#125;
              </code>
            </div>
            <p className="mt-4 text-sm leading-6 text-muted">
              The only supported query is an ASIN in the path. Search, title
              lookup, and ISBN-13 lookup are intentionally not part of this API.
            </p>

            <h2 className="mt-8 font-display text-2xl font-semibold">Authentication</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Send an API key as a bearer token. Keys are created in the dashboard
              and shown in full only once.
            </p>
            <pre className="code-block mt-4 text-[0.75rem]">
              {"Authorization: Bearer aq_live_your_key_here"}
            </pre>

            <h2 className="mt-8 font-display text-2xl font-semibold">Example request</h2>
            <pre className="code-block mt-4 text-[0.75rem]">{curlExample}</pre>
          </section>

          <section className="card p-6 sm:p-8">
            <p className="eyebrow">Response</p>
            <h2 className="mt-2 font-display text-2xl font-semibold">200 OK</h2>
            <pre className="code-block mt-4 max-h-[34rem] text-[0.7rem]">{responseExample}</pre>
            <p className="mt-4 text-sm leading-6 text-muted">
              All responses are JSON and use{" "}
              <code className="font-mono text-xs text-ink">Cache-Control: no-store</code>.
              Every authenticated response includes quota headers, including 404 and
              502 responses.
            </p>
          </section>

          <section className="card p-6 sm:p-8">
            <p className="eyebrow">Field reference</p>
            <h2 className="mt-2 font-display text-2xl font-semibold">What comes back</h2>
            <div className="mt-6 divide-y divide-line/80">
              {fields.map((field) => (
                <div key={field.name} className="grid gap-1.5 py-4 sm:grid-cols-[150px_150px_1fr] sm:gap-4">
                  <code className="font-mono text-xs font-bold text-ink">{field.name}</code>
                  <code className="font-mono text-[0.68rem] text-muted">{field.type}</code>
                  <p className="text-sm leading-6 text-muted">{field.description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-6 sm:p-8">
            <p className="eyebrow">Errors</p>
            <h2 className="mt-2 font-display text-2xl font-semibold">Error shape</h2>
            <pre className="code-block mt-4 text-[0.75rem]">
              {`{
  "error": {
    "code": "monthly_quota_exceeded",
    "message": "This API key has used its monthly request quota."
  }
}`}
            </pre>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-line/80 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">
                    <th className="py-3 pr-4 font-bold">Status</th>
                    <th className="py-3 pr-4 font-bold">Code</th>
                    <th className="py-3 font-bold">Meaning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {errors.map((error) => (
                    <tr key={`${error.status}-${error.code}`}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-ink">
                        {error.status}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-accent-dark">
                        {error.code}
                      </td>
                      <td className="py-3 leading-6 text-muted">{error.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <section className="card p-5">
            <p className="eyebrow">Limits per key</p>
            <dl className="mt-4 space-y-4">
              <div>
                <dt className="text-xs font-semibold text-muted">Monthly quota</dt>
                <dd className="mt-1 font-display text-3xl font-semibold">
                  {API_KEY_MONTHLY_LIMIT.toLocaleString("en-US")}
                </dd>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Resets at 00:00 UTC on the first of each month.
                </p>
              </div>
              <div className="border-t border-line/80 pt-4">
                <dt className="text-xs font-semibold text-muted">Rate limit</dt>
                <dd className="mt-1 font-display text-3xl font-semibold">
                  {API_KEY_RATE_LIMIT_PER_MINUTE}
                  <span className="text-lg text-muted/65"> / minute</span>
                </dd>
              </div>
              <div className="border-t border-line/80 pt-4">
                <dt className="text-xs font-semibold text-muted">Active keys</dt>
                <dd className="mt-1 font-display text-3xl font-semibold">
                  {MAX_ACTIVE_API_KEYS}
                  <span className="text-lg text-muted/65"> max</span>
                </dd>
              </div>
            </dl>
            <p className="mt-5 text-xs leading-5 text-muted">
              A valid authenticated request consumes one monthly request and one
              rate-limit slot, even if the edition is not found or the source is
              unavailable. Invalid ASINs and bad credentials do not consume quota.
            </p>
            <p className="mt-3 text-xs leading-5 text-muted">
              The signed-in web lookup tool has its own limit of 30 lookups per
              minute per account.
            </p>
          </section>

          <section className="rounded-3xl border border-line/80 bg-surface/55 p-5">
            <p className="eyebrow">Response headers</p>
            <ul className="mt-3 space-y-2 font-mono text-[0.67rem] leading-5 text-ink">
              <li>X-RateLimit-Limit</li>
              <li>X-RateLimit-Remaining</li>
              <li>X-RateLimit-Reset</li>
              <li>X-Monthly-Quota-Limit</li>
              <li>X-Monthly-Quota-Remaining</li>
              <li>X-Monthly-Quota-Reset</li>
            </ul>
            <p className="mt-3 text-xs leading-5 text-muted">
              Reset values are Unix timestamps in seconds. A 429 response also
              includes <code className="font-mono">Retry-After</code>.
            </p>
          </section>

          <section className="rounded-3xl border border-line/80 bg-surface/55 p-5">
            <p className="eyebrow">Cache behavior</p>
            <p className="mt-3 text-xs leading-5 text-muted">
              Editions are cached for 30 days. If a refresh fails, the older cached
              record is returned with{" "}
              <code className="font-mono text-ink">cacheStatus: &quot;stale&quot;</code>.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
