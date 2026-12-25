# ASIN Query

Look up a book **edition** by ASIN and get format-specific metadata, stable
author/narrator/series/work IDs, and a JSON API backed by a Neon Postgres cache.

- **Web app:** sign up, look up an ASIN, browse the edition, and manage API keys.
- **API:** `GET /api/v1/books/{asin}` with bearer-token API keys, quota headers,
  and per-key monthly and per-minute limits.
- **Data source:** Amazon US product pages. Audible editions are read from their
  Amazon “Audible Audio Edition” product page, which supplies narrator credits
  and listening length.

## Quick start

Requirements: Node.js 20.9 or newer and pnpm.

```bash
pnpm install
cp .env.example .env
# Put your Neon Postgres connection string in .env.
pnpm db:migrate
pnpm dev
```

Open <http://localhost:3000>, create an account, and use the dashboard to create
an API key. Run `pnpm dev --port 3005` if port 3000 is already taken.

Use the **pooled** Neon connection string (the hostname contains `-pooler`) in
production. The app uses the standard `pg` driver and a small serverless pool.

## What is modeled

| Table | Purpose |
| --- | --- |
| `works` | The underlying work. Editions are linked to a work through Amazon’s parent ASIN, so a Kindle, Audible, hardcover, and paperback ASIN for the same book share one work ID. |
| `editions` | One row per ASIN. Common fields plus format-specific fields such as `page_count`, `duration_seconds`, `file_size`, dimensions, and weight. |
| `people` | One row per canonical person, with a UUID. |
| `edition_contributors` | Connects people to editions with an `author` or `narrator` role. A person can have both roles; for example, Travis Baldree is both author and narrator of the Audible edition of *Bookshops & Bonedust*, with the same person ID in `authors` and `narrators`. |
| `series` | Series name and ID. An edition stores its optional `series_position`. |
| `users`, `sessions` | Email/password accounts and database-backed sessions. Passwords use scrypt; session tokens are stored hashed. |
| `api_keys` | Hashed API keys plus their limits and usage counters. The plaintext key is only returned once, when created. |
| `rate_limits` | Fixed-window counters for web lookups. |

### Edition fields

An edition response can include:

- `title`, `subtitle`, `format`, `description`, `coverUrl`, `purchaseUrl`
- `authors[]` and `narrators[]` — each entry is `{ id, name }`
- `series` — `{ id, name, position }` or `null`
- `work` — `{ id, parentAsin, title }`
- `publisher`, `publishedAt`, `language`, `isbn10`, `isbn13`
- `pageCount` (print and Kindle print length)
- `durationSeconds` (Audible listening length)
- `fileSize` (Kindle files)
- `dimensions` — `{ length, width, height, unit }` (print)
- `weight` — `{ value, unit }` (print)
- `source` — `{ name, url }`

`meta.cacheStatus` is `hit`, `live`, or `stale`.

## API

```http
GET /api/v1/books/B0BVKT64RG
Authorization: Bearer aq_live_...
```

Only ASIN-based lookups are supported. Search and ISBN-13 lookup are
intentionally not implemented.

Each API key gets:

- **1,000 requests per month**, resetting at 00:00 UTC on the first of the month
- **30 requests per minute**
- **5 active keys** per account

Successful and valid-but-failed authenticated requests consume quota. Missing or
invalid credentials and malformed ASINs do not. Responses include
`X-RateLimit-*` and `X-Monthly-Quota-*` headers; 429 responses include
`Retry-After`. See the in-app **API docs** page (`/docs`) for the full response
and error reference.

Web lookups are limited to 30 per minute per account. Public API keys are not
accepted from cookies; always send them in the `Authorization` header.

## Metadata source and caching

The provider reads an Amazon product page for the requested ASIN, normalizes the
data, and saves the edition, work, series, people, and contributor links.

- Fresh cached editions are served for **30 days**.
- A stale edition is refreshed on the next lookup.
- If a refresh fails, the older cached record is returned with
  `cacheStatus: "stale"`; with no cache, the lookup fails.
- Amazon blocks many HTTP/1.1 clients, so product pages are fetched over HTTP/2
  using Node’s built-in `node:http2` client. Bot challenges are reported as source
  errors rather than silently stored.

Amazon can change its markup or block automated requests. This scraper is suitable
for low-volume lookups; for a production catalog at scale, put the data behind a
licensed/official source (for example Amazon’s Product Advertising API) and add a
new `BookProvider` implementation. The provider boundary is
`src/lib/books/provider.ts`.

## Logging

Lookup failures are written as one-line JSON records to `console.warn` or
`console.error`, so they appear in the Vercel project’s **Logs** view. Each record
includes `level`, `timestamp`, `event`, `message`, `environment`, `region`, a
`context` object (including the ASIN), and a bounded `error` object with the
message, stack, code, and nested causes.

| Event | Level | When |
| --- | --- | --- |
| `book.lookup.fetch_failed` | error | The source failed and no cached edition exists. This is the event to check for a “Lookup unavailable” page. |
| `book.lookup.refresh_failed` | warn | The source failed but a stale cached edition was served. |
| `book.lookup.not_found` | warn | The source returned no product page and nothing was cached. |
| `book.lookup.refresh_not_found` | warn | The source returned no product page but a stale cached edition was served. |
| `book.lookup.persist_failed` | error | An edition was fetched but could not be saved to Postgres. |
| `lookup.page_failed` | error | The web lookup page hit an unexpected non-source error, such as a database error. |
| `api.book_lookup.failed` | error | The API route hit an unexpected error outside the handled source/not-found cases. |

Request headers, cookies, session tokens, passwords, and plaintext API keys are
not logged. In Vercel, filter the function logs by the event name or the ASIN in
`context.asin`.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Tests cover ASIN validation, Amazon parsing fixtures, the HTTP provider’s retry
and challenge handling, caching behavior, password hashing, auth schemas, API key
generation, quota helpers, and API route behavior with mocked upstream services.

## Deploying to Vercel

1. Create a Neon project and copy its **pooled** connection string.
2. Add `DATABASE_URL` to the Vercel project’s environment variables.
3. Run the migration against the production database:

   ```bash
   DATABASE_URL="postgresql://..." pnpm db:migrate
   ```

4. Deploy. The default Vercel settings work: install with `pnpm install`, build
   with `pnpm build` (Next.js is detected automatically).
5. Make sure functions use the Node.js runtime. The root layout and API route
   declare `runtime = "nodejs"`; scraping needs Node APIs (HTTP/2 and `pg`).

Migration files live in `drizzle/` and are committed. They are not applied
automatically during a Vercel build, so run `pnpm db:migrate` as part of your
release process.

## Notes and limitations

- Accounts use email and password with no email-verification or password-reset
  flow yet.
- Only the Amazon US marketplace is read.
- Audible and Goodreads are not separate providers; Audible edition data comes
  from Amazon’s product page for that ASIN.
- A lookup always issues the request to Amazon if the cached copy is older than 30
  days. There is no background refresh job.

## License

MIT
