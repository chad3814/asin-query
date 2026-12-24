import type { ScrapedEdition } from "./domain";

export interface BookProvider {
  readonly id: string;
  fetchEdition(asin: string): Promise<ScrapedEdition | null>;
}
