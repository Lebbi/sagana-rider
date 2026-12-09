/**
 * Philippine mobile numbers, one place for the whole app (UI principle 18).
 * Accepts 0917…, 917…, +63 917…, 63917…, with spaces, dashes, dots or brackets.
 */

export type PhMobileError = "required" | "length" | "prefix";

/** i18n key for each PhMobileError (lib/i18n en.ts / tl.ts). */
export const PH_MOBILE_ERROR_KEY = {
  required: "phone.required",
  length: "phone.length",
  prefix: "phone.prefix",
} as const;

/** The 10-digit national number (9XXXXXXXXX), or why the input isn't a PH mobile. */
export function parsePhilippineMobile(
  input: string,
): { national: string; error?: undefined } | { national?: undefined; error: PhMobileError } {
  const digits = input.replace(/\D/g, "");
  if (!digits) return { error: "required" };
  const national = digits.startsWith("0")
    ? digits.slice(1)
    : digits.startsWith("63") && digits.length > 10
      ? digits.slice(2)
      : digits;
  if (!national.startsWith("9")) return { error: "prefix" };
  if (national.length !== 10) return { error: "length" };
  return { national };
}

/** What the account endpoints store (signup already sends this): +639171234567 */
export function toPhilippineMobileE164(national: string): string {
  return `+63${national}`;
}

/** The one display format for a field without a +63 box: 0917 123 4567 */
export function formatPhilippineMobileLocal(national: string): string {
  return `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`;
}

/** Tidy a typed value once the field loses focus; leaves it alone if it isn't a PH mobile. */
export function tidyPhilippineMobile(input: string): string {
  const { national } = parsePhilippineMobile(input);
  return national ? formatPhilippineMobileLocal(national) : input;
}

/** GCash takes the local form (the server allows digits, spaces and dashes only): 09171234567 */
export function toPhilippineMobileLocalDigits(national: string): string {
  return `0${national}`;
}
