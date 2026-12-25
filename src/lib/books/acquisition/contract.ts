import { z } from "zod";
import { BOOK_FORMATS, type ScrapedEdition } from "../domain";

export const WORKER_SERVICE_NAME = "asin-query-acquisition-worker";
export const WORKER_HEALTH_PATH = "/health";
export const WORKER_ACQUIRE_PATH = "/v1/acquire";
export const MIN_WORKER_TOKEN_LENGTH = 32;

const httpsUrlSchema = z
  .url("Expected a valid URL.")
  .refine((value) => value.startsWith("https://"), "Expected an HTTPS URL.");

const nullableHttpsUrlSchema = z.union([httpsUrlSchema, z.null()]);

export const workerAcquireRequestSchema = z.object({
  asin: z.string(),
});

export const workerErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const scrapedEditionSchema = z.object({
  asin: z.string().regex(/^[A-Z0-9]{10}$/),
  title: z.string().min(1),
  subtitle: z.string().min(1).nullable(),
  format: z.enum(BOOK_FORMATS),
  description: z.string().nullable(),
  coverUrl: nullableHttpsUrlSchema,
  purchaseUrl: httpsUrlSchema,
  source: z.string().min(1),
  sourceUrl: httpsUrlSchema,
  publisher: z.string().min(1).nullable(),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  language: z.string().min(1).nullable(),
  authors: z.array(z.string().min(1)),
  narrators: z.array(z.string().min(1)),
  pageCount: z.number().int().positive().nullable(),
  durationSeconds: z.number().int().positive().nullable(),
  fileSize: z.string().min(1).nullable(),
  weight: z
    .object({
      value: z.number().positive(),
      unit: z.string().min(1),
    })
    .nullable(),
  dimensions: z
    .object({
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
      unit: z.string().min(1),
    })
    .nullable(),
  isbn10: z.string().regex(/^\d{9}[\dX]$/).nullable(),
  isbn13: z.string().regex(/^\d{13}$/).nullable(),
  series: z
    .object({
      name: z.string().min(1),
      position: z.number().positive().nullable(),
    })
    .nullable(),
  parentAsin: z.string().regex(/^[A-Z0-9]{10}$/).nullable(),
});

export const workerAcquireResponseSchema = z.object({
  edition: scrapedEditionSchema,
});

export type WorkerAcquireResponse = z.infer<typeof workerAcquireResponseSchema>;
export type WorkerErrorResponse = z.infer<typeof workerErrorResponseSchema>;

export function parseWorkerAcquireResponse(payload: unknown): ScrapedEdition | null {
  const parsed = workerAcquireResponseSchema.safeParse(payload);
  return parsed.success ? parsed.data.edition : null;
}
