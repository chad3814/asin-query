import { afterEach, describe, expect, it, vi } from "vitest";
import { logger, serializeError, type SerializedError } from "./logger";

interface ParsedLog {
  level: string;
  timestamp: string;
  event: string;
  message: string;
  environment?: string;
  region?: string;
  context?: Record<string, string | number | boolean | null>;
  error?: SerializedError;
}

function parseLogLine(line: unknown): ParsedLog {
  if (typeof line !== "string") {
    throw new Error("Expected console output to be a JSON string.");
  }
  return JSON.parse(line) as ParsedLog;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("serializeError", () => {
  it("serializes nested causes and error codes", () => {
    const inner = new Error("inner failure");
    Object.assign(inner, { code: "E_INNER" });
    const outer = new Error("outer failure", { cause: inner });
    Object.assign(outer, { code: "E_OUTER" });

    expect(serializeError(outer)).toMatchObject({
      name: "Error",
      message: "outer failure",
      code: "E_OUTER",
      cause: {
        name: "Error",
        message: "inner failure",
        code: "E_INNER",
      },
    });
  });

  it("handles non-Error values", () => {
    expect(serializeError("a string")).toEqual({
      name: "UnknownError",
      message: "a string",
    });
    expect(serializeError(null)).toEqual({
      name: "UnknownError",
      message: "null",
    });
  });

  it("stops at a bounded cause depth", () => {
    const error = new Error("loop");
    error.cause = error;

    let current: SerializedError | undefined = serializeError(error);
    let count = 0;
    while (current) {
      count += 1;
      current = current.cause;
    }

    expect(count).toBe(5);
  });
});

describe("logger", () => {
  it("writes one JSON line at the matching console level with compacted context", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    logger.error("book.lookup.fetch_failed", "Book lookup failed", {
      context: {
        asin: "B0BVKT64RG",
        provider: "amazon",
        optionalField: undefined,
      },
      error: new Error("upstream unavailable"),
    });

    expect(errorSpy).toHaveBeenCalledOnce();
    const parsed = parseLogLine(errorSpy.mock.calls[0]?.[0]);

    expect(parsed).toMatchObject({
      level: "error",
      event: "book.lookup.fetch_failed",
      message: "Book lookup failed",
      context: { asin: "B0BVKT64RG", provider: "amazon" },
      error: { name: "Error", message: "upstream unavailable" },
    });
    expect(parsed.timestamp).toBe(new Date(parsed.timestamp).toISOString());
    expect(parsed.context).not.toHaveProperty("optionalField");
    expect(parsed.error?.stack).toContain("Error: upstream unavailable");
  });

  it("routes warnings to console.warn", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    logger.warn("book.lookup.not_found", "Book lookup found no edition", {
      context: { asin: "B0BVKT64RG" },
    });

    expect(warnSpy).toHaveBeenCalledOnce();
    const parsed = parseLogLine(warnSpy.mock.calls[0]?.[0]);
    expect(parsed).toMatchObject({
      level: "warn",
      event: "book.lookup.not_found",
      context: { asin: "B0BVKT64RG" },
    });
  });
});
