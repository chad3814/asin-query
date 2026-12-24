import type { Dimensions, SeriesInput, Weight } from "./domain";

const MONTHS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

/** Parses the date formats Amazon uses into a calendar date (YYYY-MM-DD). */
export function parsePublicationDate(value: string): string | null {
  const text = value.trim().replace(/\s+/g, " ");

  const monthDayYear = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
  if (monthDayYear) {
    const month = MONTHS[monthDayYear[1]?.toLowerCase() ?? ""];
    const day = Number(monthDayYear[2]);
    const year = Number(monthDayYear[3]);
    if (month && Number.isInteger(day) && Number.isInteger(year)) {
      return isoDate(year, month, day);
    }
  }

  const monthYear = /^([A-Za-z]+)\.?\s+(\d{4})$/.exec(text);
  if (monthYear) {
    const month = MONTHS[monthYear[1]?.toLowerCase() ?? ""];
    const year = Number(monthYear[2]);
    if (month && Number.isInteger(year)) {
      return isoDate(year, month, 1);
    }
  }

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) {
    return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (slash) {
    return isoDate(Number(slash[3]), Number(slash[1]), Number(slash[2]));
  }

  return null;
}

/** Parses "8 hours and 24 minutes" style durations into seconds. */
export function parseDurationSeconds(value: string): number | null {
  let totalSeconds = 0;
  let matched = false;

  const hours = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i.exec(value);
  if (hours) {
    totalSeconds += Number(hours[1]) * 3600;
    matched = true;
  }

  const minutes = /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/i.exec(value);
  if (minutes) {
    totalSeconds += Number(minutes[1]) * 60;
    matched = true;
  }

  const seconds = /(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/i.exec(value);
  if (seconds) {
    totalSeconds += Number(seconds[1]);
    matched = true;
  }

  if (!matched || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return null;
  }

  return Math.round(totalSeconds);
}

/** Parses "339 pages" or a bare page count. */
export function parsePageCount(value: string): number | null {
  const match = /(\d[\d,]*)\s*pages?/i.exec(value) ?? /^(\d[\d,]*)$/.exec(value.trim());
  if (!match?.[1]) {
    return null;
  }

  const count = Number(match[1].replace(/,/g, ""));
  if (!Number.isInteger(count) || count <= 0) {
    return null;
  }

  return count;
}

const DIMENSION_UNITS: Record<string, string> = {
  in: "inches",
  inch: "inches",
  inches: "inches",
  cm: "cm",
  centimeter: "cm",
  centimeters: "cm",
  mm: "mm",
  millimeter: "mm",
  millimeters: "mm",
};

/** Parses "5.8 x 1.15 x 8.6 inches" into ordered dimensions. */
export function parseDimensions(value: string): Dimensions | null {
  const match =
    /^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*([A-Za-z.]+)$/.exec(
      value.trim(),
    );
  if (!match) {
    return null;
  }

  const unit = DIMENSION_UNITS[match[4]?.toLowerCase().replace(/\.$/, "") ?? ""];
  const length = Number(match[1]);
  const width = Number(match[2]);
  const height = Number(match[3]);

  if (!unit || ![length, width, height].every((part) => Number.isFinite(part) && part > 0)) {
    return null;
  }

  return { length, width, height, unit };
}

const WEIGHT_UNITS: Record<string, string> = {
  oz: "ounces",
  ounce: "ounces",
  ounces: "ounces",
  lb: "pounds",
  lbs: "pounds",
  pound: "pounds",
  pounds: "pounds",
  g: "grams",
  gram: "grams",
  grams: "grams",
  kg: "kilograms",
  kilogram: "kilograms",
  kilograms: "kilograms",
};

/** Parses "14.9 ounces" into a value and normalized unit. */
export function parseWeight(value: string): Weight | null {
  const match = /^(\d+(?:\.\d+)?)\s*([A-Za-z.]+)$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const unit = WEIGHT_UNITS[match[2]?.toLowerCase().replace(/\.$/, "") ?? ""];
  const weight = Number(match[1]);

  if (!unit || !Number.isFinite(weight) || weight <= 0) {
    return null;
  }

  return { value: weight, unit };
}

/** Parses labels such as "Legends & Lattes, Book 2" into a name and position. */
export function parseSeriesLabel(value: string): SeriesInput | null {
  const cleaned = value.replace(/^part of(?:\s+series)?\s*:\s*/i, "").trim();
  if (!cleaned) {
    return null;
  }

  const patterns = [
    /^(.*?),\s*Book\s+#?(\d+(?:\.\d+)?)(?:\s+of\s+\d+)?$/i,
    /^(.*?)\s+Book\s+#?(\d+(?:\.\d+)?)(?:\s+of\s+\d+)?$/i,
    /^(.*?),\s*#?(\d+(?:\.\d+)?)$/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(cleaned);
    if (match?.[1] && match[2]) {
      const position = Number(match[2]);
      return {
        name: match[1].trim(),
        position: Number.isFinite(position) && position > 0 ? position : null,
      };
    }
  }

  return { name: cleaned, position: null };
}

export function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) {
    return false;
  }

  let sum = 0;
  for (let index = 0; index < 10; index += 1) {
    const digit = value[index] === "X" ? 10 : Number(value[index]);
    sum += digit * (10 - index);
  }

  return sum % 11 === 0;
}
