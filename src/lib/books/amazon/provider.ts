import "server-only";
import { BookSourceError } from "../errors";
import type { ScrapedEdition } from "../domain";
import type { BookProvider } from "../provider";
import {
  AMAZON_BASE_URL,
  buildAmazonProductUrl,
  parseAmazonEdition,
} from "./parse";

const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 300;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

const REQUEST_HEADERS = {
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
  "cache-control": "no-cache",
  pragma: "no-cache",
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AmazonBookProviderOptions {
  fetchImpl?: FetchLike;
  baseUrl?: string;
  requestTimeoutMs?: number;
  retryDelayMs?: number;
}

class RetryableSourceError extends BookSourceError {}

function isBlockedPage(html: string): boolean {
  return (
    /id="captcha-container"/i.test(html) ||
    /enter the characters you see below/i.test(html) ||
    /<title>\s*robot check\s*<\/title>/i.test(html)
  );
}

function isNotFoundPage(html: string): boolean {
  return (
    /<title>[^<]*(page not found|404)/i.test(html) ||
    /we couldn't find that page/i.test(html) ||
    /sorry! we couldn't find that page/i.test(html)
  );
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export class AmazonBookProvider implements BookProvider {
  readonly id = "amazon";
  private readonly fetchImpl: FetchLike;
  private readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly retryDelayMs: number;

  constructor(options: AmazonBookProviderOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.baseUrl = options.baseUrl ?? AMAZON_BASE_URL;
    this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
    this.retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  }

  async fetchEdition(asin: string): Promise<ScrapedEdition | null> {
    try {
      return await this.fetchOnce(asin);
    } catch (error) {
      if (!(error instanceof RetryableSourceError)) {
        throw error;
      }

      await delay(this.retryDelayMs);
      return this.fetchOnce(asin);
    }
  }

  private async fetchOnce(asin: string): Promise<ScrapedEdition | null> {
    const url = `${buildAmazonProductUrl(asin, this.baseUrl)}?language=en_US`;
    let response: Response;

    try {
      response = await this.fetchImpl(url, {
        headers: REQUEST_HEADERS,
        cache: "no-store",
        redirect: "follow",
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      });
    } catch (error) {
      throw new RetryableSourceError("Could not reach Amazon.", { cause: error });
    }

    if (response.status === 404) {
      return null;
    }

    if (RETRYABLE_STATUSES.has(response.status)) {
      throw new RetryableSourceError(`Amazon responded with HTTP ${response.status}.`);
    }

    if (!response.ok) {
      throw new BookSourceError(`Amazon responded with HTTP ${response.status}.`);
    }

    const html = await response.text();

    if (isBlockedPage(html)) {
      throw new RetryableSourceError("Amazon blocked the request with a bot check.");
    }

    const edition = parseAmazonEdition(html, asin);
    if (edition) {
      return edition;
    }

    if (isNotFoundPage(html)) {
      return null;
    }

    throw new BookSourceError("Amazon returned a page without product data.");
  }
}
