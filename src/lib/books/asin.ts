export const ASIN_LENGTH = 10;

export type AsinParseResult =
  | { ok: true; asin: string }
  | { ok: false; error: string };

export function normalizeAsin(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidAsin(value: string): boolean {
  return /^[A-Z0-9]{10}$/.test(value);
}

export function parseAsin(value: string | null | undefined): AsinParseResult {
  if (value === null || value === undefined || value.trim() === "") {
    return { ok: false, error: "Enter an ASIN to look up." };
  }

  const asin = normalizeAsin(value);

  if (!isValidAsin(asin)) {
    return {
      ok: false,
      error: "ASINs are exactly 10 letters or digits. ISBN-10 values work as ASINs too.",
    };
  }

  return { ok: true, asin };
}
