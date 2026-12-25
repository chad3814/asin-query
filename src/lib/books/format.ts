import type { Dimensions, Weight } from "./domain";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function toCalendarDate(value: string | Date | null): Date | null {
  if (!value) {
    return null;
  }

  const date = typeof value === "string" ? new Date(`${value}T00:00:00.000Z`) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCalendarDate(value: string | Date | null): string | null {
  const date = toCalendarDate(value);
  return date ? dateFormatter.format(date) : null;
}

export function formatShortCalendarDate(value: string | Date | null): string | null {
  const date = toCalendarDate(value);
  return date ? shortDateFormatter.format(date) : null;
}

export function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(value);
}

export function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) {
    return null;
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatPageCount(pages: number | null): string | null {
  if (!pages) {
    return null;
  }
  return `${pages.toLocaleString("en-US")} pages`;
}

export function formatDimensions(dimensions: Dimensions | null): string | null {
  if (!dimensions) {
    return null;
  }
  return `${dimensions.length} × ${dimensions.width} × ${dimensions.height} ${dimensions.unit}`;
}

export function formatWeight(weight: Weight | null): string | null {
  if (!weight) {
    return null;
  }
  return `${weight.value} ${weight.unit}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}
