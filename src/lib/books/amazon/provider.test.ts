import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { BookSourceError } from "../errors";
import type { PageFetcher } from "./http2";
import { AmazonBookProvider } from "./provider";

async function fixture(name: string): Promise<string> {
  return readFile(new URL(`./__fixtures__/${name}.html`, import.meta.url), "utf8");
}

function providerWith(fetchPage: PageFetcher): AmazonBookProvider {
  return new AmazonBookProvider({ fetchPage, retryDelayMs: 0 });
}

describe("AmazonBookProvider", () => {
  it("fetches and parses a product page over the injected transport", async () => {
    const html = await fixture("audible");
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({ status: 200, body: html });
    const provider = providerWith(fetchPage);

    const edition = await provider.fetchEdition("B0BVKT64RG");

    expect(edition?.title).toBe("Bookshops & Bonedust");
    expect(edition?.format).toBe("audible");
    expect(fetchPage).toHaveBeenCalledOnce();
    expect(fetchPage).toHaveBeenCalledWith(
      "https://www.amazon.com/dp/B0BVKT64RG?language=en_US",
      expect.objectContaining({ "user-agent": expect.stringContaining("Chrome/") }),
      15_000,
    );
  });

  it("returns null for a 404 without retrying", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({ status: 404, body: "missing" });
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).resolves.toBeNull();
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("retries a retryable status once and then succeeds", async () => {
    const html = await fixture("kindle");
    const fetchPage = vi
      .fn<PageFetcher>()
      .mockResolvedValueOnce({ status: 503, body: "Service Unavailable" })
      .mockResolvedValueOnce({ status: 200, body: html });
    const provider = providerWith(fetchPage);

    const edition = await provider.fetchEdition("B0BQGGVB4K");

    expect(edition?.title).toBe("Bookshops & Bonedust");
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("can be configured to make a single attempt", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({ status: 503, body: "Service Unavailable" });
    const provider = new AmazonBookProvider({ fetchPage, retryDelayMs: 0, maxAttempts: 1 });

    await expect(provider.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("throws a source error after retrying a bot challenge", async () => {
    const challenge = await readFile(
      new URL("./__fixtures__/challenge.html", import.meta.url),
      "utf8",
    );
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({ status: 200, body: challenge });
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("does not retry a non-retryable HTTP status", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({ status: 403, body: "Forbidden" });
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("rejects a 200 response that is not a product page", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({
      status: 200,
      body: "<html><title>Search</title><body>No product here</body></html>",
    });
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("returns null for a recognizable not-found page", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockResolvedValue({
      status: 200,
      body: "<html><title>Page Not Found</title><body>Sorry! We couldn't find that page.</body></html>",
    });
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).resolves.toBeNull();
  });

  it("retries transport failures and reports a source error", async () => {
    const fetchPage = vi.fn<PageFetcher>().mockRejectedValue(new Error("ECONNRESET"));
    const provider = providerWith(fetchPage);

    await expect(provider.fetchEdition("B0BQGGVB4K")).rejects.toBeInstanceOf(BookSourceError);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });
});
