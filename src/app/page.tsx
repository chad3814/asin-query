import Link from "next/link";
import { HomepageExampleCard } from "@/components/homepage-example-card";
import { LookupForm } from "@/components/lookup-form";
import {
  HOMEPAGE_EXAMPLE_ASIN,
  buildHomepageApiSample,
  getHomepageExampleEdition,
} from "@/lib/books/homepage-example";

const examples = [
  { asin: HOMEPAGE_EXAMPLE_ASIN, label: "Audible" },
  { asin: "B0BQGGVB4K", label: "Kindle" },
  { asin: "1250407958", label: "Hardcover" },
  { asin: "1250886104", label: "Paperback" },
];

const features = [
  {
    title: "Editions, not just titles",
    body: "A Kindle file, an audiobook, a hardcover, and a paperback are different records with their own ASINs and their own properties.",
    accent: "01",
  },
  {
    title: "Stable people IDs",
    body: "Authors and narrators are separate entities with one UUID per person. Travis Baldree can be both the author and the narrator of the same edition.",
    accent: "02",
  },
  {
    title: "Postgres-backed cache",
    body: "Every lookup is normalized and saved in Neon Postgres. Fresh editions are served from the cache for 30 days before a refresh.",
    accent: "03",
  },
  {
    title: "Server-to-server ready",
    body: "Create scoped API keys, authenticate with a bearer token, and track usage against a monthly quota and per-minute limit.",
    accent: "04",
  },
];

const formats = [
  {
    name: "Kindle",
    kicker: "Digital edition",
    fields: ["File size", "Print length", "ISBN-13", "Publication date"],
    note: "A lightweight edition record with digital-first fields.",
  },
  {
    name: "Audible",
    kicker: "Audio edition",
    fields: ["Listening length", "Narrator IDs", "Program type", "Publisher"],
    note: "Time-based length and narrator credits live alongside the author credits.",
  },
  {
    name: "Print",
    kicker: "Hardcover & paperback",
    fields: ["Page count", "Dimensions", "Weight", "ISBN-10 and ISBN-13"],
    note: "Physical specifications are parsed only for print editions.",
  },
];

export default async function HomePage() {
  const homepageExample = await getHomepageExampleEdition();
  const sampleResponse = buildHomepageApiSample(homepageExample);

  return (
    <div>
      <section className="site-container pb-20 pt-14 sm:pb-28 sm:pt-20">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="eyebrow">ASIN-first book metadata</p>
            <h1 className="mt-5 max-w-2xl font-display text-5xl font-semibold leading-[0.98] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              One ASIN.
              <br />
              The whole{" "}
              <span className="relative inline-block text-accent">
                edition.
                <svg
                  viewBox="0 0 220 14"
                  className="absolute -bottom-2 left-0 h-3 w-full text-gold/80"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 9c46-8 131-9 216-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-8 max-w-xl text-lg leading-8 text-muted">
              Look up a book edition by ASIN and get the details that make it
              distinct: narrator credits, listening time, page counts, dimensions,
              ISBNs, series position, and a cover. Stored once, cached in Postgres,
              and available through a JSON API.
            </p>

            <div className="mt-9 max-w-xl">
              <div className="card p-4 sm:p-5">
                <p className="mb-3 text-sm font-semibold text-ink">
                  Look up an edition
                </p>
                <LookupForm />
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Lookups use a free account.{" "}
                  <Link href="/sign-up" className="link-quiet">
                    Create one
                  </Link>{" "}
                  to look up editions and generate API keys.
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.15em] text-muted">
                  Try
                </span>
                {examples.map((example) => (
                  <Link
                    key={example.asin}
                    href={`/lookup/${example.asin}`}
                    className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1.5 pl-3 pr-2 text-xs font-semibold text-ink transition hover:border-moss/35 hover:bg-surface"
                  >
                    <span className="font-mono tracking-tight">{example.asin}</span>
                    <span className="rounded-full bg-paper px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted group-hover:text-moss">
                      {example.label}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className="relative">
            <div
              className="absolute inset-x-0 -inset-y-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-gold/20 via-transparent to-moss/15 blur-2xl"
              aria-hidden="true"
            />
            <HomepageExampleCard edition={homepageExample} />
          </div>
        </div>
      </section>

      <section className="border-y border-line/70 bg-surface/45">
        <div className="site-container py-16 sm:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow">Built for edition-level data</p>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              The right shape for every format.
            </h2>
            <p className="mt-4 leading-7 text-muted">
              A book title is not an edition. ASIN Query treats each edition as its
              own record, links it to its work and series, and gives the people
              behind it stable identifiers.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {features.map((feature) => (
              <article key={feature.accent} className="card p-6">
                <span className="font-mono text-xs font-bold text-gold">{feature.accent}</span>
                <h3 className="mt-3 font-display text-2xl font-semibold tracking-tight">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-sm leading-6 text-muted">{feature.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="site-container py-16 sm:py-24">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="eyebrow">Format-specific properties</p>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              One work. Different editions.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-6 text-muted">
            The same book can have a Kindle ASIN, an audiobook ASIN, and separate
            hardcover and paperback ASINs. Each comes back with only the fields that
            apply to it.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {formats.map((format) => (
            <article key={format.name} className="card flex flex-col p-6">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-accent">
                {format.kicker}
              </p>
              <h3 className="mt-2 font-display text-3xl font-semibold">{format.name}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{format.note}</p>
              <ul className="mt-6 space-y-2 border-t border-line/80 pt-5 text-sm font-medium text-ink">
                {format.fields.map((field) => (
                  <li key={field} className="flex items-center gap-2.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                    {field}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="site-container pb-16 sm:pb-24">
        <div className="card overflow-hidden bg-[#1b241f] text-paper">
          <div className="grid gap-0 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="p-7 sm:p-10">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold">
                Developer API
              </p>
              <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                One endpoint. Predictable JSON.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-paper/70">
                Authenticate with an API key, request an edition by ASIN, and use the
                stable IDs to connect editions, works, series, authors, and narrators
                in your own system.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/sign-up"
                  className="inline-flex items-center justify-center rounded-full bg-gold px-5 py-3 text-sm font-bold text-[#251d0d] transition hover:bg-[#e2b65f]"
                >
                  Create an account
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center justify-center rounded-full border border-paper/20 px-5 py-3 text-sm font-bold text-paper transition hover:border-paper/45 hover:bg-white/5"
                >
                  Read the API docs
                </Link>
              </div>
              <dl className="mt-9 grid grid-cols-2 gap-5 text-sm">
                <div>
                  <dt className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-paper/45">
                    Request limit
                  </dt>
                  <dd className="mt-1 font-semibold">30 / minute</dd>
                </div>
                <div>
                  <dt className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-paper/45">
                    Monthly quota
                  </dt>
                  <dd className="mt-1 font-semibold">1,000 requests</dd>
                </div>
              </dl>
            </div>
            <div className="border-t border-white/10 p-5 sm:p-8 lg:border-l lg:border-t-0">
              <div className="mb-3 flex items-center justify-between font-mono text-[0.68rem] text-paper/55">
                <span>GET /api/v1/books/B0BVKT64RG</span>
                <span className="text-gold">200 OK</span>
              </div>
              <pre className="code-block max-h-[26rem] text-[0.7rem]">{sampleResponse}</pre>
            </div>
          </div>
        </div>
      </section>

      <section className="site-container pb-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-line bg-surface/70 px-6 py-8 sm:flex-row sm:items-center sm:px-9">
          <div>
            <p className="eyebrow">Start with an ASIN</p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Look up an edition or create your first API key.
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/sign-up" className="button-primary">
              Create account
            </Link>
            <Link href="/sign-in" className="button-secondary">
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
