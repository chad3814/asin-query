import { BookSourceError } from "../errors";
import type { ScrapedEdition } from "../domain";
import type { BookProvider } from "../provider";
import {
  AMAZON_BASE_URL,
  buildAmazonProductUrl,
  parseAmazonEdition,
} from "./parse";
import { fetchAmazonPage, type PageFetcher, type PageResponse } from "./http2";

const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 300;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

const REQUEST_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

export interface AmazonBookProviderOptions {
  fetchPage?: PageFetcher;
  baseUrl?: string;
  requestTimeoutMs?: number;
  retryDelayMs?: number;
  maxAttempts?: number;
}

class RetryableSourceError extends BookSourceError {}

function isBlockedPage(html: string): boolean {
  return (
    /id="captcha-container"/i.test(html) ||
    /enter the characters you see below/i.test(html) ||
    /<title>\s*robot check\s*<\/title>/i.test(html) ||
    /validateCaptcha/i.test(html) ||
    /automated access to Amazon data/i.test(html) ||
    /click the button below to continue shopping/i.test(html)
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
  private readonly fetchPage: PageFetcher;
  private readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly retryDelayMs: number;
  private readonly maxAttempts: number;

  constructor(options: AmazonBookProviderOptions = {}) {
    this.fetchPage = options.fetchPage ?? fetchAmazonPage;
    this.baseUrl = options.baseUrl ?? AMAZON_BASE_URL;
    this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
    this.retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
    this.maxAttempts = Math.max(1, options.maxAttempts ?? 2);
  }

  async fetchEdition(asin: string): Promise<ScrapedEdition | null> {
    let lastError: BookSourceError | undefined;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        return await this.fetchOnce(asin);
      } catch (error) {
        if (!(error instanceof RetryableSourceError)) {
          throw error;
        }

        lastError = error;

        if (attempt < this.maxAttempts) {
          await delay(this.retryDelayMs);
        }
      }
    }

    throw lastError ?? new BookSourceError("Amazon lookup failed.");
  }

  private async fetchOnce(asin: string): Promise<ScrapedEdition | null> {
    const url = `${buildAmazonProductUrl(asin, this.baseUrl)}?language=en_US`;
    let page: PageResponse;

    try {
      page = await this.fetchPage(url, REQUEST_HEADERS, this.requestTimeoutMs);
    } catch (error) {
      throw new RetryableSourceError("Could not reach Amazon.", { cause: error });
    }

    if (page.status === 404) {
      return null;
    }

    if (RETRYABLE_STATUSES.has(page.status)) {
      throw new RetryableSourceError(`Amazon responded with HTTP ${page.status}.`);
    }

    if (page.status < 200 || page.status >= 300) {
      throw new BookSourceError(`Amazon responded with HTTP ${page.status}.`);
    }

    const html = page.body;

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
