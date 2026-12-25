import "server-only";
import { logger } from "@/lib/logger";
import { parseAsin } from "../asin";
import type { ScrapedEdition } from "../domain";
import { BookSourceError, InvalidAsinError } from "../errors";
import type { BookProvider } from "../provider";
import {
  MIN_WORKER_TOKEN_LENGTH,
  WORKER_ACQUIRE_PATH,
  parseWorkerAcquireResponse,
  workerErrorResponseSchema,
} from "./contract";

export const DEFAULT_WORKER_TIMEOUT_MS = 12_000;
const MIN_WORKER_TIMEOUT_MS = 1_000;
const MAX_WORKER_TIMEOUT_MS = 60_000;

export type WorkerFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface AcquisitionWorkerConfig {
  urls: string[];
  token: string;
  timeoutMs: number;
}

export interface AcquisitionWorkerProviderOptions extends AcquisitionWorkerConfig {
  fetchImpl?: WorkerFetch;
}

function normalizeWorkerUrl(raw: string): string {
  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`ACQUISITION_WORKER_URLS contains an invalid URL: ${raw}`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`ACQUISITION_WORKER_URLS only supports http and https URLs: ${raw}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("ACQUISITION_WORKER_URLS must not contain credentials.");
  }

  parsed.search = "";
  parsed.hash = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
  return parsed.toString().replace(/\/$/, "");
}

function parseWorkerTimeout(raw: string | undefined): number {
  if (!raw) {
    return DEFAULT_WORKER_TIMEOUT_MS;
  }

  const value = Number(raw);
  if (
    !Number.isInteger(value) ||
    value < MIN_WORKER_TIMEOUT_MS ||
    value > MAX_WORKER_TIMEOUT_MS
  ) {
    throw new Error(
      `ACQUISITION_WORKER_TIMEOUT_MS must be an integer between ${MIN_WORKER_TIMEOUT_MS} and ${MAX_WORKER_TIMEOUT_MS}.`,
    );
  }

  return value;
}

/**
 * Reads worker configuration from the environment. Returns null when no worker
 * URLs are configured, which keeps direct acquisition available for local work.
 */
export function readAcquisitionWorkerConfig(
  env: Record<string, string | undefined> = process.env,
): AcquisitionWorkerConfig | null {
  const rawUrls = env.ACQUISITION_WORKER_URLS?.trim();

  if (!rawUrls) {
    return null;
  }

  const urls = Array.from(
    new Set(
      rawUrls
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .map(normalizeWorkerUrl),
    ),
  );

  if (urls.length === 0) {
    throw new Error("ACQUISITION_WORKER_URLS is set but contains no worker URLs.");
  }

  const token = env.ACQUISITION_WORKER_TOKEN?.trim() ?? "";
  if (token.length < MIN_WORKER_TOKEN_LENGTH) {
    throw new Error(
      `ACQUISITION_WORKER_TOKEN must be set to at least ${MIN_WORKER_TOKEN_LENGTH} characters when workers are configured.`,
    );
  }

  return {
    urls,
    token,
    timeoutMs: parseWorkerTimeout(env.ACQUISITION_WORKER_TIMEOUT_MS),
  };
}

export class AcquisitionWorkerProvider implements BookProvider {
  readonly id = "acquisition-worker";
  private readonly workers: string[];
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: WorkerFetch;
  private nextWorkerIndex = 0;

  constructor(options: AcquisitionWorkerProviderOptions) {
    if (options.urls.length === 0) {
      throw new Error("At least one acquisition worker URL is required.");
    }

    this.workers = [...options.urls];
    this.token = options.token;
    this.timeoutMs = options.timeoutMs;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
  }

  async fetchEdition(asinInput: string): Promise<ScrapedEdition | null> {
    const parsed = parseAsin(asinInput);
    if (!parsed.ok) {
      throw new InvalidAsinError(parsed.error);
    }

    const asin = parsed.asin;
    const startIndex = this.nextWorkerIndex % this.workers.length;
    this.nextWorkerIndex = (startIndex + 1) % this.workers.length;
    let lastFailure: BookSourceError | undefined;

    for (let offset = 0; offset < this.workers.length; offset += 1) {
      const workerIndex = (startIndex + offset) % this.workers.length;
      const worker = this.workers[workerIndex];

      if (!worker) {
        continue;
      }

      try {
        return await this.fetchFromWorker(worker, asin);
      } catch (error) {
        const failure =
          error instanceof BookSourceError
            ? error
            : new BookSourceError("Acquisition worker request failed.", { cause: error });
        lastFailure = failure;

        logger.warn("book.worker.failed", "Acquisition worker failed; trying the next worker", {
          context: {
            asin,
            worker,
            attempt: offset + 1,
            workerCount: this.workers.length,
          },
          error: failure,
        });
      }
    }

    throw new BookSourceError("No acquisition worker could fetch the edition.", {
      cause: lastFailure,
    });
  }

  private async fetchFromWorker(worker: string, asin: string): Promise<ScrapedEdition | null> {
    const url = `${worker}${WORKER_ACQUIRE_PATH}`;
    let response: Response;

    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({ asin }),
        cache: "no-store",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new BookSourceError("Could not reach the acquisition worker.", { cause: error });
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch (error) {
      throw new BookSourceError("Acquisition worker returned invalid JSON.", { cause: error });
    }

    if (!response.ok) {
      const parsedError = workerErrorResponseSchema.safeParse(payload);

      if (response.status === 404 && parsedError.success) {
        if (parsedError.data.error.code === "book_not_found") {
          return null;
        }
      }

      const message = parsedError.success
        ? parsedError.data.error.message
        : `Acquisition worker returned HTTP ${response.status}.`;
      throw new BookSourceError(message);
    }

    const edition = parseWorkerAcquireResponse(payload);
    if (!edition) {
      throw new BookSourceError("Acquisition worker returned an invalid edition payload.");
    }

    return edition;
  }
}
