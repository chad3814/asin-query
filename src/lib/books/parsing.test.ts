import { describe, expect, it } from "vitest";
import {
  isValidIsbn10,
  parseDimensions,
  parseDurationSeconds,
  parsePageCount,
  parsePublicationDate,
  parseSeriesLabel,
  parseWeight,
} from "./parsing";

describe("parsePublicationDate", () => {
  it("parses full dates and month-year dates", () => {
    expect(parsePublicationDate("November 7, 2023")).toBe("2023-11-07");
    expect(parsePublicationDate("Sept 2024")).toBe("2024-09-01");
    expect(parsePublicationDate("2022-02-28")).toBe("2022-02-28");
    expect(parsePublicationDate("12/25/2021")).toBe("2021-12-25");
  });

  it("rejects invalid and unknown dates", () => {
    expect(parsePublicationDate("February 30, 2024")).toBeNull();
    expect(parsePublicationDate("Sometime in 2024")).toBeNull();
    expect(parsePublicationDate("")).toBeNull();
  });
});

describe("parseDurationSeconds", () => {
  it("parses hours and minutes", () => {
    expect(parseDurationSeconds("8 hours and 24 minutes")).toBe(30_240);
    expect(parseDurationSeconds("1 hr 2 mins 3 secs")).toBe(3723);
    expect(parseDurationSeconds("45 minutes")).toBe(2700);
    expect(parseDurationSeconds("2h")).toBe(7200);
  });

  it("returns null without a recognizable duration", () => {
    expect(parseDurationSeconds("Unknown")).toBeNull();
    expect(parseDurationSeconds("0 minutes")).toBeNull();
  });
});

describe("parsePageCount", () => {
  it("parses page counts with or without a unit", () => {
    expect(parsePageCount("339 pages")).toBe(339);
    expect(parsePageCount("1,024 pages")).toBe(1024);
    expect(parsePageCount("42")).toBe(42);
  });

  it("rejects empty and zero counts", () => {
    expect(parsePageCount("")).toBeNull();
    expect(parsePageCount("0 pages")).toBeNull();
  });
});

describe("parseDimensions", () => {
  it("parses inches, centimeters, and millimeters", () => {
    expect(parseDimensions("5.8 x 1.15 x 8.6 inches")).toEqual({
      length: 5.8,
      width: 1.15,
      height: 8.6,
      unit: "inches",
    });
    expect(parseDimensions("14 x 2 x 21 cm")).toEqual({
      length: 14,
      width: 2,
      height: 21,
      unit: "cm",
    });
    expect(parseDimensions("140 × 20 × 210 mm")).toEqual({
      length: 140,
      width: 20,
      height: 210,
      unit: "mm",
    });
  });

  it("returns null for unrecognized units or incomplete dimensions", () => {
    expect(parseDimensions("5.8 x 8.6 inches")).toBeNull();
    expect(parseDimensions("5.8 x 1.15 x 8.6 furlongs")).toBeNull();
  });
});

describe("parseWeight", () => {
  it("normalizes common weight units", () => {
    expect(parseWeight("14.9 ounces")).toEqual({ value: 14.9, unit: "ounces" });
    expect(parseWeight("1.2 lbs")).toEqual({ value: 1.2, unit: "pounds" });
    expect(parseWeight("453 g")).toEqual({ value: 453, unit: "grams" });
  });

  it("returns null when the unit is unknown", () => {
    expect(parseWeight("14.9 stone")).toBeNull();
    expect(parseWeight("")).toBeNull();
  });
});

describe("parseSeriesLabel", () => {
  it("extracts series names and optional positions", () => {
    expect(parseSeriesLabel("Legends & Lattes")).toEqual({
      name: "Legends & Lattes",
      position: null,
    });
    expect(parseSeriesLabel("Part of: Legends & Lattes, Book 2")).toEqual({
      name: "Legends & Lattes",
      position: 2,
    });
    expect(parseSeriesLabel("The Expanse Book 3 of 9")).toEqual({
      name: "The Expanse",
      position: 3,
    });
    expect(parseSeriesLabel("Discworld, 41")).toEqual({ name: "Discworld", position: 41 });
  });
});

describe("isValidIsbn10", () => {
  it("validates check digits", () => {
    expect(isValidIsbn10("0306406152")).toBe(true);
    expect(isValidIsbn10("043942089X")).toBe(true);
    expect(isValidIsbn10("0306406153")).toBe(false);
    expect(isValidIsbn10("B0BQGGVB4K")).toBe(false);
  });
});
