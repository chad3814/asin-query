import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseAmazonEdition } from "./parse";

async function fixture(name: string): Promise<string> {
  return readFile(new URL(`./__fixtures__/${name}.html`, import.meta.url), "utf8");
}

describe("parseAmazonEdition", () => {
  it("parses a Kindle edition with a series position from the title", async () => {
    const edition = parseAmazonEdition(await fixture("kindle"), "B0BQGGVB4K");

    expect(edition).not.toBeNull();
    expect(edition).toMatchObject({
      asin: "B0BQGGVB4K",
      title: "Bookshops & Bonedust",
      subtitle: null,
      format: "kindle",
      publisher: "Tor Books",
      publishedAt: "2023-11-07",
      language: "English",
      authors: ["Travis Baldree"],
      narrators: [],
      pageCount: 339,
      durationSeconds: null,
      fileSize: "10.7 MB",
      isbn10: null,
      isbn13: "9781250886118",
      weight: null,
      dimensions: null,
      series: { name: "Legends & Lattes", position: 2 },
      parentAsin: "B0BPRRL6RX",
      source: "amazon",
      sourceUrl: "https://www.amazon.com/dp/B0BQGGVB4K",
      purchaseUrl: "https://www.amazon.com/dp/B0BQGGVB4K",
      coverUrl: "https://m.media-amazon.com/images/I/81LnJAvh0mL._SL1500_.jpg",
    });
    expect(edition?.description).toContain(
      "An injured orc takes a quiet posting in a sleepy seaside town.\n\nThere she discovers a bookshop",
    );
    expect(edition?.description).not.toContain("Read more");
  });

  it("parses a hardcover edition with print-specific properties", async () => {
    const edition = parseAmazonEdition(await fixture("hardcover"), "1250407958");

    expect(edition).not.toBeNull();
    expect(edition).toMatchObject({
      asin: "1250407958",
      title: "Bookshops & Bonedust",
      format: "hardcover",
      authors: ["Travis Baldree"],
      narrators: [],
      pageCount: 352,
      durationSeconds: null,
      isbn10: "1250407958",
      isbn13: "9781250407955",
      publishedAt: "2025-10-07",
      weight: { value: 14.9, unit: "ounces" },
      dimensions: { length: 5.8, width: 1.15, height: 8.6, unit: "inches" },
      series: { name: "Legends & Lattes", position: 2 },
      parentAsin: "B0BPRRL6RX",
      fileSize: null,
    });
  });

  it("parses an Audible edition and keeps one person in both roles", async () => {
    const edition = parseAmazonEdition(await fixture("audible"), "B0BVKT64RG");

    expect(edition).not.toBeNull();
    expect(edition).toMatchObject({
      asin: "B0BVKT64RG",
      title: "Bookshops & Bonedust",
      format: "audible",
      authors: ["Travis Baldree"],
      narrators: ["Travis Baldree"],
      pageCount: null,
      durationSeconds: 30_240,
      fileSize: null,
      isbn10: null,
      isbn13: null,
      weight: null,
      dimensions: null,
      publisher: "Macmillan Audio",
      publishedAt: "2023-11-07",
      series: { name: "Legends & Lattes", position: null },
      parentAsin: "B0BPRRL6RX",
    });
  });

  it("returns null when the page belongs to a different ASIN", async () => {
    const edition = parseAmazonEdition(await fixture("kindle"), "B0BVKT64RG");
    expect(edition).toBeNull();
  });

  it("returns null for pages without a product title", () => {
    expect(parseAmazonEdition("<html><title>Search</title><body>Nothing here</body></html>", "B0BQGGVB4K")).toBeNull();
  });

  it("supports the older product-details table layout", () => {
    const html = `
      <h1><span id="productTitle">A Table Book</span></h1>
      <div id="bylineInfo"><span class="author"><a>An Author</a><span class="contribution">(Author)</span></span><span>Format: Paperback</span></div>
      <table id="productDetails_techSpec_section_1">
        <tr><th>Publisher</th><td>Table Press</td></tr>
        <tr><th>Publication date</th><td>January 2, 2020</td></tr>
        <tr><th>ISBN-10</th><td>0306406152</td></tr>
        <tr><th>Print length</th><td>120 pages</td></tr>
      </table>
      <img id="landingImage" src="https://m.media-amazon.com/images/I/fallback.jpg" />
    `;
    const edition = parseAmazonEdition(html, "0306406152");

    expect(edition).toMatchObject({
      format: "paperback",
      publisher: "Table Press",
      publishedAt: "2020-01-02",
      isbn10: "0306406152",
      pageCount: 120,
      authors: ["An Author"],
      coverUrl: "https://m.media-amazon.com/images/I/fallback.jpg",
      series: null,
    });
  });

  it("infers ISBN-10 from a print ASIN when the page omits it", () => {
    const html = `
      <span id="productTitle">A Print Book</span>
      <div id="bylineInfo"><span class="author"><a>An Author</a><span class="contribution">(Author)</span></span><span>Format: Paperback</span></div>
    `;
    const edition = parseAmazonEdition(html, "0306406152");
    expect(edition?.isbn10).toBe("0306406152");
  });

  it("does not infer ISBN-10 for Kindle ASINs", () => {
    const edition = parseAmazonEdition(`
      <span id="productTitle">A Digital Book</span>
      <div id="bylineInfo"><span class="author"><a>An Author</a><span class="contribution">(Author)</span></span><span>Format: Kindle Edition</span></div>
    `, "1250407958");

    expect(edition?.isbn10).toBeNull();
  });

  it("falls back to a readable contributor list when byline roles are absent", () => {
    const html = `
      <span id="productTitle">Multiple People</span>
      <div id="bylineInfo">by Jane Author (Author), John Narrator (Narrator), Some Press (Publisher)<span>Format: Audible Audiobook</span></div>
      <div id="detailBullets_feature_div"><ul>
        <li>Narrator: Jane Author</li>
      </ul></div>
    `;
    const edition = parseAmazonEdition(html, "B0TESTTEST");

    expect(edition?.authors).toEqual(["Jane Author"]);
    expect(edition?.narrators).toEqual(["John Narrator", "Jane Author"]);
  });
});
