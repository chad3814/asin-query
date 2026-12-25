import "server-only";
import {
  AcquisitionWorkerProvider,
  readAcquisitionWorkerConfig,
} from "./acquisition/worker-provider";
import { AmazonBookProvider } from "./amazon/provider";
import { parseAsin } from "./asin";
import type { BookLookupResult, ScrapedEdition } from "./domain";
import {
  BookNotFoundError,
  BookSourceError,
  InvalidAsinError,
} from "./errors";
import type { BookProvider } from "./provider";
import { bookRepository, type BookRepository } from "./repository";
import { logger } from "@/lib/logger";

export const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface BookServiceDependencies {
  repository: BookRepository;
  provider: BookProvider;
  now?: () => Date;
}

export class BookService {
  private readonly repository: BookRepository;
  private readonly provider: BookProvider;
  private readonly now: () => Date;

  constructor(dependencies: BookServiceDependencies) {
    this.repository = dependencies.repository;
    this.provider = dependencies.provider;
    this.now = dependencies.now ?? (() => new Date());
  }

  async lookup(asinInput: string): Promise<BookLookupResult> {
    const parsed = parseAsin(asinInput);
    if (!parsed.ok) {
      throw new InvalidAsinError(parsed.error);
    }

    const asin = parsed.asin;
    const cached = await this.repository.findEditionByAsin(asin);

    if (cached && this.isFresh(cached.fetchedAt)) {
      return { edition: cached, cacheStatus: "hit" };
    }

    let scraped: ScrapedEdition | null;

    try {
      scraped = await this.provider.fetchEdition(asin);
    } catch (error) {
      if (cached) {
        logger.warn(
          "book.lookup.refresh_failed",
          "Book lookup refresh failed; serving stale cached edition",
          {
            context: {
              asin,
              provider: this.provider.id,
              cacheAgeSeconds: this.cacheAgeSeconds(cached.fetchedAt),
            },
            error,
          },
        );
        return { edition: cached, cacheStatus: "stale" };
      }

      const sourceError =
        error instanceof BookSourceError
          ? error
          : new BookSourceError("The book metadata source failed.", { cause: error });

      logger.error(
        "book.lookup.fetch_failed",
        "Book lookup failed; no cached edition is available",
        {
          context: {
            asin,
            provider: this.provider.id,
          },
          error: sourceError,
        },
      );

      throw sourceError;
    }

    if (!scraped) {
      if (cached) {
        logger.warn(
          "book.lookup.refresh_not_found",
          "Book lookup refresh found no edition; serving stale cached edition",
          {
            context: {
              asin,
              provider: this.provider.id,
              cacheAgeSeconds: this.cacheAgeSeconds(cached.fetchedAt),
            },
          },
        );
        return { edition: cached, cacheStatus: "stale" };
      }

      logger.warn("book.lookup.not_found", "Book lookup found no edition", {
        context: {
          asin,
          provider: this.provider.id,
        },
      });

      throw new BookNotFoundError(asin);
    }

    try {
      await this.repository.saveEdition(scraped);
    } catch (error) {
      logger.error(
        "book.lookup.persist_failed",
        "Book lookup fetched an edition but could not persist it",
        {
          context: {
            asin,
            provider: this.provider.id,
          },
          error,
        },
      );
      throw error;
    }

    const saved = await this.repository.findEditionByAsin(asin);
    if (!saved) {
      throw new Error(`The edition ${asin} was saved but could not be read back.`);
    }

    return { edition: saved, cacheStatus: "live" };
  }

  private isFresh(fetchedAt: Date): boolean {
    return this.now().getTime() - fetchedAt.getTime() < CACHE_TTL_MS;
  }

  private cacheAgeSeconds(fetchedAt: Date): number {
    return Math.max(0, Math.round((this.now().getTime() - fetchedAt.getTime()) / 1000));
  }
}

let service: BookService | undefined;

export interface BookLookupService {
  lookup(asin: string): Promise<BookLookupResult>;
}

function createBookProvider(): BookProvider {
  const workerConfig = readAcquisitionWorkerConfig();

  if (!workerConfig) {
    return new AmazonBookProvider();
  }

  logger.info("acquisition.workers.enabled", "Using the acquisition worker pool for Amazon lookups", {
    context: {
      workerCount: workerConfig.urls.length,
      timeoutMs: workerConfig.timeoutMs,
    },
  });

  return new AcquisitionWorkerProvider(workerConfig);
}

export function getBookService(): BookLookupService {
  service ??= new BookService({
    repository: bookRepository,
    provider: createBookProvider(),
  });

  return service;
}
