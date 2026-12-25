# ASIN Query acquisition worker

The acquisition worker makes Amazon product-page requests from its own network
and returns normalized edition JSON. Vercel calls the worker instead of
contacting Amazon directly, then stores the result in Neon as usual.

The worker has no database connection. It is a small HTTP service protected by a
shared bearer token. Run it on one or more machines whose egress IP Amazon does
not immediately block—home connections and residential networks are the intended
deployment targets.

## Requirements

- Node.js 20.9 or newer
- pnpm
- A public HTTPS URL that reaches the worker (a tunnel or reverse proxy)

Run `pnpm install` with development dependencies included; `pnpm worker` uses
`tsx`.

## 1. Generate a shared token

Generate a random token once and store it in a secret manager:

```bash
openssl rand -hex 32
```

It must be at least 32 characters and must be identical in the app and every
worker. Do not commit it or put it in a URL.

## 2. Start a worker

From the repository root:

```bash
export ACQUISITION_WORKER_TOKEN='<the shared token>'
export ACQUISITION_WORKER_ID='home-a'
pnpm worker
```

The defaults are:

| Variable | Default | Notes |
| --- | --- | --- |
| `ACQUISITION_WORKER_TOKEN` | required | At least 32 characters; no default. |
| `ACQUISITION_WORKER_HOST` | `127.0.0.1` | Binding to loopback keeps the service private; a tunnel/reverse proxy on the same host can reach it. Set `0.0.0.0` only when you need a direct external listener and have a firewall. |
| `ACQUISITION_WORKER_PORT` | `8787` | Falls back to `PORT` when unset. |
| `ACQUISITION_WORKER_ID` | `<hostname>-<port>` | Included in health responses and worker logs. Use a distinct value per host. |

The worker itself serves HTTP. Terminate TLS at a reverse proxy or tunnel and never
expose the raw port to the public internet.

Useful process details:

- Amazon requests from the worker use the same HTTP/2 fetcher and parser as the
  app, with a 10-second timeout and one attempt. The app decides whether to try
  another worker.
- The worker handles `SIGTERM` and `SIGINT` gracefully.
- It writes JSON logs to stdout/stderr. Capture them with your process manager.

## Run with Docker

The repository includes a multi-stage `worker/Dockerfile`. The build stage bundles
the worker and its runtime dependencies into one file; the final image does not
contain the source tree, `node_modules`, or a package manager, and it runs as the
non-root `node` user.

Build from the repository root:

```bash
docker build -f worker/Dockerfile -t asin-query-worker:latest .
```

Run it:

```bash
docker run -d \
  --name asin-query-worker \
  --restart unless-stopped \
  -p 127.0.0.1:8787:8787 \
  -e ACQUISITION_WORKER_TOKEN='<the shared token>' \
  -e ACQUISITION_WORKER_ID='home-a-docker' \
  asin-query-worker:latest
```

- The container listens on `0.0.0.0:8787` inside the container. Publishing to
  `127.0.0.1:8787` on the host keeps it reachable only by a local tunnel or
  reverse proxy; publish `0.0.0.0:8787` only when that is intentional.
- `ACQUISITION_WORKER_PORT` and `ACQUISITION_WORKER_HOST` can be overridden at
  runtime. If you change the port, publish it accordingly.
- Put the token in a secret manager or an env file passed with `--env-file`; never
  bake it into the image.
- The image has a `HEALTHCHECK` against `/health`.
- View logs with `docker logs -f asin-query-worker` and stop it with
  `docker stop asin-query-worker`.

The worker can also be bundled locally with `pnpm worker:build` and run with
`node worker/dist/worker.cjs`.

## 3. Expose it securely

Put the worker behind a tunnel or reverse proxy that provides HTTPS, for example
a Cloudflare Tunnel, Tailscale Funnel, or nginx. The app base URL must be the
public HTTPS origin; a path prefix is supported.

The worker binds to `127.0.0.1` by default, so a tunnel or reverse proxy running
on the same machine can reach it without opening a firewall port.

## 4. Check it

Health checks do not require authentication:

```bash
curl http://127.0.0.1:8787/health
```

An authenticated acquisition request:

```bash
curl -sS -X POST http://127.0.0.1:8787/v1/acquire \
  -H "Authorization: Bearer $ACQUISITION_WORKER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"asin":"B0BVKT64RG"}'
```

The endpoint accepts only an ASIN; it does not fetch arbitrary URLs.

### Endpoint

`POST /v1/acquire`

- `Authorization: Bearer <ACQUISITION_WORKER_TOKEN>` required
- Body: `{"asin":"B0BVKT64RG"}`
- `200`: `{"edition":{...normalized ScrapedEdition...}}`
- `400`: invalid JSON or ASIN
- `401`: missing or invalid token
- `404`: Amazon returned no product page for that ASIN
- `413` / `415`: request body too large or not JSON
- `502`: Amazon was unreachable, blocked, or returned an unparseable page
- `500`: unexpected worker failure

## 5. Configure Vercel

Set these environment variables on the Vercel project, then redeploy:

| Variable | Example | Notes |
| --- | --- | --- |
| `ACQUISITION_WORKER_URLS` | `https://books-a.example.com,https://books-b.example.com` | Comma-separated worker base URLs. |
| `ACQUISITION_WORKER_TOKEN` | same token as the workers | At least 32 characters. |
| `ACQUISITION_WORKER_TIMEOUT_MS` | `12000` | Optional per-worker HTTP timeout; default 12000. |

After a redeploy, check the Vercel logs for the first lookup:

```json
{
  "event": "acquisition.workers.enabled",
  "context": { "workerCount": 2, "timeoutMs": 12000 }
}
```

When `ACQUISITION_WORKER_URLS` is unset, the app falls back to fetching Amazon
directly. That fallback is useful for local development but is not suitable for
Vercel production.

## Running multiple workers

Run the same code and token on each host and give each a unique
`ACQUISITION_WORKER_ID`. List every public worker URL in
`ACQUISITION_WORKER_URLS`.

Requests rotate their starting worker. If a worker times out, is unreachable,
returns an invalid payload, returns 5xx, or reports `source_unavailable`, the app
tries the next worker. A definitive `book_not_found` response stops the search.
This means a bot challenge on one worker can be retried from another location.

The worker makes one Amazon attempt per request, and the app waits up to
`ACQUISITION_WORKER_TIMEOUT_MS` per worker, so two workers give a worst-case wait
of roughly twice that timeout before the lookup fails.

Every worker must be updated when the shared parser/provider code changes. Pull
the new revision and restart the worker process after app upgrades that touch
`src/lib/books`.

## Logs

Worker-side events include:

- `worker.listening` / `worker.stopping`
- `worker.acquire.failed` — Amazon fetch or parse failure, or an unexpected
  provider error
- `worker.request.failed` — an unhandled request error

The Vercel app logs `acquisition.workers.enabled` when the pool is active and
`book.worker.failed` when one worker fails and another is tried. It logs
`book.lookup.fetch_failed` if every worker fails and there is no cached edition.
