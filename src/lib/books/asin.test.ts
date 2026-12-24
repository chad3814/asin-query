import { describe, expect, it } from "vitest";
import { isValidAsin, normalizeAsin, parseAsin } from "./asin";

describe("ASIN parsing", () => {
  it("accepts printed and audio ASINs, normalizing case and whitespace", () => {
    expect(parseAsin(" b0bqggvb4k ")).toEqual({ ok: true, asin: "B0BQGGVB4K" });
    expect(parseAsin("1250407958")).toEqual({ ok: true, asin: "1250407958" });
    expect(parseAsin("b0bvkt64rg")).toEqual({ ok: true, asin: "B0BVKT64RG" });
  });

  it("rejects empty, short, long, hyphenated, and ISBN-13 values", () => {
    for (const value of ["", null, undefined, "123", "B0BQGGVB4KX", "978-1250407955", "9781250407955"]) {
      expect(parseAsin(value).ok).toBe(false);
    }
  });

  it("exposes the normalized validation helpers", () => {
    expect(normalizeAsin(" abcd123456 ")).toBe("ABCD123456");
    expect(isValidAsin("ABCD123456")).toBe(true);
    expect(isValidAsin("ABCD12345")).toBe(false);
    expect(isValidAsin("ABCD12345!")).toBe(false);
  });
});
