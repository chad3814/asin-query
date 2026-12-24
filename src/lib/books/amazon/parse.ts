import { load, type CheerioAPI } from "cheerio";
import type {
  BookFormat,
  ContributorRole,
  ScrapedEdition,
  SeriesInput,
} from "../domain";
import { isValidAsin, normalizeAsin } from "../asin";
import {
  isValidIsbn10,
  parseDimensions,
  parseDurationSeconds,
  parsePageCount,
  parsePublicationDate,
  parseSeriesLabel,
  parseWeight,
} from "../parsing";

export const AMAZON_BASE_URL = "https://www.amazon.com";

const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const INVISIBLE_SPACES = /[\u00a0\u2007\u202f]/g;

export function cleanText(value: string): string {
  return value
    .replace(BIDI_MARKS, "")
    .replace(INVISIBLE_SPACES, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildAmazonProductUrl(asin: string, baseUrl = AMAZON_BASE_URL): string {
  return `${baseUrl.replace(/\/$/, "")}/dp/${asin}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function flexiblePhrase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .join("\\s+");
}

function normalizeDetailLabel(value: string): string {
  return cleanText(value).toLowerCase().replace(/[.:]+$/, "").trim();
}

function addDetail(
  details: Map<string, string>,
  label: string,
  value: string,
): void {
  const key = normalizeDetailLabel(label);
  const normalizedValue = cleanText(value);

  if (key && normalizedValue && !details.has(key)) {
    details.set(key, normalizedValue);
  }
}

function addDetailRow(details: Map<string, string>, text: string): void {
  const cleaned = cleanText(text);
  const separator = cleaned.indexOf(":");

  if (separator <= 0) {
    return;
  }

  addDetail(details, cleaned.slice(0, separator), cleaned.slice(separator + 1));
}

function extractDetails($: CheerioAPI): Map<string, string> {
  const details = new Map<string, string>();

  $("#detailBullets_feature_div li, #detailBulletsWrapper_feature_div li").each((_index, element) => {
    addDetailRow(details, $(element).text());
  });

  $(
    "#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr, #productDetails_feature_div tr, #ebooksProductDetails_feature_div tr",
  ).each((_index, element) => {
    const row = $(element);
    const label = row.find("th").first();

    if (label.length > 0) {
      addDetail(details, label.text(), row.find("td").first().text());
      return;
    }

    const cells = row.find("td");
    if (cells.length >= 2) {
      addDetail(details, cells.eq(0).text(), cells.eq(1).text());
    }
  });

  return details;
}

function firstDetail(details: Map<string, string>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = details.get(key);
    if (value) {
      return value;
    }
  }

  return null;
}

interface BylineEntry {
  name: string;
  roles: ContributorRole[];
}

function rolesFromText(value: string): ContributorRole[] {
  const roles: ContributorRole[] = [];
  const text = value.toLowerCase();

  if (/\bauthors?\b/.test(text)) {
    roles.push("author");
  }
  if (/\bnarrators?\b/.test(text)) {
    roles.push("narrator");
  }

  return roles;
}

function extractByline($: CheerioAPI): BylineEntry[] {
  const entries: BylineEntry[] = [];
  const seen = new Set<string>();

  const add = (name: string, roles: ContributorRole[]): void => {
    const cleanedName = cleanText(name);
    const key = cleanedName.toLowerCase();

    if (!cleanedName || roles.length === 0 || seen.has(`${key}:${roles.join(",")}`)) {
      return;
    }

    seen.add(`${key}:${roles.join(",")}`);
    entries.push({ name: cleanedName, roles });
  };

  $("#bylineInfo .author").each((_index, element) => {
    const block = $(element);
    const name = cleanText(block.find("a").first().text());
    const contribution = block.find(".contribution").text();
    add(name, rolesFromText(contribution));
  });

  if (entries.length > 0) {
    return entries;
  }

  const rawByline = cleanText($("#bylineInfo").text()).replace(/^by\s+/i, "");
  const formatIndex = rawByline.toLowerCase().indexOf("format:");
  const contributorText = formatIndex >= 0 ? rawByline.slice(0, formatIndex) : rawByline;
  const pattern = /([^,()]+?)\s*\(([^()]+)\)/g;

  for (const match of contributorText.matchAll(pattern)) {
    if (match[1] && match[2]) {
      add(match[1], rolesFromText(match[2]));
    }
  }

  return entries;
}

function splitContributorNames(value: string): string[] {
  return value
    .split(/\s*,\s*|\s+and\s+/i)
    .map((name) => cleanText(name))
    .filter((name) => name.length > 0);
}

function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const name of names) {
    const key = cleanText(name).toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(cleanText(name));
    }
  }

  return result;
}

function mapFormat(rawFormat: string): BookFormat {
  const value = rawFormat.toLowerCase();

  if (value.includes("kindle")) {
    return "kindle";
  }
  if (value.includes("audible") || value.includes("audiobook")) {
    return "audible";
  }
  if (value.includes("mass market")) {
    return "mass_market_paperback";
  }
  if (value.includes("paperback")) {
    return "paperback";
  }
  if (value.includes("hardcover") || value.includes("hardback")) {
    return "hardcover";
  }

  return "other";
}

function extractFormat($: CheerioAPI, details: Map<string, string>): BookFormat {
  const bylineText = cleanText($("#bylineInfo").text());
  const formatMatch = /Format:\s*(.+?)(?:\s*$)/i.exec(bylineText);
  const explicitFormat = formatMatch?.[1] ?? cleanText($("#productBinding, #binding").first().text());

  if (explicitFormat) {
    const mapped = mapFormat(explicitFormat);
    if (mapped !== "other") {
      return mapped;
    }
  }

  const programType = firstDetail(details, "program type");
  if (programType && mapFormat(programType) === "audible") {
    return "audible";
  }
  if (details.has("listening length")) {
    return "audible";
  }
  if (details.has("print length") || details.has("isbn-10") || details.has("isbn-13")) {
    return "other";
  }

  return "other";
}

function positionFromText(value: string | undefined): number | null {
  if (!value) {
    return null;
  }

  const position = Number(value);
  return Number.isFinite(position) && position > 0 ? position : null;
}

function parseKnownSeriesFromTitle(
  title: string,
  seriesName: string,
): { title: string; series: SeriesInput | null } {
  const phrase = flexiblePhrase(seriesName);
  const patterns: Array<{ pattern: RegExp; capturePosition: boolean }> = [
    {
      pattern: new RegExp(
        `^(.*?)\\s*\\(\\s*${phrase}\\s+Book\\s+(\\d+(?:\\.\\d+)?)\\s*\\)\\s*$`,
        "i",
      ),
      capturePosition: true,
    },
    {
      pattern: new RegExp(
        `^(.*?)\\s*\\(\\s*${phrase}\\s*,\\s*(?:Book\\s+)?#?(\\d+(?:\\.\\d+)?)\\s*\\)\\s*$`,
        "i",
      ),
      capturePosition: true,
    },
    {
      pattern: new RegExp(`^(.*?)\\s*\\(\\s*${phrase}\\s*\\)\\s*$`, "i"),
      capturePosition: false,
    },
  ];

  for (const { pattern, capturePosition } of patterns) {
    const match = pattern.exec(title);
    if (match?.[1]) {
      return {
        title: match[1].trim(),
        series: {
          name: seriesName,
          position: capturePosition ? positionFromText(match[2]) : null,
        },
      };
    }
  }

  return { title, series: { name: seriesName, position: null } };
}

function parseSeriesFromTitle(
  title: string,
  knownSeriesName: string | null,
): { title: string; series: SeriesInput | null } {
  if (knownSeriesName) {
    return parseKnownSeriesFromTitle(title, knownSeriesName);
  }

  const patterns = [
    /^(.*?)\s*\(\s*(.+?)\s+Book\s+(\d+(?:\.\d+)?)(?:\s+of\s+\d+)?\s*\)\s*$/i,
    /^(.*?)\s*\(\s*(.+?)\s*,\s*Book\s+#?(\d+(?:\.\d+)?)(?:\s+of\s+\d+)?\s*\)\s*$/i,
    /^(.*?)\s*\(\s*([^(),]+?)\s*,\s*#?(\d+(?:\.\d+)?)\s*\)\s*$/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(title);
    if (match?.[1] && match[2]) {
      const position = positionFromText(match[3]);

      if (position !== null) {
        return {
          title: match[1].trim(),
          series: { name: cleanText(match[2]), position },
        };
      }
    }
  }

  return { title, series: null };
}

function extractSeries(
  $: CheerioAPI,
  details: Map<string, string>,
  rawTitle: string,
): { title: string; series: SeriesInput | null } {
  const detailValue = firstDetail(details, "part of series", "series");
  const widgetValue = cleanText($("#seriesBulletWidget_feature_div").first().text());
  const seriesLabel = detailValue
    ? parseSeriesLabel(detailValue)
    : widgetValue
      ? parseSeriesLabel(widgetValue)
      : null;

  const knownName = seriesLabel?.name ?? null;
  const titleResult = parseSeriesFromTitle(rawTitle, knownName);

  if (knownName) {
    return {
      title: titleResult.title,
      series: {
        name: knownName,
        position: titleResult.series?.position ?? seriesLabel?.position ?? null,
      },
    };
  }

  return { title: titleResult.title, series: titleResult.series ?? seriesLabel };
}

function extractDescription($: CheerioAPI): string | null {
  const selection = [
    "#bookDescription_feature_div",
    "#bookDescription",
    "#productDescription",
  ]
    .map((selector) => $(selector).first())
    .find((element) => element.length > 0);

  if (!selection) {
    return null;
  }

  const clone = selection.clone();
  clone.find("script, style, noscript, .a-expander-partial-collapse-header").remove();
  clone.find("br").replaceWith("\n");
  clone.find("p, div, li, h1, h2, h3, h4, h5, h6, blockquote").each((_index, element) => {
    $(element).append("\n");
  });

  const text = clone
    .text()
    .replace(/\r/g, "")
    .replace(INVISIBLE_SPACES, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s*Read more\s*$/i, "")
    .trim();

  return text.length > 0 ? text : null;
}

function toAbsoluteUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value, AMAZON_BASE_URL);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    url.protocol = "https:";
    return url.toString();
  } catch {
    return null;
  }
}

function extractCoverUrl($: CheerioAPI): string | null {
  const image = $("#landingImage").first();
  const candidates = [
    image.attr("data-old-hires"),
    image.attr("src"),
    $("#imgBlkFront, #ebooksImgBlkFront").first().attr("src"),
    $('meta[property="og:image"]').attr("content"),
  ];

  for (const candidate of candidates) {
    const url = toAbsoluteUrl(candidate);
    if (url) {
      return url;
    }
  }

  return null;
}

function extractParentAsin(html: string, $: CheerioAPI): string | null {
  const patterns = [
    /"parentAsin"\s*:\s*"([A-Z0-9]{10})"/i,
    /&quot;parentAsin&quot;\s*:\s*&quot;([A-Z0-9]{10})&quot;/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }

  const hidden = $("#parentAsin").attr("value") ?? $("input[name='parentAsin']").attr("value");
  return hidden && /^[A-Z0-9]{10}$/i.test(hidden) ? hidden.toUpperCase() : null;
}

function normalizeIsbn(value: string | null, length: 10 | 13): string | null {
  if (!value) {
    return null;
  }

  const cleaned = value.toUpperCase().replace(/[^0-9X]/g, "");
  if (length === 10) {
    return /^\d{9}[\dX]$/.test(cleaned) ? cleaned : null;
  }

  return /^\d{13}$/.test(cleaned) ? cleaned : null;
}

function extractTitle($: CheerioAPI): string | null {
  const title = cleanText(
    $("#productTitle, #ebooksProductTitle, h1#title").first().text(),
  );
  return title.length > 0 ? title : null;
}

function extractPeople($: CheerioAPI, details: Map<string, string>): {
  authors: string[];
  narrators: string[];
} {
  const byline = extractByline($);
  const authorsByline = byline
    .filter((entry) => entry.roles.includes("author"))
    .map((entry) => entry.name);
  const narratorsByline = byline
    .filter((entry) => entry.roles.includes("narrator"))
    .map((entry) => entry.name);

  const authorsDetail = splitContributorNames(
    firstDetail(details, "author", "authors") ?? "",
  );
  const narratorsDetail = splitContributorNames(
    firstDetail(details, "narrator", "narrators") ?? "",
  );

  return {
    authors: dedupeNames([...authorsByline, ...authorsDetail]),
    narrators: dedupeNames([...narratorsByline, ...narratorsDetail]),
  };
}

/**
 * Parses an Amazon product page into a normalized edition.
 * Returns null when the HTML is not a product page for the requested ASIN.
 */
export function parseAmazonEdition(html: string, asin: string): ScrapedEdition | null {
  const $ = load(html);
  const rawTitle = extractTitle($);

  if (!rawTitle) {
    return null;
  }

  const details = extractDetails($);
  const detailAsinValue = firstDetail(details, "asin");
  const detailAsin =
    detailAsinValue && isValidAsin(normalizeAsin(detailAsinValue))
      ? normalizeAsin(detailAsinValue)
      : null;
  if (detailAsin && detailAsin !== asin) {
    return null;
  }

  const { title, series } = extractSeries($, details, rawTitle);
  const { authors, narrators } = extractPeople($, details);
  const format = extractFormat($, details);
  const listeningLength = firstDetail(details, "listening length");
  const printLength = firstDetail(details, "print length");
  const dimensions = firstDetail(details, "dimensions", "product dimensions");
  const weight = firstDetail(details, "item weight", "shipping weight");
  const subtitle = cleanText($("#productSubtitle").first().text()) || null;
  const productUrl = buildAmazonProductUrl(asin);

  const isPrintFormat =
    format === "hardcover" || format === "paperback" || format === "mass_market_paperback";
  const parsedIsbn10 =
    normalizeIsbn(firstDetail(details, "isbn-10"), 10) ??
    (isPrintFormat && isValidIsbn10(asin) ? asin : null);

  return {
    asin,
    title: cleanText(title) || rawTitle,
    subtitle,
    format,
    description: extractDescription($),
    coverUrl: extractCoverUrl($),
    purchaseUrl: productUrl,
    source: "amazon",
    sourceUrl: productUrl,
    publisher: firstDetail(details, "publisher"),
    publishedAt: (() => {
      const dateValue = firstDetail(details, "publication date");
      return dateValue ? parsePublicationDate(dateValue) : null;
    })(),
    language: firstDetail(details, "language"),
    authors,
    narrators,
    pageCount: printLength ? parsePageCount(printLength) : null,
    durationSeconds: listeningLength ? parseDurationSeconds(listeningLength) : null,
    fileSize: firstDetail(details, "file size"),
    weight: weight ? parseWeight(weight) : null,
    dimensions: dimensions ? parseDimensions(dimensions) : null,
    isbn10: parsedIsbn10,
    isbn13: normalizeIsbn(firstDetail(details, "isbn-13"), 13),
    series,
    parentAsin: extractParentAsin(html, $),
  };
}
