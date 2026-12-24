import "server-only";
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
        return { edition: cached, cacheStatus: "stale" };
      }

      if (error instanceof BookSourceError) {
        throw error;
      }

      throw new BookSourceError("The book metadata source failed.", { cause: error });
    }

    if (!scraped) {
      if (cached) {
        return { edition: cached, cacheStatus: "stale" };
      }
      throw new BookNotFoundError(asin);
    }

    await this.repository.saveEdition(scraped);

    const saved = await this.repository.findEditionByAsin(asin);
    if (!saved) {
      throw new Error(`The edition ${asin} was saved but could not be read back.`);
    }

    return { edition: saved, cacheStatus: "live" };
  }

  private isFresh(fetchedAt: Date): boolean {
    return this.now().getTime() - fetchedAt.getTime() < CACHE_TTL_MS;
  }
}

let service: BookService | undefined;

export interface BookLookupService {
  lookup(asin: string): Promise<BookLookupResult>;
}

export function getBookService(): BookLookupService {
  service ??= new BookService({
    repository: bookRepository,
    provider: new AmazonBookProvider(),
  });

  return service;
}
