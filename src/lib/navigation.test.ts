import { describe, expect, it } from "vitest";
import { safeNextPath } from "./navigation";

describe("safeNextPath", () => {
  it("allows local absolute paths", () => {
    expect(safeNextPath("/lookup/B0BQGGVB4K")).toBe("/lookup/B0BQGGVB4K");
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
  });

  it("falls back for external, protocol-relative, and malformed paths", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "/dashboard\nLocation: https://evil.example",
      "",
      null,
      undefined,
    ]) {
      expect(safeNextPath(value)).toBe("/dashboard");
    }
  });
});
