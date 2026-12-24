import { describe, expect, it } from "vitest";
import {
  getEffectiveMonthlyUsage,
  getMinuteBucket,
  getMonthStart,
  getNextMonthStart,
} from "./usage";

describe("quota period helpers", () => {
  it("uses UTC calendar months", () => {
    const january = new Date("2026-01-31T23:59:59.999Z");
    const february = new Date("2026-02-01T00:00:00.000Z");
    const december = new Date("2026-12-15T12:00:00.000Z");

    expect(getMonthStart(january).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(getNextMonthStart(january).toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(getMonthStart(february).toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(getNextMonthStart(december).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("treats usage from a previous month as zero", () => {
    const now = new Date("2026-03-01T00:00:01.000Z");
    expect(
      getEffectiveMonthlyUsage(
        { requestsUsed: 999, periodStart: new Date("2026-02-01T00:00:00.000Z") },
        now,
      ),
    ).toBe(0);
    expect(
      getEffectiveMonthlyUsage(
        { requestsUsed: 12, periodStart: new Date("2026-03-01T00:00:00.000Z") },
        now,
      ),
    ).toBe(12);
  });

  it("floors timestamps to a minute bucket", () => {
    expect(getMinuteBucket(new Date("2026-03-01T12:34:56.789Z")).toISOString()).toBe(
      "2026-03-01T12:34:00.000Z",
    );
  });
});
