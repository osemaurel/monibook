const NBSP = " ";

const integerFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });
const dayFormat = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const calendarDayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

/** 1500 -> "1 500" (non-breaking spaces, never decimals). */
export function formatInteger(value: number): string {
  return integerFormat.format(Math.trunc(value)).replace(/[  \s]/g, NBSP);
}

/** 1500 -> "1 500 FCFA". */
export function formatFcfa(value: number): string {
  return `${formatInteger(value)}${NBSP}FCFA`;
}

/** 0 -> "0 crédit", 1 -> "1 crédit", 5 -> "5 crédits". */
export function formatCredits(value: number): string {
  return `${formatInteger(value)}${NBSP}${Math.abs(value) >= 2 ? "crédits" : "crédit"}`;
}

export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** "2026-06-22" -> "22/06/2026". A calendar day is never shifted by the time zone; a moment is shown locally. */
export function formatDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? calendarDayFormat.format(new Date(`${value}T00:00:00Z`))
    : dayFormat.format(new Date(value));
}

/** 2000, 5000 -> "2 000 à 5 000 FCFA"; a single bound gives one price. */
export function formatFcfaRange(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null && min !== max) return `${formatInteger(min)} à ${formatFcfa(max)}`;
  const single = min ?? max;
  return single === null ? null : formatFcfa(single);
}
