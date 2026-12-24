import { describe, expect, it } from "vitest";
import {
  API_KEY_PREFIX,
  API_KEY_PREFIX_DISPLAY_LENGTH,
  generateApiKey,
  hashApiKey,
  isApiKeyFormat,
  parseBearerToken,
} from "./keys";

describe("API key helpers", () => {
  it("generates high-entropy prefixed keys with matching hashes and display prefixes", () => {
    const key = generateApiKey();

    expect(isApiKeyFormat(key.token)).toBe(true);
    expect(key.token.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(key.prefix).toBe(
      key.token.slice(0, API_KEY_PREFIX.length + API_KEY_PREFIX_DISPLAY_LENGTH),
    );
    expect(key.prefix.length).toBeLessThan(key.token.length);
    expect(key.hash).toBe(hashApiKey(key.token));
    expect(key.hash).not.toContain(key.token);
  });

  it("generates different keys each time", () => {
    const first = generateApiKey();
    const second = generateApiKey();

    expect(first.token).not.toBe(second.token);
    expect(first.hash).not.toBe(second.hash);
  });

  it("rejects values that are not in the key format", () => {
    expect(isApiKeyFormat("aq_live_short")).toBe(false);
    expect(isApiKeyFormat(`aq_live_${"a".repeat(43)}`)).toBe(true);
    expect(isApiKeyFormat(`aq_live_${"a".repeat(44)}`)).toBe(false);
    expect(isApiKeyFormat(`aq_test_${"a".repeat(43)}`)).toBe(false);
  });
});

describe("parseBearerToken", () => {
  it("parses a bearer token case-insensitively", () => {
    expect(parseBearerToken("Bearer aq_live_example")).toBe("aq_live_example");
    expect(parseBearerToken("bearer   aq_live_example")).toBe("aq_live_example");
    expect(parseBearerToken("  Bearer aq_live_example  ")).toBe("aq_live_example");
  });

  it("rejects missing, malformed, and multi-token headers", () => {
    expect(parseBearerToken(null)).toBeNull();
    expect(parseBearerToken("")).toBeNull();
    expect(parseBearerToken("Basic abc")).toBeNull();
    expect(parseBearerToken("Bearer")).toBeNull();
    expect(parseBearerToken("Bearer one two")).toBeNull();
  });
});
