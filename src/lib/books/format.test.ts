import { describe, expect, it } from "vitest";
import {
  formatCalendarDate,
  formatDuration,
  formatPageCount,
  formatShortCalendarDate,
} from "./format";

describe("date formatting", () => {
  it("formats calendar dates in UTC without timezone drift", () => {
    expect(formatCalendarDate("2023-11-07")).toBe("November 7, 2023");
    expect(formatCalendarDate(new Date("2023-11-07T00:00:00.000Z"))).toBe(
      "November 7, 2023",
    );
    expect(formatShortCalendarDate("2023-11-07")).toBe("Nov 7, 2023");
    expect(formatShortCalendarDate(new Date("2023-11-07T00:00:00.000Z"))).toBe("Nov 7, 2023");
  });

  it("returns null for missing and invalid dates", () => {
    expect(formatCalendarDate(null)).toBeNull();
    expect(formatShortCalendarDate(null)).toBeNull();
    expect(formatCalendarDate("not-a-date")).toBeNull();
    expect(formatShortCalendarDate("not-a-date")).toBeNull();
  });
});

describe("edition formatting", () => {
  it("formats durations and page counts", () => {
    expect(formatDuration(30_240)).toBe("8h 24m");
    expect(formatDuration(3_600)).toBe("1h");
    expect(formatDuration(120)).toBe("2m");
    expect(formatDuration(null)).toBeNull();
    expect(formatPageCount(339)).toBe("339 pages");
    expect(formatPageCount(null)).toBeNull();
  });
});
