import { timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import {
  WORKER_ACQUIRE_PATH,
  WORKER_HEALTH_PATH,
  WORKER_SERVICE_NAME,
  workerAcquireRequestSchema,
} from "../src/lib/books/acquisition/contract";
import { parseAsin } from "../src/lib/books/asin";
import { BookSourceError } from "../src/lib/books/errors";
import type { BookProvider } from "../src/lib/books/provider";
import { logger } from "../src/lib/logger";

const MAX_REQUEST_BYTES = 8 * 1024;
const SERVER_REQUEST_TIMEOUT_MS = 20_000;
const SERVER_HEADERS_TIMEOUT_MS = 10_000;
const SERVER_KEEP_ALIVE_TIMEOUT_MS = 5_000;

export interface AcquisitionWorkerServerOptions {
  provider: BookProvider;
  token: string;
  workerId: string;
}

class RequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly headers: Record<string, string>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "RequestError";
    this.statusCode = statusCode;
    this.code = code;
    this.headers = headers;
  }
}

function readBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

function isAuthorized(request: IncomingMessage, expectedToken: string): boolean {
  const suppliedToken = readBearerToken(request.headers.authorization);
  if (!suppliedToken) {
    return false;
  }

  const supplied = Buffer.from(suppliedToken, "utf8");
  const expected = Buffer.from(expectedToken, "utf8");

  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const contentType = request.headers["content-type"]?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    throw new RequestError(
      415,
      "unsupported_media_type",
      "Send the request body as application/json.",
    );
  }

  const contentLength = Number(request.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    throw new RequestError(413, "payload_too_large", "The request body is too large.");
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;

    if (totalBytes > MAX_REQUEST_BYTES) {
      throw new RequestError(413, "payload_too_large", "The request body is too large.");
    }

    chunks.push(buffer);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new RequestError(400, "invalid_request", "The request body must be valid JSON.");
  }
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  if (response.headersSent || response.writableEnded) {
    return;
  }

  const payload = JSON.stringify(body);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(payload)),
    "cache-control": "no-store",
    ...headers,
  });
  response.end(payload);
}

function sendError(
  response: ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
): void {
  sendJson(response, statusCode, { error: { code, message } }, headers);
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  options: AcquisitionWorkerServerOptions,
): Promise<void> {
  const method = request.method ?? "GET";
  const pathname = new URL(request.url ?? "/", "http://worker.local").pathname;

  try {
    if (pathname === WORKER_HEALTH_PATH) {
      if (method !== "GET") {
        throw new RequestError(405, "method_not_allowed", "Use GET for health checks.", {
          Allow: "GET",
        });
      }

      sendJson(response, 200, {
        ok: true,
        service: WORKER_SERVICE_NAME,
        workerId: options.workerId,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (pathname !== WORKER_ACQUIRE_PATH) {
      throw new RequestError(404, "not_found", "The requested route does not exist.");
    }

    if (method !== "POST") {
      throw new RequestError(405, "method_not_allowed", "Use POST to acquire an edition.", {
        Allow: "POST",
      });
    }

    if (!isAuthorized(request, options.token)) {
      throw new RequestError(
        401,
        "unauthorized",
        "A valid acquisition worker bearer token is required.",
        { "WWW-Authenticate": 'Bearer realm="asin-query-acquisition-worker"' },
      );
    }

    const body = await readJsonBody(request);
    const requestData = workerAcquireRequestSchema.safeParse(body);

    if (!requestData.success) {
      throw new RequestError(400, "invalid_request", "The request body must contain an ASIN.");
    }

    const parsedAsin = parseAsin(requestData.data.asin);
    if (!parsedAsin.ok) {
      throw new RequestError(400, "invalid_asin", parsedAsin.error);
    }

    let edition;

    try {
      edition = await options.provider.fetchEdition(parsedAsin.asin);
    } catch (error) {
      if (error instanceof BookSourceError) {
        logger.warn("worker.acquire.failed", "Acquisition worker could not fetch an edition", {
          context: {
            asin: parsedAsin.asin,
            workerId: options.workerId,
          },
          error,
        });
        sendError(response, 502, "source_unavailable", error.message);
        return;
      }

      logger.error("worker.acquire.failed", "Acquisition worker failed unexpectedly", {
        context: {
          asin: parsedAsin.asin,
          workerId: options.workerId,
        },
        error,
      });
      sendError(response, 500, "internal_error", "The acquisition worker failed unexpectedly.");
      return;
    }

    if (!edition) {
      sendError(
        response,
        404,
        "book_not_found",
        "No edition was found for that ASIN.",
      );
      return;
    }

    sendJson(response, 200, { edition });
  } catch (error) {
    if (error instanceof RequestError) {
      sendError(response, error.statusCode, error.code, error.message, error.headers);
      return;
    }

    logger.error("worker.request.failed", "Unhandled acquisition worker request error", {
      context: {
        workerId: options.workerId,
        method,
        path: pathname,
      },
      error,
    });

    if (!response.headersSent) {
      sendError(response, 500, "internal_error", "The acquisition worker failed unexpectedly.");
    } else {
      response.destroy();
    }
  }
}

export function createAcquisitionWorkerServer(
  options: AcquisitionWorkerServerOptions,
): Server {
  const server = createServer((request, response) => {
    void handleRequest(request, response, options);
  });

  server.requestTimeout = SERVER_REQUEST_TIMEOUT_MS;
  server.headersTimeout = SERVER_HEADERS_TIMEOUT_MS;
  server.keepAliveTimeout = SERVER_KEEP_ALIVE_TIMEOUT_MS;
  return server;
}
